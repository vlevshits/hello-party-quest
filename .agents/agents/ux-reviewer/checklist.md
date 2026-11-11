# Quest Hub UX & Accessibility Checklist

1. **iPad Touch & Accessibility (WCAG 2.2 AA)**
   - Interactive controls ≥ 44×44 pt with adequate hit spacing; zero hover-only actions.
   - Text contrast ≥ 4.5:1 (≥ 3:1 large text / UI borders) over `bg-zinc-900/30` glass cards.
   - Icon-only buttons carry localized `aria-label`s; dialogs trap focus and close on `Escape`; status is never conveyed by colour alone.
   - Respects `prefers-reduced-motion`.
2. **Live Host Speed & Hierarchy**
   - Primary round actions (Start, Award, Penalty, Next Round, Reset) reachable in a single tap without scrolling or menu hunting.
   - Destructive actions (score reset, clearing rosters/media) visually distinct and guarded against accidental taps.
3. **Spectator Projector Legibility**
   - Headlines, scores, timers, emoji clues, and team banners readable from across a room at 1080p (`16:9` and `4:3`).
   - Zero operator-only chrome or debug controls leaking onto the projector screen.
4. **Layout, Bento Rhythm & Cyrillic Expansion**
   - No clipped or wrapping breakage with longer Russian strings (`RU` typically 20–35% wider than `EN`).
   - No orphan bento grid cells; `min-h-[100dvh]` viewport stability without unwanted scrollbars.
5. **Design System & State Completeness**
   - Uses `components/ui/*` shadcn primitives, `lucide-react` icons, and exact mode accent tokens from `.agents/rules/ui-design-guidelines.md`.
   - Clear empty/disconnected/test-mode/loading/error states.

