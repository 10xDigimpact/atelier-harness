// How the eval runner calls each coding agent and reads what the run cost.
//
// Each agent has:
//   bin()          the command to run (overridable, so tests can use a stand-in agent)
//   args(opts)     the arguments for one headless run in the current folder
//   parse(stdout)  { tokens: { input, cached, output }, costUsd, turns, model, error }
//                  costUsd is null when the agent does not report a cost.
//
// Sources for the output formats:
//   Claude Code: `claude -p --output-format json` returns one JSON object whose
//   `total_cost_usd` is the run's cost. https://code.claude.com/docs/en/headless
//   Codex: `codex exec --json` prints JSON Lines; token usage is on `turn.completed`
//   events and no dollar cost is given. https://developers.openai.com/codex/noninteractive

export const AGENTS = {
  claude: {
    install: 'claude',
    bin: () => process.env.ATELIER_EVAL_CLAUDE_BIN || 'claude',
    args({ prompt, model, maxTurns = 60, maxBudgetUsd }) {
      return [
        '-p', prompt,
        '--output-format', 'json',
        '--permission-mode', 'acceptEdits',
        '--allowedTools', 'Bash,Read,Edit,Write,Glob,Grep,Skill',
        '--max-turns', String(maxTurns),
        ...(maxBudgetUsd ? ['--max-budget-usd', String(maxBudgetUsd)] : []),
        ...(model ? ['--model', model] : []),
      ];
    },
    parse(stdout) {
      const out = { tokens: { input: 0, cached: 0, output: 0 }, costUsd: null, turns: null, model: null, error: null };
      let r;
      try { r = JSON.parse(stdout.trim().split('\n').filter(Boolean).at(-1) ?? ''); } catch { out.error = 'no JSON result on stdout'; return out; }
      const u = r.usage ?? {};
      out.tokens = {
        input: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0),
        cached: u.cache_read_input_tokens ?? 0,
        output: u.output_tokens ?? 0,
      };
      out.costUsd = typeof r.total_cost_usd === 'number' ? r.total_cost_usd : null;
      out.turns = r.num_turns ?? null;
      out.model = r.modelUsage ? Object.keys(r.modelUsage).join(', ') || null : null;
      if (r.is_error) out.error = String(r.result ?? r.subtype ?? 'error').slice(0, 300);
      return out;
    },
  },

  codex: {
    install: 'codex',
    bin: () => process.env.ATELIER_EVAL_CODEX_BIN || 'codex',
    args({ prompt, model }) {
      return ['exec', '--json', '--sandbox', 'workspace-write', '--skip-git-repo-check', ...(model ? ['-m', model] : []), prompt];
    },
    parse(stdout, { model, prices } = {}) {
      const out = { tokens: { input: 0, cached: 0, output: 0 }, costUsd: null, turns: 0, model: model ?? null, error: null };
      let seen = false;
      for (const line of stdout.split('\n')) {
        let e;
        try { e = JSON.parse(line); } catch { continue; }
        if (e.type === 'turn.completed') {
          seen = true;
          out.turns += 1;
          const u = e.usage ?? {};
          // input_tokens includes the cached part (the documented sample has
          // input 24763 with 24448 cached), so split it to price each part once.
          const cached = u.cached_input_tokens ?? 0;
          out.tokens.input += Math.max(0, (u.input_tokens ?? 0) - cached);
          out.tokens.cached += cached;
          out.tokens.output += u.output_tokens ?? 0;
        } else if (e.type === 'turn.failed' || e.type === 'error') {
          out.error = String(e.error?.message ?? e.message ?? e.type).slice(0, 300);
        }
      }
      if (!seen && !out.error) out.error = 'no turn.completed event on stdout';
      out.costUsd = priceTokens(out.tokens, prices?.[model ?? '']);
      return out;
    },
  },
};

// Dollar cost from token counts and a price entry (dollars per million tokens):
// cost = input × input rate + cached input × cached rate + output × output rate.
// OpenAI lists separate input, cached-input and output prices per million
// tokens: https://openai.com/api/pricing/
export function priceTokens(tokens, price) {
  if (!price) return null;
  const rate = (n, r) => (n / 1e6) * (r ?? 0);
  return rate(tokens.input, price.input) + rate(tokens.cached, price.cached_input ?? price.input) + rate(tokens.output, price.output);
}
