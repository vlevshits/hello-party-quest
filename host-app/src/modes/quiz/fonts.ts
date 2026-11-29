import { QuizFontCategory, QuizFontFamily } from "@/types/enums";

export type QuizFontPresetCategory = Exclude<QuizFontCategory, QuizFontCategory.All>;

export interface QuizFontMeta {
  id: QuizFontFamily;
  category: QuizFontPresetCategory;
  familyCss: string;
  searchKeywords: string;
}

export const QUIZ_FONT_CATEGORY_ORDER: readonly QuizFontCategory[] = [
  QuizFontCategory.All,
  QuizFontCategory.Sans,
  QuizFontCategory.Display,
  QuizFontCategory.Serif,
  QuizFontCategory.Slab,
  QuizFontCategory.Rounded,
  QuizFontCategory.Handwritten,
  QuizFontCategory.Mono,
];

export const QUIZ_FONT_META: Record<QuizFontFamily, QuizFontMeta> = {
  // Sans
  [QuizFontFamily.System]: {
    id: QuizFontFamily.System,
    category: QuizFontCategory.Sans,
    familyCss:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    searchKeywords: "system sans default ui системный стандартный",
  },
  [QuizFontFamily.Inter]: {
    id: QuizFontFamily.Inter,
    category: QuizFontCategory.Sans,
    familyCss: '"Inter Variable", -apple-system, BlinkMacSystemFont, sans-serif',
    searchKeywords: "inter ui clean neutral sans интер",
  },
  [QuizFontFamily.Rubik]: {
    id: QuizFontFamily.Rubik,
    category: QuizFontCategory.Sans,
    familyCss: '"Rubik Variable", -apple-system, sans-serif',
    searchKeywords: "rubik geometric modern sans рубик",
  },
  [QuizFontFamily.OpenSans]: {
    id: QuizFontFamily.OpenSans,
    category: QuizFontCategory.Sans,
    familyCss: '"Open Sans Variable", -apple-system, sans-serif',
    searchKeywords: "open sans humanist readable опен санс",
  },
  [QuizFontFamily.Raleway]: {
    id: QuizFontFamily.Raleway,
    category: QuizFontCategory.Sans,
    familyCss: '"Raleway Variable", -apple-system, sans-serif',
    searchKeywords: "raleway elegant geometric sans рэйлуэй",
  },
  [QuizFontFamily.Exo2]: {
    id: QuizFontFamily.Exo2,
    category: QuizFontCategory.Sans,
    familyCss: '"Exo 2 Variable", -apple-system, sans-serif',
    searchKeywords: "exo 2 futuristic sci-fi tech sans экзо",
  },
  // Display
  [QuizFontFamily.GameShow]: {
    id: QuizFontFamily.GameShow,
    category: QuizFontCategory.Display,
    familyCss:
      '"Montserrat Variable", "Avenir Next", Montserrat, -apple-system, sans-serif',
    searchKeywords: "montserrat game show bold display телеигра монтсеррат",
  },
  [QuizFontFamily.Unbounded]: {
    id: QuizFontFamily.Unbounded,
    category: QuizFontCategory.Display,
    familyCss: '"Unbounded Variable", -apple-system, sans-serif',
    searchKeywords: "unbounded wide display modern анбаундед",
  },
  [QuizFontFamily.Oswald]: {
    id: QuizFontFamily.Oswald,
    category: QuizFontCategory.Display,
    familyCss: '"Oswald Variable", -apple-system, sans-serif',
    searchKeywords: "oswald condensed poster headline освальд",
  },
  [QuizFontFamily.RussoOne]: {
    id: QuizFontFamily.RussoOne,
    category: QuizFontCategory.Display,
    familyCss: '"Russo One", -apple-system, sans-serif',
    searchKeywords: "russo one bold sport gaming руссо",
  },
  [QuizFontFamily.PressStart2P]: {
    id: QuizFontFamily.PressStart2P,
    category: QuizFontCategory.Display,
    familyCss: '"Press Start 2P", ui-monospace, monospace',
    searchKeywords: "press start 2p pixel 8bit retro arcade пиксельный ретро",
  },
  [QuizFontFamily.YesevaOne]: {
    id: QuizFontFamily.YesevaOne,
    category: QuizFontCategory.Display,
    familyCss: '"Yeseva One", Georgia, serif',
    searchKeywords: "yeseva one decorative headline display есева",
  },
  // Serif
  [QuizFontFamily.EditorialSerif]: {
    id: QuizFontFamily.EditorialSerif,
    category: QuizFontCategory.Serif,
    familyCss: '"Lora Variable", Georgia, "Times New Roman", serif',
    searchKeywords: "lora classic editorial serif классический антиква лора",
  },
  [QuizFontFamily.PlayfairDisplay]: {
    id: QuizFontFamily.PlayfairDisplay,
    category: QuizFontCategory.Serif,
    familyCss: '"Playfair Display Variable", Georgia, serif',
    searchKeywords: "playfair display luxury editorial serif плейфэр",
  },
  [QuizFontFamily.EBGaramond]: {
    id: QuizFontFamily.EBGaramond,
    category: QuizFontCategory.Serif,
    familyCss: '"EB Garamond Variable", Georgia, serif',
    searchKeywords: "eb garamond classic book serif гарамонд книжный",
  },
  [QuizFontFamily.Cormorant]: {
    id: QuizFontFamily.Cormorant,
    category: QuizFontCategory.Serif,
    familyCss: '"Cormorant Garamond Variable", Georgia, serif',
    searchKeywords: "cormorant garamond high contrast serif корморан",
  },
  [QuizFontFamily.Literata]: {
    id: QuizFontFamily.Literata,
    category: QuizFontCategory.Serif,
    familyCss: '"Literata Variable", Georgia, serif',
    searchKeywords: "literata book reading serif литерата",
  },
  // Slab
  [QuizFontFamily.PubSlab]: {
    id: QuizFontFamily.PubSlab,
    category: QuizFontCategory.Slab,
    familyCss: '"Roboto Slab Variable", Rockwell, Clarendon, Georgia, serif',
    searchKeywords: "roboto slab pub quiz брусковый робото слаб",
  },
  [QuizFontFamily.Vollkorn]: {
    id: QuizFontFamily.Vollkorn,
    category: QuizFontCategory.Slab,
    familyCss: '"Vollkorn Variable", Georgia, serif',
    searchKeywords: "vollkorn sturdy book slab serif фольккорн",
  },
  [QuizFontFamily.KellySlab]: {
    id: QuizFontFamily.KellySlab,
    category: QuizFontCategory.Slab,
    familyCss: '"Kelly Slab", Rockwell, Georgia, serif',
    searchKeywords: "kelly slab geometric deco брусковый келли",
  },
  // Rounded
  [QuizFontFamily.PartyRounded]: {
    id: QuizFontFamily.PartyRounded,
    category: QuizFontCategory.Rounded,
    familyCss:
      '"Comfortaa Variable", ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", sans-serif',
    searchKeywords: "comfortaa party rounded soft округлый комфортаа",
  },
  [QuizFontFamily.Nunito]: {
    id: QuizFontFamily.Nunito,
    category: QuizFontCategory.Rounded,
    familyCss: '"Nunito Variable", ui-rounded, sans-serif',
    searchKeywords: "nunito friendly rounded soft нунито",
  },
  [QuizFontFamily.Neucha]: {
    id: QuizFontFamily.Neucha,
    category: QuizFontCategory.Rounded,
    familyCss: '"Neucha", ui-rounded, cursive, sans-serif',
    searchKeywords: "neucha casual marker comic rounded неуча",
  },
  // Handwritten
  [QuizFontFamily.Caveat]: {
    id: QuizFontFamily.Caveat,
    category: QuizFontCategory.Handwritten,
    familyCss: '"Caveat Variable", cursive, sans-serif',
    searchKeywords: "caveat handwritten script brush рукописный кавеат",
  },
  [QuizFontFamily.Pacifico]: {
    id: QuizFontFamily.Pacifico,
    category: QuizFontCategory.Handwritten,
    familyCss: '"Pacifico", cursive, sans-serif',
    searchKeywords: "pacifico retro brush script рукописный пацифико",
  },
  [QuizFontFamily.Lobster]: {
    id: QuizFontFamily.Lobster,
    category: QuizFontCategory.Handwritten,
    familyCss: '"Lobster", cursive, sans-serif',
    searchKeywords: "lobster bold vintage script рукописный лобстер",
  },
  // Mono
  [QuizFontFamily.TechMono]: {
    id: QuizFontFamily.TechMono,
    category: QuizFontCategory.Mono,
    familyCss:
      '"JetBrains Mono Variable", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    searchKeywords: "jetbrains mono tech code monospace моноширинный джетбрейнс",
  },
  [QuizFontFamily.FiraCode]: {
    id: QuizFontFamily.FiraCode,
    category: QuizFontCategory.Mono,
    familyCss:
      '"Fira Code Variable", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    searchKeywords: "fira code developer monospace code моноширинный фира",
  },
};

