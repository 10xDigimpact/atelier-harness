#!/usr/bin/env bash
# Atelier Harness installer.
# Copies the skills into the folder each coding agent reads.
#
#   ./install.sh --agent claude                 # user-wide install for Claude Code
#   ./install.sh --agent all --project ../app   # install into one project for every agent
#
# For agents not listed below, use the cross-agent skills CLI:
#   npx skills add 10xDigimpact/atelier-harness

set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AGENT=""
PROJECT=""

usage() {
  sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'
  echo "Agents: claude, codex, antigravity, copilot, cursor, gemini, all"
  exit 1
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --agent) AGENT="${2:-}"; shift 2 ;;
    --project) PROJECT="${2:-}"; shift 2 ;;
    -h|--help) usage ;;
    *) echo "Unknown option: $1"; usage ;;
  esac
done

[[ -z "$AGENT" ]] && usage
if [[ -n "$PROJECT" ]]; then
  PROJECT="$(cd "$PROJECT" && pwd)"
fi

target_dir() {
  local agent="$1"
  if [[ -n "$PROJECT" ]]; then
    case "$agent" in
      claude) echo "$PROJECT/.claude/skills" ;;
      codex|antigravity|cursor|gemini) echo "$PROJECT/.agents/skills" ;;
      copilot) echo "$PROJECT/.github/skills" ;;
      *) echo "" ;;
    esac
  else
    case "$agent" in
      claude) echo "$HOME/.claude/skills" ;;
      codex) echo "$HOME/.codex/skills" ;;
      antigravity) echo "$HOME/.gemini/antigravity/skills" ;;
      *) echo "" ;;
    esac
  fi
}

install_for() {
  local agent="$1"
  local dest
  dest="$(target_dir "$agent")"
  if [[ -z "$dest" ]]; then
    echo "• $agent: use  npx skills add 10xDigimpact/atelier-harness -a $agent"
    if [[ "$agent" == "copilot" ]]; then
      echo "  (or re-run with --project <repo> to install into .github/skills)"
    fi
    return 0
  fi
  mkdir -p "$dest"
  for skill in "$REPO_DIR"/skills/*/; do
    name="$(basename "$skill")"
    rm -rf "${dest:?}/$name"
    cp -R "$skill" "$dest/$name"
  done
  echo "✓ $agent: skills installed in $dest"
}

if [[ "$AGENT" == "all" ]]; then
  for a in claude codex antigravity copilot cursor gemini; do install_for "$a"; done
else
  install_for "$AGENT"
fi

echo
echo "Next: open your project in your agent and say  \"Run atelier-init\"."
