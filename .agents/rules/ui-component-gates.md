---
trigger: glob
globs: "**/host-app/src/**/*.tsx, **/host-app/src/**/*.ts"
---

# UI Component Gates (Definition of Done for `host-app/src/`)

Mandatory rules for every change that adds or edits React UI, hooks, or contexts. Complements
[`code-standards.md`](code-standards.md), [`ui-design-guidelines.md`](ui-design-guidelines.md),
[`modular-architecture-and-file-size.md`](modular-architecture-and-file-size.md) and
[`ipados-hig.md`](ipados-hig.md). Background and migration tasks:
[`docs/reviews/2026-11-13-ui-refactoring-plan.md`](../../docs/reviews/2026-11-13-ui-refactoring-plan.md).

Gates are split into **A. Automated** (enforced by `scripts/check-ui-gates.sh`, ratchet — counts may
only go down) and **B. Review checklist** (enforced by `architect-reviewer` / `ux-reviewer` / `qa-analyst`).
A change is **not done** until every gate passes.

---

## A. Automated gates (`./scripts/check-ui-gates.sh`)

Ratchet: counts are compared with `scripts/ui-gates-baseline.txt`. **New violations fail the gate.**
When you remove violations, run `./scripts/check-ui-gates.sh --update-baseline` and commit the lower
baseline. Never raise a baseline number to make a gate pass (a reviewer must reject it).

| Gate | Rule | Fix |
| :--- | :--- | :--- |
| **G1** | No `.ts/.tsx` file above 800 lines (data/i18n exempt) | Split into a folder + barrel |
| **G2** | No raw `<select>/<button>/<input>/<textarea>` outside `components/ui/` | Use the shared primitive (`Button`, `Select`, `Input`, `Switch`, `Checkbox`, `SegmentedButton`) |
| **G3** | No direct `localStorage`/`sessionStorage` outside the storage layer | `usePersistentState(StorageKey.X, default)` / settings context |
| **G4** | No literal storage keys, channel or Tauri event names, sync message types | `StorageKey`, `SYNC_CHANNEL_NAME`, `TauriEventName`, `SyncMessageType` in `types/enums.ts` |
| **G5** | No `any`, `as any`, `@ts-ignore`, `@ts-nocheck`, `@ts-expect-error` | Proper types / type guards |
| **G6** | No `t: TranslateFn` / `language` component props | `useI18n()` / `I18nContext` |
| **G7** | No literal text in `aria-label`, `title`, `placeholder`, `alt` | `t('key')` (EN + RU dictionaries) |
| **G8** | No literal sentences between JSX tags | `t('key')` |
| **G9** | No `ui/foo.tsx` next to `ui/foo/` (import ambiguity) | One canonical file or folder, import via `@/components/ui` barrel |
| **G10** | No `@tauri-apps/api/{core,event}` imports in `components/**` | Wrap in a hook/service (`useTauriEvent`, `usePlatform`, …) |
| **G11** | A file using `setTimeout` must clean up (`clearTimeout`) | `useTransientMessage` / effect cleanup |
| **G12** | No array index as React `key` | Stable id |

Run it with the rest of the verification battery:

```bash
cd host-app && npm run build && cd ..   # tsc + vite must be clean
./scripts/check-ui-gates.sh              # must print "UI gates passed."
./scripts/check-memory-bank.sh
```

---

## B. Review checklist (every UI PR)

### B1. Component design
- [ ] **Reuse first.** Search `components/ui/` (and `components/modes/shared/`) before writing markup. A
      pattern appearing a 2nd time (icon tile, settings row, modal header/tab/feedback shell, confirm
      dialog) becomes a shared component — never copy-paste Tailwind blobs.
- [ ] **Single responsibility & size.** One component = one job; function body ≲ 150 lines, file ≲ 500
      (hard 800). Sections, rows and dialogs live in sub-components of the domain folder.
- [ ] **Props budget.** ≤ 8 props per component. More → group into a typed object, split the component,
      or read from a context. Never spread a whole hook object (`teamManager`, `{...gameState}`) into a
      child that needs 2 fields — pass the 2 fields or use a selector hook.
- [ ] **No new prop drilling** of cross-cutting state (i18n, settings, connection, devices, teams,
      game session, toasts) through more than one intermediate component. Use the context/hook.
- [ ] **Presentational vs. orchestration.** Components render; hooks own side effects, device I/O,
      persistence, timers and subscriptions (see `modular-architecture-and-file-size.md` §3).
- [ ] **Composition over flags.** Prefer `children`/slots to boolean-prop explosions; variants through
      `cva` (`class-variance-authority`) with a typed `variant` union/enum.
- [ ] **Imports** go through the `@/components/ui` barrel; no deep imports into `ui/*/`.

### B2. Hooks & state
- [ ] **Meaningful hooks over hook clusters.** ≥ 3 related `useState/useEffect/useRef` that model one
      concern → extract a named custom hook (`usePersistentState`, `useTransientMessage`,
      `useDisclosure`, `useAsyncAction`, `useButtonEvent`, `useLatest`, …) returning a small API.
- [ ] **Derive, don't sync.** No effect that only copies props/state into other state; compute during
      render (`useMemo` only when measured/expensive).
- [ ] **No refs written during render**; "latest value" refs updated in an effect or via
      `useLatest`/`useEventCallback`.
