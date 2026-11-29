import {
  MovieCategory,
  MovieItem,
  MovieList,
  PictureItem,
  PictureSet,
  QuizInfoSlide,
  QuizMediaAsset,
  QuizOption,
  QuizProgram,
  QuizQuestionSlide,
  QuizSlide,
} from "../modes/types";
import {
  QuizFontFamily,
  QuizInputMode,
  QuizMediaKind,
  QuizMediaSource,
  QuizScoringMode,
  QuizSlideLayout,
  QuizSlideType,
} from "../types/enums";
import { Team, TeamRosterTemplate, TeamTemplateMember } from "../types/team";
import { sanitizeRichText } from "./richText";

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

export const QUIZ_MAX_MEDIA_BYTES = 250 * 1024 * 1024;
export const QUIZ_MAX_MANIFEST_BYTES = 10 * 1024 * 1024;
export const QUIZ_MAX_BUNDLE_UNCOMPRESSED_BYTES = 1024 * 1024 * 1024;
export const QUIZ_MAX_ARCHIVE_ENTRIES = 500;

const SAFE_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const QHMEDIA_URL_RE = /^qhmedia:\/\/localhost\/([A-Za-z0-9_-]{1,128})\/([A-Za-z0-9_-]{1,128})\.([a-z0-9]{1,10})$/;
const BUNDLE_MEDIA_PATH_RE = /^media\/([A-Za-z0-9_-]{1,128})\.([a-z0-9]{1,10})$/;

const VALID_QUIZ_INPUT_MODES = new Set<string>(Object.values(QuizInputMode));
const VALID_QUIZ_MEDIA_KINDS = new Set<string>(Object.values(QuizMediaKind));
const VALID_QUIZ_MEDIA_SOURCES = new Set<string>(Object.values(QuizMediaSource));
const VALID_QUIZ_SLIDE_LAYOUTS = new Set<string>(Object.values(QuizSlideLayout));
const VALID_QUIZ_FONT_FAMILIES = new Set<string>(Object.values(QuizFontFamily));

export interface QuizBundleManifestPayload {
  schemaVersion: "1.0";
  exportedAt: number;
  program: QuizProgram;
}

export function isSafeQhMediaUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.includes("..") || trimmed.includes("\\") || trimmed.includes("\0")) {
    return false;
  }
  return QHMEDIA_URL_RE.test(trimmed);
}

export function isSafeBundleMediaPath(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.includes("..") || trimmed.includes("\\") || trimmed.includes("\0")) {
    return false;
  }
  return BUNDLE_MEDIA_PATH_RE.test(trimmed);
}

export function isSafeQuizMediaUrl(
  value: unknown,
  source?: QuizMediaSource,
  allowBundleRelativePath = false
): value is string {
  if (source !== undefined && source !== QuizMediaSource.Local) {
    return false;
  }
  return (
    isSafeQhMediaUrl(value) ||
    (allowBundleRelativePath && isSafeBundleMediaPath(value))
  );
}

export function validateQuizMediaAsset(
  raw: unknown,
  opts?: { allowBundleRelativePath?: boolean }
): QuizMediaAsset | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === "string" ? obj.id.trim() : "";
  if (!SAFE_ID_RE.test(id)) return null;

  const kind = typeof obj.kind === "string" ? obj.kind : "";
  const source = typeof obj.source === "string" ? obj.source : "";
  if (!VALID_QUIZ_MEDIA_KINDS.has(kind) || !VALID_QUIZ_MEDIA_SOURCES.has(source)) {
    return null;
  }

  const typedSource = source as QuizMediaSource;
  if (!isSafeQuizMediaUrl(obj.url, typedSource, opts?.allowBundleRelativePath ?? false)) {
    return null;
  }

  const byteSize =
    typeof obj.byteSize === "number" && Number.isFinite(obj.byteSize) && obj.byteSize >= 0
      ? Math.trunc(obj.byteSize)
      : 0;
  if (byteSize > QUIZ_MAX_MEDIA_BYTES) return null;

  const mimeType =
    typeof obj.mimeType === "string" ? obj.mimeType.trim().slice(0, 128) : "";
  const fileName =
    typeof obj.fileName === "string" && obj.fileName.trim()
      ? obj.fileName.trim().slice(0, 255)
      : id;
  const durationSec =
    typeof obj.durationSec === "number" && Number.isFinite(obj.durationSec) && obj.durationSec >= 0
      ? obj.durationSec
      : undefined;

  return {
    id,
    kind: kind as QuizMediaKind,
    source: typedSource,
    url: (obj.url as string).trim(),
    mimeType,
    fileName,
    byteSize,
    ...(durationSec !== undefined ? { durationSec } : {}),
  };
}

