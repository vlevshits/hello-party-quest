import { GamePhase, RoundTwist } from "./gameTypes";

export function renderMascotSvg(
  twist: RoundTwist,
  phase: GamePhase,
  winnerBoxId: number | null,
  inflatingCount: number,
): string {
  if (phase === "match_over") {
    return `
      <svg class="mascot-svg mascot-bounce" viewBox="0 0 160 160" aria-hidden="true">
        <circle cx="80" cy="80" r="68" fill="#FEF08A" stroke="#1E1B4B" stroke-width="5"/>
        <path d="M48 44 H112 V72 C112 95 98 108 80 108 C62 108 48 95 48 72 Z" fill="#FACC15" stroke="#1E1B4B" stroke-width="5"/>
        <path d="M48 52 H32 C28 74 38 82 48 80" fill="none" stroke="#1E1B4B" stroke-width="5" stroke-linecap="round"/>
        <path d="M112 52 H128 C132 74 122 82 112 80" fill="none" stroke="#1E1B4B" stroke-width="5" stroke-linecap="round"/>
        <rect x="72" y="108" width="16" height="18" fill="#FACC15" stroke="#1E1B4B" stroke-width="5"/>
        <rect x="54" y="126" width="52" height="14" rx="6" fill="#FB923C" stroke="#1E1B4B" stroke-width="5"/>
        <text x="80" y="82" text-anchor="middle" font-size="26">⭐</text>
      </svg>
    `;
  }

  if (twist === "golden_snack") {
    const cls = phase === "go_active" ? "mascot-bounce" : "";
    return `
      <svg class="mascot-svg ${cls}" viewBox="0 0 160 160" aria-hidden="true">
        <circle cx="80" cy="82" r="56" fill="#FACC15" stroke="#1E1B4B" stroke-width="5"/>
        <path d="M30 78 C35 45 60 32 80 32 C105 32 128 48 130 78 C118 86 105 74 92 84 C80 92 66 76 52 84 C40 90 34 84 30 78 Z" fill="#F472B6" stroke="#1E1B4B" stroke-width="5"/>
        <circle cx="80" cy="82" r="18" fill="#FFFBEB" stroke="#1E1B4B" stroke-width="5"/>
        <rect x="54" y="48" width="14" height="6" rx="3" transform="rotate(-20 54 48)" fill="#38BDF8" stroke="#1E1B4B" stroke-width="2"/>
        <rect x="92" y="46" width="14" height="6" rx="3" transform="rotate(24 92 46)" fill="#4ADE80" stroke="#1E1B4B" stroke-width="2"/>
        <rect x="104" y="64" width="14" height="6" rx="3" transform="rotate(-12 104 64)" fill="#FDE047" stroke="#1E1B4B" stroke-width="2"/>
        <text x="24" y="34" font-size="22">✨</text>
        <text x="122" y="36" font-size="22">✨</text>
      </svg>
    `;
  }

  if (twist === "balloon") {
    const pumping = inflatingCount > 0;
    const scale =
      phase === "round_result" && winnerBoxId !== null
        ? 0.65
        : pumping
          ? 1.12
          : 0.92;
    const cls = pumping ? "mascot-wobble" : "mascot-bounce";
    return `
      <svg class="mascot-svg ${cls}" style="transform: scale(${scale})" viewBox="0 0 160 160" aria-hidden="true">
        <path d="M80 116 Q70 134 86 150" fill="none" stroke="#1E1B4B" stroke-width="4" stroke-linecap="round"/>
        <ellipse cx="80" cy="68" rx="46" ry="54" fill="#F472B6" stroke="#1E1B4B" stroke-width="5"/>
        <polygon points="80,118 71,128 89,128" fill="#EC4899" stroke="#1E1B4B" stroke-width="4"/>
        <ellipse cx="62" cy="48" rx="10" ry="18" transform="rotate(-20 62 48)" fill="#FBCFE8" opacity="0.85"/>
        <circle cx="65" cy="68" r="5" fill="#1E1B4B"/>
        <circle cx="95" cy="68" r="5" fill="#1E1B4B"/>
        <path d="M70 84 Q80 94 90 84" fill="none" stroke="#1E1B4B" stroke-width="4.5" stroke-linecap="round"/>
      </svg>
    `;
  }

  const isGo = phase === "go_active";
  const isReady = phase === "ready_wait";
  const bodyColor = isGo ? "#4ADE80" : isReady ? "#FB7185" : "#38BDF8";
  const cls = isGo ? "mascot-bounce" : isReady ? "mascot-wobble" : "";
  return `
    <svg class="mascot-svg ${cls}" viewBox="0 0 160 160" aria-hidden="true">
      <rect x="26" y="34" width="108" height="98" rx="38" fill="${bodyColor}" stroke="#1E1B4B" stroke-width="5"/>
      <circle cx="58" cy="72" r="${isGo ? 19 : 14}" fill="#FFFFFF" stroke="#1E1B4B" stroke-width="4.5"/>
      <circle cx="102" cy="72" r="${isGo ? 19 : 14}" fill="#FFFFFF" stroke="#1E1B4B" stroke-width="4.5"/>
      ${
        isReady
          ? `<line x1="44" y1="66" x2="72" y2="70" stroke="#1E1B4B" stroke-width="5" stroke-linecap="round"/>
             <line x1="88" y1="70" x2="116" y2="66" stroke="#1E1B4B" stroke-width="5" stroke-linecap="round"/>`
          : ""
      }
      <circle cx="58" cy="74" r="${isGo ? 8 : 6}" fill="#1E1B4B"/>
      <circle cx="102" cy="74" r="${isGo ? 8 : 6}" fill="#1E1B4B"/>
      <path d="${isGo ? "M56 102 Q80 124 104 102 Z" : "M60 105 Q80 112 100 105"}" fill="${isGo ? "#1E1B4B" : "none"}" stroke="#1E1B4B" stroke-width="5" stroke-linecap="round"/>
    </svg>
  `;
}