- [ ] **Effect hygiene.** Complete dependency array (no `eslint-disable` for hooks rules); every
      subscription/timer/listener returns a cleanup that is safe under StrictMode double-mount
      (including async `listen()` unlisten: guard against unmount-before-resolve).
- [ ] **Pure updaters.** `setState(prev => …)` updaters have no side effects (no `setOther`,
      `invoke`, `postMessage` inside them — TD-010).
- [ ] **Stable identities.** Callbacks/objects passed to memoized children or context values are
      memoized (`useCallback`/`useMemo`); context values are split **state vs actions** and not recreated
      each render.
- [ ] **High-frequency state (≥ 4 Hz, e.g. game ticks)** never lives in a broad context — use the
      external store + selector hook (`useSyncExternalStore`).

### B3. Contexts
- [ ] A context exists only for state needed by ≥ 3 distant consumers; otherwise lift state/pass props.
- [ ] Provider placement and nesting order follow the plan (`I18n → Toast → Settings → Connection →
      Devices → Teams → GameSession → ShellUi`); no circular provider dependencies.
- [ ] Each context ships a typed `useXxx()` hook that **throws** when used outside its provider; the raw
      `Context` object is not exported.
- [ ] Each context has a unit test for its reducer/actions (no UI rendering needed).

### B4. Types, enums, i18n (extends `code-standards.md`)
- [ ] Domain values, tab ids, variants, storage keys, event/channel names are **enums/constants** in
      `src/types/enums.ts` — zero magic strings in logic or props.
- [ ] All user-visible text, `aria-label`, `title`, `placeholder`, empty states, toasts, and
      `sr-only` text via `t('key')`; keys added to **both** `en` and `ru` dictionaries (primitives must not
      hard-code English defaults like "Confirm"/"Cancel"/"Close").
- [ ] Props have explicit interfaces (no inline `{ ... }: any`); no non-null `!` assertions without a
      comment; discriminated unions for variant-heavy states.

### B5. Resilience & performance
- [ ] Every route/modal/mode entry sits under an **Error Boundary**; failures surface via toast/console
      viewer — no empty `.catch(() => {})`; log with context or handle.
- [ ] Large optional UI (modals, mode admin/presenter views) is lazy-loaded (`React.lazy` +
      `Suspense`); list items use stable keys; list-row components are `memo`-wrapped when the list is
      ≥ 20 items or re-renders at game-tick rate.
- [ ] No inline object/array/arrow literals as props to `memo`'d children in hot paths.

### B6. Accessibility & iPad (extends `ipados-hig.md`, `ui-design-guidelines.md`)
- [ ] Interactive elements are real `<button>`/`<a>`/inputs with accessible names; icon-only controls
      have an `aria-label` (i18n'd). Custom switches/tabs/dialogs use Radix (focus trap, roles, Esc).
- [ ] Touch targets ≥ 44×44 pt (`min-h-11 min-w-11` or `size="lg"`), no hover-only actions
      (provide `focus-visible`/touch alternative).
- [ ] Visible focus state, sufficient contrast in dark theme, state not conveyed by colour alone.
- [ ] Layout verified at iPad (portrait + landscape, Split View), Mac, and projector view; EN **and** RU
      strings do not overflow.
- [ ] Follows palette/radius/typography rules in `ui-design-guidelines.md` (`rounded-2xl/xl/full`,
      `font-mono` only for numeric readouts, mode accent tokens, `min-h-[100dvh]`).

### B7. Tests
- [ ] New pure logic (mode state machines, reducers, selectors, utils, hooks with logic) ships with
      Vitest tests (once TD-015 bootstrap lands: **mandatory**; until then, list the manual
      verification in the PR).
- [ ] UI behaviour changes are covered by a Playwright test against the mock-box test mode when the flow
      is user-critical (connect → assign boxes → start mode → score).

---

## C. Enforcement workflow

1. **Implement** (`frontend-developer`): before opening the PR run `npm run build` +
   `./scripts/check-ui-gates.sh`; self-check section B; state in the report which gates were touched.
2. **Review** (`architect-reviewer` Mode 2): walks section B and re-runs the script; any raised
   baseline, `eslint-disable`, `@ts-expect-error` or added exception without an ADR/TD entry is a
   **Blocker**.
3. **Verify** (`qa-analyst`): includes `./scripts/check-ui-gates.sh` in the build battery.
4. **UX Review** (`ux-reviewer`): validates section B6 on device sizes.
5. **Close**: lowered baselines are committed with the PR that lowered them; when a gate reaches `0`,
   the baseline is `0` and the gate becomes a hard rule.

### Exceptions
A gate may be bypassed only for a concrete reason recorded **next to the code** as
`// ui-gate-exception: G<n> <reason> (TD-NNN)` and in `docs/technical-debt.md`. Exceptions inside
`components/ui/` for G2 are inherent (primitives wrap raw elements) and need no annotation.

### Roadmap (tighten over time)
- With TD-015 (Vitest + ESLint): add `eslint-plugin-react-hooks` (`rules-of-hooks`, `exhaustive-deps` as
  errors), `jsx-a11y`, `react/jsx-key`, `no-restricted-imports` (deep `ui/*/` imports, `@tauri-apps/*`
  in `components/**`) and replace the grep-based G5/G10/G12 with ESLint rules.
- Add a props-count and function-length lint (`max-lines-per-function`, custom rule for B1 props budget).
- Run `scripts/check-ui-gates.sh` in CI on every PR.
