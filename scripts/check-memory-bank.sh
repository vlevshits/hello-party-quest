#!/usr/bin/env bash
# Verifies:
#   1. Zero `file://` URIs or absolute `/Users/...` / `/home/...` paths in ANY repo `.md` file.
#   2. Repo-relative inline-code paths referenced in `docs/memory-bank/` exist on disk.
#   3. Relative markdown link targets in `docs/memory-bank/` resolve on disk.
#
# Usage: ./scripts/check-memory-bank.sh   (from anywhere inside the repo)
set -euo pipefail

ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
BANK="$ROOT/docs/memory-bank"
[ -d "$BANK" ] || { echo "memory bank not found at $BANK" >&2; exit 2; }

missing=0
abs_violations=0
checked=0

is_placeholder() {
  case "$1" in
    *'*'*|*'<'*|*'>'*|*'…'*|*NN*|*'{'*|*'...'*) return 0 ;;
  esac
  return 1
}

# 0. Enforce strictly relative paths across all repository Markdown files
while IFS= read -r mdfile; do
  rel="${mdfile#$ROOT/}"

  while IFS= read -r hit; do
    [ -z "$hit" ] && continue
    echo "ABSOLUTE_PATH  $rel:$hit"
    abs_violations=$((abs_violations + 1))
  done < <(grep -nE 'file:///[A-Za-z0-9_-]|\]\(file:|\]\(/[^)]|(/Users/|/home/)[A-Za-z0-9_-]+' "$mdfile" || true)
done < <(find "$ROOT" \( -name node_modules -o -name .git -o -name .pio -o -name target -o -name dist -o -name DerivedData \) -prune -o -name '*.md' -type f -print | sort)

# 1 & 2. Check memory-bank references
while IFS= read -r file; do
  dir="$(dirname "$file")"

  # 1. inline code paths
  while IFS= read -r ref; do
    path="${ref%%::*}"; path="${path%%#*}"; path="${path%%:*}"; path="${path%/}"
    is_placeholder "$path" && continue
    checked=$((checked + 1))
    if [ ! -e "$ROOT/$path" ]; then
      echo "MISSING  ${file#$ROOT/}: \`$ref\`"
      missing=$((missing + 1))
    fi
  done < <(grep -oE '`(host-app|firmware-receiver|firmware-button-box|docs|pages|scripts|screenshots|\.agents|\.github)/[^` ]+`' "$file" | tr -d '`' || true)

  # 2. relative markdown links
  while IFS= read -r target; do
    case "$target" in http*|mailto:*|\#*) continue ;; esac
    path="${target%%#*}"
    [ -z "$path" ] && continue
    is_placeholder "$path" && continue
    checked=$((checked + 1))
    if [[ "$path" == /* || "$path" == file:* ]]; then
      echo "ABSOLUTE_LINK  ${file#$ROOT/}: ($target)"
      abs_violations=$((abs_violations + 1))
    elif [ ! -e "$dir/$path" ]; then
      echo "MISSING  ${file#$ROOT/}: ($target)"
      missing=$((missing + 1))
    fi
  done < <(grep -oE '\]\([^)]+\)' "$file" | sed -E 's/^\]\(([^) ]+).*/\1/' || true)
done < <(find "$BANK" -name '*.md' -type f | sort)

echo "markdown & memory-bank check: $checked refs checked, $missing missing, $abs_violations absolute-path violations"
[ "$missing" -eq 0 ] && [ "$abs_violations" -eq 0 ]