function validateQuizOption(
  raw: unknown,
  opts?: { allowBundleRelativePath?: boolean }
): QuizOption | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === "string" && obj.id.trim() ? obj.id.trim().slice(0, 128) : "";
  if (!id) return null;

  let image: QuizMediaAsset | undefined;
  if (obj.image !== undefined && obj.image !== null) {
    const parsed = validateQuizMediaAsset(obj.image, opts);
    if (!parsed) return null;
    image = parsed;
  }

  const label =
    typeof obj.label === "string" && obj.label.trim()
      ? obj.label.trim().slice(0, 240)
      : undefined;
  if (!label && !image) return null;

  return {
    id,
    ...(label ? { label } : {}),
    ...(image ? { image } : {}),
    isCorrect: Boolean(obj.isCorrect),
  };
}

function validateQuizSlide(
  raw: unknown,
  inputMode: QuizInputMode,
  opts?: { allowBundleRelativePath?: boolean }
): QuizSlide | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === "string" && obj.id.trim() ? obj.id.trim().slice(0, 128) : "";
  if (!id) return null;

  let media: QuizMediaAsset | undefined;
  if (obj.media !== undefined && obj.media !== null) {
    const parsedMedia = validateQuizMediaAsset(obj.media, opts);
    if (!parsedMedia) return null;
    media = parsedMedia;
  }

  let background: QuizMediaAsset | undefined;
  if (obj.background !== undefined && obj.background !== null) {
    const parsedBg = validateQuizMediaAsset(obj.background, opts);
    if (!parsedBg || parsedBg.kind !== QuizMediaKind.Image) return null;
    background = parsedBg;
  }

  let layout: QuizSlideLayout | undefined;
  if (obj.layout !== undefined && obj.layout !== null) {
    if (typeof obj.layout !== "string" || !VALID_QUIZ_SLIDE_LAYOUTS.has(obj.layout)) {
      return null;
    }
    layout = obj.layout as QuizSlideLayout;
  }

  let font: QuizFontFamily | undefined;
  if (obj.font !== undefined && obj.font !== null) {
    if (typeof obj.font !== "string" || !VALID_QUIZ_FONT_FAMILIES.has(obj.font)) {
      return null;
    }
    font = obj.font as QuizFontFamily;
  }

  if (obj.type === QuizSlideType.Info) {
    const title = typeof obj.title === "string" ? obj.title.trim().slice(0, 240) : "";
    if (!title) return null;
    const rawBody =
      typeof obj.body === "string" ? sanitizeRichText(obj.body.slice(0, 6000)) : "";
    const body = rawBody || undefined;
    const slide: QuizInfoSlide = {
      id,
      type: QuizSlideType.Info,
      title,
      ...(body ? { body } : {}),
      ...(media ? { media } : {}),
      ...(background ? { background } : {}),
      ...(layout ? { layout } : {}),
      ...(font ? { font } : {}),
    };
    return slide;
  }

  if (obj.type === QuizSlideType.Question) {
    const prompt = typeof obj.prompt === "string" ? obj.prompt.trim().slice(0, 1000) : "";
    if (!prompt) return null;

    let revealMedia: QuizMediaAsset | undefined;
    if (obj.revealMedia !== undefined && obj.revealMedia !== null) {
      const parsedReveal = validateQuizMediaAsset(obj.revealMedia, opts);
      if (!parsedReveal) return null;
      revealMedia = parsedReveal;
    }

    let options: QuizOption[] | undefined;
    if (Array.isArray(obj.options)) {
      const validOptions: QuizOption[] = [];
      for (const rawOpt of obj.options) {
        const parsedOpt = validateQuizOption(rawOpt, opts);
        if (!parsedOpt) return null;
        validOptions.push(parsedOpt);
      }
      options = validOptions;
    }

    if (inputMode === QuizInputMode.Choice) {
      if (!options || options.length < 2 || options.length > 6) return null;
    }

    const acceptedAnswer =
      typeof obj.acceptedAnswer === "string" && obj.acceptedAnswer.trim()
        ? obj.acceptedAnswer.trim().slice(0, 500)
        : undefined;
    const rawExplanation =
      typeof obj.explanation === "string"
        ? sanitizeRichText(obj.explanation.slice(0, 4000))
        : "";
    const explanation = rawExplanation || undefined;
    const points =
      typeof obj.points === "number" && Number.isFinite(obj.points) && obj.points >= 0
        ? Math.trunc(obj.points)
        : undefined;
    const penaltyPoints =
      typeof obj.penaltyPoints === "number" && Number.isFinite(obj.penaltyPoints) && obj.penaltyPoints >= 0
        ? Math.trunc(obj.penaltyPoints)
        : undefined;
    const timerSeconds =
      typeof obj.timerSeconds === "number" && Number.isFinite(obj.timerSeconds) && obj.timerSeconds >= 0
        ? Math.min(300, Math.trunc(obj.timerSeconds))
        : undefined;

    const slide: QuizQuestionSlide = {
      id,
      type: QuizSlideType.Question,
      prompt,
      ...(media ? { media } : {}),
      ...(background ? { background } : {}),
      ...(layout ? { layout } : {}),
      ...(font ? { font } : {}),
      ...(options ? { options } : {}),
      ...(acceptedAnswer ? { acceptedAnswer } : {}),
      ...(explanation ? { explanation } : {}),
      ...(revealMedia ? { revealMedia } : {}),
      ...(points !== undefined ? { points } : {}),
      ...(penaltyPoints !== undefined ? { penaltyPoints } : {}),
      ...(timerSeconds !== undefined ? { timerSeconds } : {}),
      ...(typeof obj.allowSingleCorrectWin === "boolean"
        ? { allowSingleCorrectWin: obj.allowSingleCorrectWin }
        : {}),
    };
    return slide;
  }

  return null;
}

