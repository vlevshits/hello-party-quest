import { PictureSet } from "../types";
import { getCurrentLanguage, getTranslation } from "../../hooks/useI18n";

function createSvgDataUri(bgGradient: string, iconEmoji: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        ${bgGradient}
      </linearGradient>
      <radialGradient id="glow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.25"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0.6"/>
      </radialGradient>
    </defs>
    <rect width="1200" height="800" fill="url(#bg)"/>
    <rect width="1200" height="800" fill="url(#glow)"/>
    <circle cx="600" cy="400" r="180" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.2)" stroke-width="4"/>
    <text x="600" y="430" font-family="system-ui, sans-serif" font-size="140" text-anchor="middle" dominant-baseline="middle">${iconEmoji}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function buildDefaultPictureSets(): PictureSet[] {
  const lang = getCurrentLanguage();
  const tr = (key: Parameters<typeof getTranslation>[1]) => getTranslation(lang, key);

  return [
    {
      id: "set-movies",
      name: tr("defaultSetMovies"),
      items: [
        {
          id: "pic-movie-1",
          setId: "set-movies",
          title: tr("defaultPicMovie1"),
          imageUrl: createSvgDataUri('<stop offset="0%" stop-color="#0f172a"/><stop offset="100%" stop-color="#0284c7"/>', "🎬"),
          zoomPoint: { x: 50, y: 45 },
        },
        {
          id: "pic-movie-2",
          setId: "set-movies",
          title: tr("defaultPicMovie2"),
          imageUrl: createSvgDataUri('<stop offset="0%" stop-color="#4c1d95"/><stop offset="100%" stop-color="#db2777"/>', "🍿"),
          zoomPoint: { x: 50, y: 50 },
        },
        {
          id: "pic-movie-3",
          setId: "set-movies",
          title: tr("defaultPicMovie3"),
          imageUrl: createSvgDataUri('<stop offset="0%" stop-color="#064e3b"/><stop offset="100%" stop-color="#10b981"/>', "🏆"),
          zoomPoint: { x: 50, y: 50 },
        },
      ],
    },
    {
      id: "set-bday",
      name: tr("defaultSetBirthday"),
      items: [
        {
          id: "pic-bday-1",
          setId: "set-bday",
          title: tr("defaultPicBday1"),
          imageUrl: createSvgDataUri('<stop offset="0%" stop-color="#78350f"/><stop offset="100%" stop-color="#f59e0b"/>', "🎂"),
          zoomPoint: { x: 50, y: 50 },
        },
        {
          id: "pic-bday-2",
          setId: "set-bday",
          title: tr("defaultPicBday2"),
          imageUrl: createSvgDataUri('<stop offset="0%" stop-color="#831843"/><stop offset="100%" stop-color="#f43f5e"/>', "🎈"),
          zoomPoint: { x: 50, y: 50 },
        },
        {
          id: "pic-bday-3",
          setId: "set-bday",
          title: tr("defaultPicBday3"),
          imageUrl: createSvgDataUri('<stop offset="0%" stop-color="#1e1b4b"/><stop offset="100%" stop-color="#6366f1"/>', "🎁"),
          zoomPoint: { x: 50, y: 50 },
        },
      ],
    },
  ];
}

export const DEFAULT_PICTURE_SETS: PictureSet[] = buildDefaultPictureSets();

