#!/usr/bin/env bash
# Tests install.sh for every supported agent, in both project and user-wide mode,
# using throwaway folders so nothing on the machine is touched.
# Exit code 0 = every expected skill landed in every expected place.

set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SKILLS=()
for d in "$REPO_DIR"/skills/*/; do SKILLS+=("$(basename "$d")"); done

PASS=0
FAIL=0
pass() { echo "  ✓ $1"; PASS=$((PASS + 1)); }
fail() { echo "  ✗ $1"; FAIL=$((FAIL + 1)); }

check_dir() {
  local label="$1" dir="$2"
  local missing=0
  for s in "${SKILLS[@]}"; do
    [[ -f "$dir/$s/SKILL.md" ]] || { missing=1; fail "$label: $dir/$s/SKILL.md missing"; }
  done
  [[ $missing -eq 0 ]] && pass "$label: all ${#SKILLS[@]} skills in $dir"
  return 0
}

echo "Skills under test: ${SKILLS[*]}"

# --- Project installs -------------------------------------------------------
echo
echo "Project installs (--project)"
for agent in claude codex antigravity copilot cursor gemini; do
  proj="$(mktemp -d)"
  out="$("$REPO_DIR/install.sh" --agent "$agent" --project "$proj")"
  case "$agent" in
    claude) check_dir "$agent" "$proj/.claude/skills" ;;
    codex|antigravity|cursor|gemini) check_dir "$agent" "$proj/.agents/skills" ;;
    copilot) check_dir "$agent" "$proj/.github/skills" ;;
  esac
  rm -rf "$proj"
done

# --- User-wide installs (fake HOME) ----------------------------------------
echo
echo "User-wide installs (temporary HOME)"
for agent in claude codex antigravity; do
  fake_home="$(mktemp -d)"
  HOME="$fake_home" "$REPO_DIR/install.sh" --agent "$agent" >/dev/null
  case "$agent" in
    claude) check_dir "$agent" "$fake_home/.claude/skills" ;;
    codex) check_dir "$agent" "$fake_home/.codex/skills" ;;
    antigravity) check_dir "$agent" "$fake_home/.gemini/antigravity/skills" ;;
  esac
  rm -rf "$fake_home"
done

# --- Agents installed through the skills CLI --------------------------------
echo
echo "User-wide installs routed to the skills CLI"
for agent in cursor gemini; do
  fake_home="$(mktemp -d)"
  out="$(HOME="$fake_home" "$REPO_DIR/install.sh" --agent "$agent")"
  if grep -q "npx skills add 10xDigimpact/atelier-harness -a $agent" <<<"$out"; then
    pass "$agent: points to npx skills add"
  else
    fail "$agent: expected an 'npx skills add' instruction, got: $out"
  fi
  [[ -z "$(ls -A "$fake_home")" ]] && pass "$agent: wrote nothing to HOME" || fail "$agent: unexpected files in HOME"
  rm -rf "$fake_home"
done

# --- --agent all into one project -------------------------------------------
echo
echo "All agents into one project"
proj="$(mktemp -d)"
"$REPO_DIR/install.sh" --agent all --project "$proj" >/dev/null
check_dir "all/claude" "$proj/.claude/skills"
check_dir "all/codex+antigravity+cursor+gemini" "$proj/.agents/skills"
check_dir "all/copilot" "$proj/.github/skills"
rm -rf "$proj"

# --- Re-install is clean (idempotent) ---------------------------------------
echo
echo "Re-install replaces old copies"
proj="$(mktemp -d)"
"$REPO_DIR/install.sh" --agent claude --project "$proj" >/dev/null
echo "stale" > "$proj/.claude/skills/${SKILLS[0]}/stale-file.txt"
"$REPO_DIR/install.sh" --agent claude --project "$proj" >/dev/null
[[ ! -e "$proj/.claude/skills/${SKILLS[0]}/stale-file.txt" ]] && pass "stale files removed on re-install" || fail "stale file survived re-install"
rm -rf "$proj"

# --- Bad input ---------------------------------------------------------------
echo
echo "Bad input"
if "$REPO_DIR/install.sh" --agent claude --unknown-flag >/dev/null 2>&1; then
  fail "unknown flag was accepted"
else
  pass "unknown flag rejected"
fi

echo
echo "$PASS passed, $FAIL failed"
[[ $FAIL -eq 0 ]]
