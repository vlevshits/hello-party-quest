#!/usr/bin/env bash
# UI quality gates for host-app/src (see .agents/rules/ui-component-gates.md).
#
# Ratchet model: every gate counts violations and compares them with
# scripts/ui-gates-baseline.txt. A gate FAILS when its count is HIGHER than the
# baseline (new violations). When you FIX violations, lower the baseline:
#   ./scripts/check-ui-gates.sh --update-baseline
# Baseline may only ever go down in a PR (reviewer rejects increases).
#
# Usage: ./scripts/check-ui-gates.sh [--update-baseline] [--verbose]
set -uo pipefail

ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
SRC="$ROOT/host-app/src"
BASELINE="$ROOT/scripts/ui-gates-baseline.txt"
UPDATE=0; VERBOSE=0
for a in "$@"; do
  case "$a" in
    --update-baseline) UPDATE=1 ;;
    --verbose) VERBOSE=1 ;;
  esac
done

[ -d "$SRC" ] || { echo "host-app/src not found" >&2; exit 2; }

# Production TS/TSX files (no tests, no declaration files).
files_all() { find "$SRC" -type f \( -name '*.ts' -o -name '*.tsx' \) ! -name '*.test.*' ! -name '*.d.ts' | sort; }
# Same, but excluding the design-system folder where raw elements are allowed.
files_feature() { files_all | grep -v "/components/ui/"; }
files_tsx_feature() { files_feature | grep '\.tsx$'; }

# ---- Gates: each prints the offending "file:line: text" lines ---------------

# G1: file size hard ceiling (800 lines). Dictionaries/data are exempt.
gate_G1_file_size() {
  files_all | grep -vE '/data/|useI18n|/i18n/|/locales/' | while read -r f; do
    n=$(wc -l < "$f" | tr -d ' ')
    [ "$n" -gt 800 ] && echo "${f#$ROOT/}:1: $n lines (> 800)"
  done
}

# G2: raw interactive HTML elements outside components/ui (use primitives).
gate_G2_raw_elements() {
  files_tsx_feature | xargs grep -nE '<(select|button|input|textarea)([[:space:]>]|$)' 2>/dev/null | sed "s#$ROOT/##"
}

# G3: direct localStorage/sessionStorage access outside the storage layer.
gate_G3_direct_storage() {
  files_all | grep -vE '/hooks/infra/|/services/storage|usePersistentState' \
    | xargs grep -nE '\b(localStorage|sessionStorage)\.' 2>/dev/null | sed "s#$ROOT/##"
}

# G4: hard-coded storage keys / channel / event names (use enums & constants).
gate_G4_magic_keys() {
  files_all | grep -vE 'types/enums|/constants/' \
    | xargs grep -nE "['\"](quest_hub_[A-Za-z0-9_]+|quest-hub-sync|button-event|serial-rx|STATE_SYNC|REQUEST_SYNC)['\"]" 2>/dev/null | sed "s#$ROOT/##"
}

# G5: type-safety escape hatches.
gate_G5_type_escape() {
  files_all | xargs grep -nE '(:[[:space:]]*any\b|\bas any\b|<any>|@ts-ignore|@ts-nocheck|@ts-expect-error)' 2>/dev/null | sed "s#$ROOT/##"
}

# G6: translate function / language drilled via props (use useI18n()/I18nContext).
gate_G6_t_prop_drilling() {
  files_tsx_feature | xargs grep -nE '^[[:space:]]*(t|language)\??:[[:space:]]*(TranslateFn|Language|string)' 2>/dev/null | sed "s#$ROOT/##"
}

# G7: literal user-facing text in a11y/title/placeholder attributes (must use t()).
gate_G7_literal_attrs() {
  files_tsx_feature | xargs grep -nE '(aria-label|title|placeholder|alt)="[A-Za-z]' 2>/dev/null | sed "s#$ROOT/##"
}

# G8: literal sentence text between JSX tags (heuristic: >Capital word + space + word<).
gate_G8_literal_jsx_text() {
  files_tsx_feature | xargs grep -nE '>[[:space:]]*[A-Z][a-z]+([[:space:]]+[A-Za-z]+)+[[:space:]]*<' 2>/dev/null | grep -v '=>' | sed "s#$ROOT/##"
}

# G9: components/ui file/folder name collisions (e.g. input.tsx next to input/).
gate_G9_ui_name_collisions() {
  [ -d "$SRC/components/ui" ] || return 0
  for d in "$SRC"/components/ui/*/; do
    b=$(basename "$d")
    for ext in tsx ts; do
      [ -f "$SRC/components/ui/$b.$ext" ] && echo "host-app/src/components/ui/$b.$ext:1: collides with folder ui/$b/"
    done
  done
}

# G10: raw Tauri listen()/invoke() inside components (go through hooks/services).
gate_G10_tauri_in_components() {
  find "$SRC/components" -type f -name '*.tsx' 2>/dev/null | xargs grep -nE "from ['\"]@tauri-apps/api/(core|event)['\"]" 2>/dev/null | sed "s#$ROOT/##"
}

# G11: setTimeout inside components/hooks without a matching clearTimeout in the same file.
gate_G11_timer_cleanup() {
  files_all | while read -r f; do
    if grep -q 'setTimeout(' "$f" && ! grep -q 'clearTimeout' "$f"; then
      echo "${f#$ROOT/}:1: setTimeout without clearTimeout"
    fi
  done
}

# G12: components using index as React key.
gate_G12_index_keys() {
  files_tsx_feature | xargs grep -nE 'key=\{(i|idx|index)\}' 2>/dev/null | sed "s#$ROOT/##"
}

GATES="G1_file_size G2_raw_elements G3_direct_storage G4_magic_keys G5_type_escape G6_t_prop_drilling G7_literal_attrs G8_literal_jsx_text G9_ui_name_collisions G10_tauri_in_components G11_timer_cleanup G12_index_keys"

baseline_of() { [ -f "$BASELINE" ] && grep -E "^$1=" "$BASELINE" | head -1 | cut -d= -f2; }

fail=0
new_baseline=""
printf '%-26s %8s %8s  %s\n' GATE COUNT BASELINE STATUS
for g in $GATES; do
  out="$(gate_$g)"
  if [ -z "$out" ]; then count=0; else count=$(printf '%s\n' "$out" | wc -l | tr -d ' '); fi
  base="$(baseline_of "$g")"; base="${base:-0}"
  status=OK
  if [ "$count" -gt "$base" ]; then status="FAIL (+$((count - base)))"; fail=1; fi
  if [ "$count" -lt "$base" ]; then status="IMPROVED (lower baseline!)"; fi
  printf '%-26s %8s %8s  %s\n' "$g" "$count" "$base" "$status"
  if [ "$VERBOSE" -eq 1 ] || [[ "$status" == FAIL* ]]; then
    [ -n "$out" ] && printf '%s\n' "$out" | head -40 | sed 's/^/    /'
  fi
  new_baseline="${new_baseline}${g}=${count}"$'\n'
done

if [ "$UPDATE" -eq 1 ]; then
  printf '%s' "$new_baseline" > "$BASELINE"
  echo "baseline updated: ${BASELINE#$ROOT/}"
  exit 0
fi

if [ "$fail" -ne 0 ]; then
  echo "UI gates FAILED: new violations introduced (see .agents/rules/ui-component-gates.md)." >&2
  exit 1
fi
echo "UI gates passed."

