#!/usr/bin/env bash
# Atelier Harness installer.
# Copies the skills into the folder each coding agent reads.
#
#   ./install.sh --agent claude                       # user-wide, for one agent
#   ./install.sh --agent claude,cursor --project ../app   # into one project, for two agents
#   ./install.sh --agent universal --project ../app   # .agents/skills only: read by most agents
#   ./install.sh --list                               # every supported agent and its folders
#
# Folders follow each agent's documentation; see docs/agents.md for the sources.

set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AGENT=""
PROJECT=""

# One line per agent: id | name | project folder | user-wide folder (relative to $HOME).
# Plain text instead of an associative array so it runs on macOS's bash 3.2.
AGENTS="
claude|Claude Code|.claude/skills|.claude/skills
codex|OpenAI Codex|.agents/skills|.agents/skills
cursor|Cursor|.agents/skills|.cursor/skills
gemini|Gemini CLI|.agents/skills|.gemini/skills
copilot|GitHub Copilot|.github/skills|.copilot/skills
antigravity|Google Antigravity|.agents/skills|.gemini/config/skills
windsurf|Windsurf|.windsurf/skills|.codeium/windsurf/skills
cline|Cline|.agents/skills|.agents/skills
roo|Roo Code|.roo/skills|.roo/skills
kilo|Kilo Code|.agents/skills|.kilo/skills
opencode|OpenCode|.agents/skills|.config/opencode/skills
amp|Amp|.agents/skills|.config/agents/skills
goose|Goose|.goose/skills|.config/goose/skills
junie|Junie (JetBrains)|.junie/skills|.junie/skills
droid|Factory Droid|.agents/skills|.factory/skills
kiro|Kiro CLI|.kiro/skills|.kiro/skills
qwen|Qwen Code|.qwen/skills|.qwen/skills
zed|Zed|.agents/skills|.agents/skills
warp|Warp|.agents/skills|.agents/skills
augment|Augment|.augment/skills|.augment/skills
continue|Continue|.continue/skills|.continue/skills
trae|Trae|.trae/skills|.trae/skills
openhands|OpenHands|.openhands/skills|.openhands/skills
mistral-vibe|Mistral Vibe|.vibe/skills|.vibe/skills
crush|Crush|.crush/skills|.config/crush/skills
"

ids() { echo "$AGENTS" | awk -F'|' 'NF==4 {print $1}'; }
field() { echo "$AGENTS" | awk -F'|' -v id="$1" -v f="$2" '$1==id {print $f}'; }

usage() {
  sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'
  echo "Agents: $(ids | tr '\n' ' ')universal all"
  exit 1
}

list() {
  printf '%-14s %-20s %-20s %s\n' "AGENT" "NAME" "PROJECT FOLDER" "USER-WIDE FOLDER"
  echo "$AGENTS" | awk -F'|' 'NF==4 {printf "%-14s %-20s %-20s ~/%s\n", $1, $2, $3, $4}'
  printf '%-14s %-20s %-20s %s\n' "universal" "Most agents" ".agents/skills" "~/.agents/skills"
  exit 0
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --agent) AGENT="${2:-}"; shift 2 ;;
    --project) PROJECT="${2:-}"; shift 2 ;;
    --list) list ;;
    -h|--help) usage ;;
    *) echo "Unknown option: $1"; usage ;;
  esac
done

if [[ -z "$AGENT" ]]; then usage; fi
if [[ -n "$PROJECT" ]]; then
  [[ -d "$PROJECT" ]] || { echo "No such folder: $PROJECT"; exit 1; }
  PROJECT="$(cd "$PROJECT" && pwd)"
fi

target_dir() {
  local agent="$1" rel
  if [[ "$agent" == "universal" ]]; then rel=".agents/skills"
  elif [[ -n "$PROJECT" ]]; then rel="$(field "$agent" 3)"
  else rel="$(field "$agent" 4)"
  fi
  [[ -z "$rel" ]] && return 0
  if [[ -n "$PROJECT" ]]; then echo "$PROJECT/$rel"; else echo "$HOME/$rel"; fi
}

DONE=" "
install_for() {
  local agent="$1" dest
  dest="$(target_dir "$agent")"
  if [[ -z "$dest" ]]; then
    echo "Unknown agent: $agent (see ./install.sh --list)"; exit 1
  fi
  # Several agents share .agents/skills; copy once per folder.
  if [[ "$DONE" != *" $dest "* ]]; then
    mkdir -p "$dest"
    for skill in "$REPO_DIR"/skills/*/; do
      name="$(basename "$skill")"
      rm -rf "${dest:?}/$name"
      mkdir -p "$dest/$name"
      # tar rather than cp so build output in a local checkout (node_modules, out) isn't copied.
      (cd "$skill" && tar -cf - --exclude=node_modules --exclude=out .) | (cd "$dest/$name" && tar -xf -)
    done
    DONE="$DONE$dest "
  fi
  echo "✓ $agent: skills in $dest"
}

if [[ "$AGENT" == "all" ]]; then
  selected="$(ids)"
else
  selected="$(echo "$AGENT" | tr ',' '\n')"
fi
# Check every name before installing anything, so a typo doesn't leave a half-done install.
for a in $selected; do
  [[ "$a" == "universal" || -n "$(field "$a" 1)" ]] || { echo "Unknown agent: $a (see ./install.sh --list)"; exit 1; }
done
for a in $selected; do install_for "$a"; done

if [[ "$AGENT" == *kiro* || "$AGENT" == "all" ]]; then
  echo "  Kiro: the default agent loads these skills; a custom agent needs \"skill://.kiro/skills/**/SKILL.md\" in its resources."
fi
echo
echo "Next: open your project in your agent and say  \"Run atelier-init\"."