export const QUIZ_FONT_ORDER: readonly QuizFontFamily[] = [
  // Sans
  QuizFontFamily.System,
  QuizFontFamily.Inter,
  QuizFontFamily.Rubik,
  QuizFontFamily.OpenSans,
  QuizFontFamily.Raleway,
  QuizFontFamily.Exo2,
  // Display
  QuizFontFamily.GameShow,
  QuizFontFamily.Unbounded,
  QuizFontFamily.Oswald,
  QuizFontFamily.RussoOne,
  QuizFontFamily.PressStart2P,
  QuizFontFamily.YesevaOne,
  // Serif
  QuizFontFamily.EditorialSerif,
  QuizFontFamily.PlayfairDisplay,
  QuizFontFamily.EBGaramond,
  QuizFontFamily.Cormorant,
  QuizFontFamily.Literata,
  // Slab
  QuizFontFamily.PubSlab,
  QuizFontFamily.Vollkorn,
  QuizFontFamily.KellySlab,
  // Rounded
  QuizFontFamily.PartyRounded,
  QuizFontFamily.Nunito,
  QuizFontFamily.Neucha,
  // Handwritten
  QuizFontFamily.Caveat,
  QuizFontFamily.Pacifico,
  QuizFontFamily.Lobster,
  // Mono
  QuizFontFamily.TechMono,
  QuizFontFamily.FiraCode,
];