export function validateQuizProgram(
  raw: unknown,
  opts?: { allowBundleRelativePath?: boolean }
): QuizProgram | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === "string" && obj.id.trim() ? obj.id.trim().slice(0, 128) : "";
  const title = typeof obj.title === "string" ? obj.title.trim().slice(0, 200) : "";
  if (!id || !title) return null;

  const rawInputMode = typeof obj.inputMode === "string" ? obj.inputMode : "";
  if (!VALID_QUIZ_INPUT_MODES.has(rawInputMode)) return null;
  const inputMode = rawInputMode as QuizInputMode;
  const scoringMode =
    obj.scoringMode === QuizScoringMode.SharedScore
      ? QuizScoringMode.SharedScore
      : QuizScoringMode.Teams;

  if (!Array.isArray(obj.slides)) return null;
  const slides: QuizSlide[] = [];
  for (const rawSlide of obj.slides) {
    const parsedSlide = validateQuizSlide(rawSlide, inputMode, opts);
    if (!parsedSlide) return null;
    slides.push(parsedSlide);
  }

  const defaultPoints =
    typeof obj.defaultPoints === "number" && Number.isFinite(obj.defaultPoints) && obj.defaultPoints >= 0
      ? Math.trunc(obj.defaultPoints)
      : 100;
  const defaultPenalty =
    typeof obj.defaultPenalty === "number" && Number.isFinite(obj.defaultPenalty) && obj.defaultPenalty >= 0
      ? Math.trunc(obj.defaultPenalty)
      : 0;
  const defaultTimerSeconds =
    typeof obj.defaultTimerSeconds === "number" && Number.isFinite(obj.defaultTimerSeconds) && obj.defaultTimerSeconds >= 0
      ? Math.min(300, Math.trunc(obj.defaultTimerSeconds))
      : 0;
  const pointsEnabled =
    typeof obj.pointsEnabled === "boolean" ? obj.pointsEnabled : true;
  const timerEnabled =
    typeof obj.timerEnabled === "boolean"
      ? obj.timerEnabled
      : defaultTimerSeconds > 0;
  const createdAt =
    typeof obj.createdAt === "number" && Number.isFinite(obj.createdAt)
      ? obj.createdAt
      : Date.now();
  const updatedAt =
    typeof obj.updatedAt === "number" && Number.isFinite(obj.updatedAt)
      ? obj.updatedAt
      : createdAt;

  const sanitizedDescription =
    typeof obj.description === "string"
      ? sanitizeRichText(obj.description.slice(0, 2000))
      : "";

  let defaultBackground: QuizMediaAsset | undefined;
  if (obj.defaultBackground !== undefined && obj.defaultBackground !== null) {
    const parsedDefaultBg = validateQuizMediaAsset(obj.defaultBackground, opts);
    if (!parsedDefaultBg || parsedDefaultBg.kind !== QuizMediaKind.Image) return null;
    defaultBackground = parsedDefaultBg;
  }

  let defaultLayout: QuizSlideLayout | undefined;
  if (obj.defaultLayout !== undefined && obj.defaultLayout !== null) {
    if (typeof obj.defaultLayout !== "string" || !VALID_QUIZ_SLIDE_LAYOUTS.has(obj.defaultLayout)) {
      return null;
    }
    defaultLayout = obj.defaultLayout as QuizSlideLayout;
  }

  let defaultFont: QuizFontFamily | undefined;
  if (obj.defaultFont !== undefined && obj.defaultFont !== null) {
    if (typeof obj.defaultFont !== "string" || !VALID_QUIZ_FONT_FAMILIES.has(obj.defaultFont)) {
      return null;
    }
    defaultFont = obj.defaultFont as QuizFontFamily;
  }

  return {
    id,
    title,
    ...(sanitizedDescription ? { description: sanitizedDescription } : {}),
    ...(defaultBackground ? { defaultBackground } : {}),
    ...(defaultLayout ? { defaultLayout } : {}),
    ...(defaultFont ? { defaultFont } : {}),
    inputMode,
    scoringMode,
    pointsEnabled,
    timerEnabled,
    defaultPoints,
    defaultPenalty,
    defaultTimerSeconds,
    hideOptionsUntilInputOpen: Boolean(obj.hideOptionsUntilInputOpen),
    autoRevealOnCorrect: typeof obj.autoRevealOnCorrect === "boolean" ? obj.autoRevealOnCorrect : true,
    autoOpenInput: Boolean(obj.autoOpenInput),
    slides,
    createdAt,
    updatedAt,
    ...(typeof obj.isBuiltIn === "boolean" ? { isBuiltIn: obj.isBuiltIn } : {}),
  };
}

/**
 * Validates a `.qhquiz` archive `manifest.json` payload (`schemaVersion === "1.0"`).
 */
export function validateQuizManifest(raw: unknown): QuizBundleManifestPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (obj.schemaVersion !== "1.0") return null;
  const program = validateQuizProgram(obj.program, { allowBundleRelativePath: true });
  if (!program) return null;
  const exportedAt =
    typeof obj.exportedAt === "number" && Number.isFinite(obj.exportedAt)
      ? obj.exportedAt
      : Date.now();
  return {
    schemaVersion: "1.0",
    exportedAt,
    program,
  };
}

export function validateQuizProgramsList(raw: unknown): QuizProgram[] | null {
  if (!Array.isArray(raw)) return null;
  const programs: QuizProgram[] = [];
  for (const entry of raw) {
    const parsed = validateQuizProgram(entry);
    if (parsed) {
      programs.push(parsed);
    }
  }
  return programs.length > 0 ? programs : null;
}

