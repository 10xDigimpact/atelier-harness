#!/usr/bin/env bash
# Tests install.sh for every supported agent, in project and user-wide mode, using
# throwaway folders so nothing on the machine is touched. Runs on bash 3.2 (macOS) too.
# Exit code 0 = every expected skill landed in every expected place.

set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
INSTALL="$REPO_DIR/install.sh"
SKILLS=()
for d in "$REPO_DIR"/skills/*/; do SKILLS+=("$(basename "$d")"); done

PASS=0
FAIL=0
pass() { echo "  ✓ $1"; PASS=$((PASS + 1)); }
fail() { echo "  ✗ $1"; FAIL=$((FAIL + 1)); }

check_dir() {
  local label="$1" dir="$2" missing=0
  for s in "${SKILLS[@]}"; do
    [[ -f "$dir/$s/SKILL.md" ]] || { missing=1; fail "$label: $dir/$s/SKILL.md missing"; }
  done
  [[ $missing -eq 0 ]] && pass "$label: all ${#SKILLS[@]} skills in ${dir#/tmp/*/}"
  return 0
}

# Agents and their folders, read from the installer's own --list (one source of truth).
LIST="$("$INSTALL" --list | tail -n +2 | grep -v '^universal')"
AGENTS="$(echo "$LIST" | awk '{print $1}')"
count="$(echo "$AGENTS" | wc -l | tr -d ' ')"
echo "Skills under test: ${SKILLS[*]}"
echo "Agents under test: $count"
[[ "$count" -ge 10 ]] && pass "at least 10 agents supported ($count)" || fail "only $count agents"

project_rel() { echo "$LIST" | awk -v a="$1" '$1==a {print $(NF-1)}'; }
user_rel() { echo "$LIST" | awk -v a="$1" '$1==a {print $NF}' | sed 's#^~/##'; }

# --- Every agent, project install -------------------------------------------
echo
echo "Project installs (--project)"
for agent in $AGENTS; do
  proj="$(mktemp -d)"
  "$INSTALL" --agent "$agent" --project "$proj" >/dev/null
  check_dir "$agent" "$proj/$(project_rel "$agent")"
  rm -rf "$proj"
done

# --- Every agent, user-wide install (temporary HOME) -------------------------
echo
echo "User-wide installs (temporary HOME)"
for agent in $AGENTS; do
  fake_home="$(mktemp -d)"
  HOME="$fake_home" "$INSTALL" --agent "$agent" >/dev/null
  check_dir "$agent" "$fake_home/$(user_rel "$agent")"
  rm -rf "$fake_home"
done

# --- Paths that follow the vendors' current docs -----------------------------
echo
echo "Documented folders"
[[ "$(user_rel codex)" == ".agents/skills" ]] && pass "codex user-wide: ~/.agents/skills (OpenAI docs)" || fail "codex user-wide path"
[[ "$(user_rel antigravity)" == ".gemini/config/skills" ]] && pass "antigravity user-wide: ~/.gemini/config/skills (Google docs)" || fail "antigravity user-wide path"
[[ "$(project_rel copilot)" == ".github/skills" && "$(user_rel copilot)" == ".copilot/skills" ]] && pass "copilot: .github/skills and ~/.copilot/skills (GitHub docs)" || fail "copilot paths"

# --- universal, comma lists, all ---------------------------------------------
echo
echo "Shortcuts"
proj="$(mktemp -d)"
"$INSTALL" --agent universal --project "$proj" >/dev/null
check_dir "universal" "$proj/.agents/skills"
[[ "$(ls -A "$proj")" == ".agents" ]] && pass "universal writes only .agents/" || fail "universal wrote: $(ls -A "$proj" | tr '\n' ' ')"
rm -rf "$proj"

proj="$(mktemp -d)"
out="$("$INSTALL" --agent claude,codex,cursor --project "$proj")"
check_dir "claude,codex,cursor" "$proj/.claude/skills"
check_dir "claude,codex,cursor" "$proj/.agents/skills"
[[ "$(grep -c '^✓' <<<"$out")" -eq 3 ]] && pass "comma list reports each agent" || fail "comma list output: $out"
rm -rf "$proj"

proj="$(mktemp -d)"
"$INSTALL" --agent all --project "$proj" >/dev/null
for rel in $(echo "$LIST" | awk '{print $(NF-1)}' | sort -u); do check_dir "all" "$proj/$rel"; done
rm -rf "$proj"

# --- Re-install is clean (idempotent) ---------------------------------------
echo
echo "Re-install replaces old copies"
proj="$(mktemp -d)"
"$INSTALL" --agent claude --project "$proj" >/dev/null
echo "stale" > "$proj/.claude/skills/${SKILLS[0]}/stale-file.txt"
"$INSTALL" --agent claude --project "$proj" >/dev/null
[[ ! -e "$proj/.claude/skills/${SKILLS[0]}/stale-file.txt" ]] && pass "stale files removed on re-install" || fail "stale file survived re-install"
rm -rf "$proj"

# --- Bad input ---------------------------------------------------------------
echo
echo "Bad input"
if "$INSTALL" --agent claude --unknown-flag >/dev/null 2>&1; then fail "unknown flag was accepted"; else pass "unknown flag rejected"; fi
proj="$(mktemp -d)"
if "$INSTALL" --agent nope --project "$proj" >/dev/null 2>&1; then fail "unknown agent was accepted"; else pass "unknown agent rejected"; fi
[[ -z "$(ls -A "$proj")" ]] && pass "unknown agent wrote nothing" || fail "unknown agent wrote files"
rm -rf "$proj"
proj="$(mktemp -d)"
if "$INSTALL" --agent claude,nope --project "$proj" >/dev/null 2>&1; then fail "list with an unknown agent was accepted"; else pass "list with an unknown agent rejected"; fi
[[ -z "$(ls -A "$proj")" ]] && pass "nothing installed when one name in the list is wrong" || fail "partial install: $(ls -A "$proj")"
rm -rf "$proj"
if "$INSTALL" --agent claude --project /no/such/folder >/dev/null 2>&1; then fail "missing project folder accepted"; else pass "missing project folder rejected"; fi

echo
echo "$PASS passed, $FAIL failed"
[[ $FAIL -eq 0 ]]