export const QUIZ_FONT_FAMILIES: Record<QuizFontFamily, string> = {
  [QuizFontFamily.System]: QUIZ_FONT_META[QuizFontFamily.System].familyCss,
  [QuizFontFamily.Inter]: QUIZ_FONT_META[QuizFontFamily.Inter].familyCss,
  [QuizFontFamily.Rubik]: QUIZ_FONT_META[QuizFontFamily.Rubik].familyCss,
  [QuizFontFamily.OpenSans]: QUIZ_FONT_META[QuizFontFamily.OpenSans].familyCss,
  [QuizFontFamily.Raleway]: QUIZ_FONT_META[QuizFontFamily.Raleway].familyCss,
  [QuizFontFamily.Exo2]: QUIZ_FONT_META[QuizFontFamily.Exo2].familyCss,
  [QuizFontFamily.GameShow]: QUIZ_FONT_META[QuizFontFamily.GameShow].familyCss,
  [QuizFontFamily.Unbounded]: QUIZ_FONT_META[QuizFontFamily.Unbounded].familyCss,
  [QuizFontFamily.Oswald]: QUIZ_FONT_META[QuizFontFamily.Oswald].familyCss,
  [QuizFontFamily.RussoOne]: QUIZ_FONT_META[QuizFontFamily.RussoOne].familyCss,
  [QuizFontFamily.PressStart2P]: QUIZ_FONT_META[QuizFontFamily.PressStart2P].familyCss,
  [QuizFontFamily.YesevaOne]: QUIZ_FONT_META[QuizFontFamily.YesevaOne].familyCss,
  [QuizFontFamily.EditorialSerif]: QUIZ_FONT_META[QuizFontFamily.EditorialSerif].familyCss,
  [QuizFontFamily.PlayfairDisplay]: QUIZ_FONT_META[QuizFontFamily.PlayfairDisplay].familyCss,
  [QuizFontFamily.EBGaramond]: QUIZ_FONT_META[QuizFontFamily.EBGaramond].familyCss,
  [QuizFontFamily.Cormorant]: QUIZ_FONT_META[QuizFontFamily.Cormorant].familyCss,
  [QuizFontFamily.Literata]: QUIZ_FONT_META[QuizFontFamily.Literata].familyCss,
  [QuizFontFamily.PubSlab]: QUIZ_FONT_META[QuizFontFamily.PubSlab].familyCss,
  [QuizFontFamily.Vollkorn]: QUIZ_FONT_META[QuizFontFamily.Vollkorn].familyCss,
  [QuizFontFamily.KellySlab]: QUIZ_FONT_META[QuizFontFamily.KellySlab].familyCss,
  [QuizFontFamily.PartyRounded]: QUIZ_FONT_META[QuizFontFamily.PartyRounded].familyCss,
  [QuizFontFamily.Nunito]: QUIZ_FONT_META[QuizFontFamily.Nunito].familyCss,
  [QuizFontFamily.Neucha]: QUIZ_FONT_META[QuizFontFamily.Neucha].familyCss,
  [QuizFontFamily.Caveat]: QUIZ_FONT_META[QuizFontFamily.Caveat].familyCss,
  [QuizFontFamily.Pacifico]: QUIZ_FONT_META[QuizFontFamily.Pacifico].familyCss,
  [QuizFontFamily.Lobster]: QUIZ_FONT_META[QuizFontFamily.Lobster].familyCss,
  [QuizFontFamily.TechMono]: QUIZ_FONT_META[QuizFontFamily.TechMono].familyCss,
  [QuizFontFamily.FiraCode]: QUIZ_FONT_META[QuizFontFamily.FiraCode].familyCss,
};

export function getQuizFontFamilyCss(font?: QuizFontFamily | null): string {
  return QUIZ_FONT_FAMILIES[font ?? QuizFontFamily.System];
}
