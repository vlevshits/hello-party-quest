import { MovieCategory, MovieItem, MovieList, PictureItem, PictureSet } from "../modes/types";
import { Team, TeamRosterTemplate, TeamTemplateMember } from "../types/team";

/**
 * Allows only safe inline image data URLs (`data:image/...`) or HTTPS URLs (`https://...`).
 * Rejects `javascript:`, `file:`, `data:text/html`, plain `http://`, and malformed strings.
 */
export function isSafeImageUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("data:image/")) {
    return /^data:image\/(png|jpe?g|webp|gif|svg\+xml|avif|bmp);/i.test(trimmed);
  }
  if (trimmed.startsWith("https://")) {
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === "https:";
    } catch {
      return false;
    }
  }
  return false;
}

function sanitizeZoomPoint(raw: unknown): { x: number; y: number } | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const candidate = raw as Record<string, unknown>;
  const x = typeof candidate.x === "number" && Number.isFinite(candidate.x)
    ? Math.max(0, Math.min(100, candidate.x))
    : undefined;
  const y = typeof candidate.y === "number" && Number.isFinite(candidate.y)
    ? Math.max(0, Math.min(100, candidate.y))
    : undefined;
  if (x === undefined || y === undefined) return undefined;
  return { x, y };
}

/**
 * Validates and sanitizes an imported PictureSet[] JSON payload (`SEC-01`).
 * Returns `null` if the payload structure is invalid or contains zero valid sets.
 */
export function validateImportedPictureSets(raw: unknown): PictureSet[] | null {
  const rawSets = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object" && Array.isArray((raw as Record<string, unknown>).sets)
      ? (raw as Record<string, unknown>).sets as unknown[]
      : null;

  if (!rawSets || rawSets.length === 0) return null;

  const validatedSets: PictureSet[] = [];

  for (const entry of rawSets) {
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    const setId = typeof obj.id === "string" && obj.id.trim() ? obj.id.trim() : `set-${Date.now()}-${validatedSets.length}`;
    const name = typeof obj.name === "string" && obj.name.trim() ? obj.name.trim().slice(0, 120) : "";
    if (!name || !Array.isArray(obj.items)) continue;

    const validItems: PictureItem[] = [];
    for (const rawItem of obj.items) {
      if (!rawItem || typeof rawItem !== "object") continue;
      const itemObj = rawItem as Record<string, unknown>;
      if (!isSafeImageUrl(itemObj.imageUrl)) {
        continue;
      }
      const id =
        typeof itemObj.id === "string" && itemObj.id.trim()
          ? itemObj.id.trim()
          : `pic-${Date.now()}-${validItems.length}`;
      const title =
        typeof itemObj.title === "string" && itemObj.title.trim()
          ? itemObj.title.trim().slice(0, 200)
          : undefined;
      const zoomPoint = sanitizeZoomPoint(itemObj.zoomPoint);

      validItems.push({
        id,
        imageUrl: itemObj.imageUrl.trim(),
        setId,
        ...(title ? { title } : {}),
        ...(zoomPoint ? { zoomPoint } : {}),
      });
    }

    validatedSets.push({
      id: setId,
      name,
      items: validItems,
    });
  }

  return validatedSets.length > 0 ? validatedSets : null;
}

const VALID_MOVIE_TYPES = new Set<string>([
  MovieCategory.Movie,
  MovieCategory.Series,
  MovieCategory.Cartoon,
]);

/**
 * Validates and sanitizes an imported Guess the Movie JSON payload (`SEC-01`).
 */
export function validateImportedMoviesPayload(
  raw: unknown
): { movies: MovieItem[]; customLists?: MovieList[] } | null {
  let rawMovies: unknown[] | null = null;
  let rawLists: unknown[] | null = null;

  if (Array.isArray(raw)) {
    rawMovies = raw;
  } else if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.movies)) {
      rawMovies = obj.movies;
    }
    if (Array.isArray(obj.customLists)) {
      rawLists = obj.customLists;
    }
  }

  if (!rawMovies || rawMovies.length === 0) return null;

  const validatedMovies: MovieItem[] = [];

  for (const item of rawMovies) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;

    // Reject items carrying unsafe URL fields if any unexpected imageUrl property is present
    if ("imageUrl" in obj && obj.imageUrl !== undefined && !isSafeImageUrl(obj.imageUrl)) {
      continue;
    }

    const titleEn = typeof obj.title_en === "string" ? obj.title_en.trim().slice(0, 200) : "";
    const titleRu = typeof obj.title_ru === "string" ? obj.title_ru.trim().slice(0, 200) : "";
    const fallbackTitle = typeof obj.title === "string" ? obj.title.trim().slice(0, 200) : "";
    const resolvedTitle = fallbackTitle || titleEn || titleRu;
    if (!resolvedTitle) continue;

    if (!Array.isArray(obj.emojis)) continue;
    const emojis = obj.emojis
      .filter((e): e is string => typeof e === "string" && e.trim().length > 0)
      .map((e) => e.trim().slice(0, 16));
    if (emojis.length === 0) continue;

    const rawType = typeof obj.type === "string" ? obj.type.trim().toLowerCase() : MovieCategory.Movie;
    const type = (VALID_MOVIE_TYPES.has(rawType) ? rawType : MovieCategory.Movie) as MovieItem["type"];
    const year =
      typeof obj.year === "number" && Number.isFinite(obj.year)
        ? Math.max(1880, Math.min(2100, Math.trunc(obj.year)))
        : new Date().getFullYear();

    const id =
      typeof obj.id === "string" && obj.id.trim()
        ? obj.id.trim()
        : `m-imp-${Date.now()}-${validatedMovies.length}`;

    validatedMovies.push({
      id,
      title: resolvedTitle,
      title_en: titleEn || resolvedTitle,
      title_ru: titleRu || resolvedTitle,
      category: typeof obj.category === "string" ? obj.category.trim().slice(0, 120) : "",
      ...(typeof obj.category_ru === "string" ? { category_ru: obj.category_ru.trim().slice(0, 120) } : {}),
      type,
      year,
      emojis,
      ...(typeof obj.description_en === "string" ? { description_en: obj.description_en.trim().slice(0, 1000) } : {}),
      ...(typeof obj.description_ru === "string" ? { description_ru: obj.description_ru.trim().slice(0, 1000) } : {}),
    });
  }

  if (validatedMovies.length === 0) return null;

  let customLists: MovieList[] | undefined;
  if (rawLists) {
    const validIds = new Set(validatedMovies.map((m) => m.id));
    customLists = [];
    for (const listEntry of rawLists) {
      if (!listEntry || typeof listEntry !== "object") continue;
      const lObj = listEntry as Record<string, unknown>;
      const name = typeof lObj.name === "string" ? lObj.name.trim().slice(0, 120) : "";
      if (!name || !Array.isArray(lObj.movieIds)) continue;
      const movieIds = lObj.movieIds.filter(
        (id): id is string => typeof id === "string" && validIds.has(id)
      );
      customLists.push({
        id: typeof lObj.id === "string" && lObj.id.trim() ? lObj.id.trim() : `list-${Date.now()}-${customLists.length}`,
        name,
        ...(typeof lObj.name_ru === "string" ? { name_ru: lObj.name_ru.trim().slice(0, 120) } : {}),
        ...(typeof lObj.description === "string" ? { description: lObj.description.trim().slice(0, 300) } : {}),
        movieIds,
      });
    }
  }

  return { movies: validatedMovies, ...(customLists ? { customLists } : {}) };
}

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function parseTemplateMember(raw: unknown): TeamTemplateMember | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === "string" ? obj.id.trim() : "";
  const name = typeof obj.name === "string" ? obj.name.trim().slice(0, 120) : "";
  const color = typeof obj.color === "string" ? obj.color.trim() : "";
  if (!id || !name || !HEX_COLOR_RE.test(color)) return null;
  return {
    id,
    name,
    color,
    ...(typeof obj.icon === "string" && obj.icon.trim() ? { icon: obj.icon.trim().slice(0, 16) } : {}),
  };
}

function parseSessionTeam(raw: unknown): Team | null {
  const member = parseTemplateMember(raw);
  if (!member) return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.score !== "number" || !Number.isFinite(obj.score) || obj.score < 0) {
    return null;
  }
  return {
    ...member,
    score: obj.score,
    isLockedOut: typeof obj.isLockedOut === "boolean" ? obj.isLockedOut : false,
    ...(typeof obj.buttonKey === "string" && obj.buttonKey.trim()
      ? { buttonKey: obj.buttonKey.trim().slice(0, 32) }
      : {}),
    stats: { reactionTimes: [], roundWins: 0 },
    history: {},
  };
}

/**
 * Validates and sanitizes an imported Team Roster JSON payload (`REV-04`).
 * Accepts `{ templates: TeamRosterTemplate[], activeSession?: { templateId?: string | null, teams: Team[] } }`
 * or a direct `TeamRosterTemplate[]` array. Returns `null` if invalid.
 */
export function validateImportedRostersPayload(raw: unknown): {
  templates: TeamRosterTemplate[];
  activeSession?: { templateId: string | null; teams: Team[] };
} | null {
  let rawTemplates: unknown[] | null = null;
  let rawActiveSession: Record<string, unknown> | null = null;

  if (Array.isArray(raw)) {
    rawTemplates = raw;
  } else if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.templates)) {
      rawTemplates = obj.templates;
    }
    if (obj.activeSession && typeof obj.activeSession === "object") {
      rawActiveSession = obj.activeSession as Record<string, unknown>;
    }
  }

  if (!rawTemplates || rawTemplates.length === 0) return null;

  const templates: TeamRosterTemplate[] = [];
  for (const entry of rawTemplates) {
    if (!entry || typeof entry !== "object") return null;
    const tObj = entry as Record<string, unknown>;
    const id = typeof tObj.id === "string" ? tObj.id.trim() : "";
    const name = typeof tObj.name === "string" ? tObj.name.trim().slice(0, 120) : "";
    if (!id || !name || !Array.isArray(tObj.teams) || tObj.teams.length === 0) {
      return null;
    }
    const members: TeamTemplateMember[] = [];
    for (const rawMember of tObj.teams) {
      const parsedMember = parseTemplateMember(rawMember);
      if (!parsedMember) return null;
      members.push(parsedMember);
    }
    const createdAt =
      typeof tObj.createdAt === "number" && Number.isFinite(tObj.createdAt)
        ? tObj.createdAt
        : Date.now();
    templates.push({ id, name, createdAt, teams: members });
  }

  if (templates.length === 0) return null;

  let activeSession: { templateId: string | null; teams: Team[] } | undefined;
  if (rawActiveSession && Array.isArray(rawActiveSession.teams)) {
    if (rawActiveSession.teams.length === 0) return null;
    const sessionTeams: Team[] = [];
    for (const rawTeam of rawActiveSession.teams) {
      const parsedTeam = parseSessionTeam(rawTeam);
      if (!parsedTeam) return null;
      sessionTeams.push(parsedTeam);
    }
    const templateId =
      typeof rawActiveSession.templateId === "string" && rawActiveSession.templateId.trim()
        ? rawActiveSession.templateId.trim()
        : null;
    activeSession = { templateId, teams: sessionTeams };
  }

  return { templates, ...(activeSession ? { activeSession } : {}) };
}

