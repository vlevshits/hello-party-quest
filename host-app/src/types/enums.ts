export enum OperatingMode {
  Simple          = 0,
  FirstWin        = 1,
  PressAll        = 2,
  ColorMatch      = 3,
  Simon           = 4,
  HotPotato       = 5,
  FastestFinger   = 6,
  WhackMole       = 7,
  Elimination     = 8,
  GuessMovie      = 9,
  GuessPicture    = 10,
  Quiz            = 11
}

export enum QuizInputMode {
  BuzzerRun = "buzzer_run",
  Choice    = "choice"
}

export enum QuizScoringMode {
  Teams       = "teams",
  SharedScore = "shared_score"
}

export enum QuizSlideType {
  Info     = "info",
  Question = "question"
}

export enum QuizStatus {
  Idle         = "IDLE",
  InfoSlide    = "INFO_SLIDE",
  ShowQuestion = "SHOW_QUESTION",
  InputOpen    = "INPUT_OPEN",
  Buzzed       = "BUZZED",
  LockedIn     = "LOCKED_IN",
  TimeUp       = "TIME_UP",
  RevealAnswer = "REVEAL_ANSWER",
  Finished     = "FINISHED"
}

export enum QuizMediaKind {
  Image = "image",
  Audio = "audio",
  Video = "video"
}

export enum QuizMediaSource {
  Local = "local"
}

export enum QuizMediaTrack {
  Question = "question",
  Reveal   = "reveal"
}

export enum QuizSlideLayout {
  ClassicTop     = "classic_top",
  TopSingleRow   = "top_single_row",
  SplitLeft      = "split_left",
  SplitMediaLeft = "split_media_left",
  StackedList    = "stacked_list",
  MediaHero      = "media_hero",
}

export enum QuizFontFamily {
  // Sans
  System          = "system",
  Inter           = "inter",
  Rubik           = "rubik",
  OpenSans        = "open_sans",
  Raleway         = "raleway",
  Exo2            = "exo_2",
  // Display
  GameShow        = "game_show",
  Unbounded       = "unbounded",
  Oswald          = "oswald",
  RussoOne        = "russo_one",
  PressStart2P    = "press_start_2p",
  YesevaOne       = "yeseva_one",
  // Serif
  EditorialSerif  = "serif",
  PlayfairDisplay = "playfair_display",
  EBGaramond      = "eb_garamond",
  Cormorant       = "cormorant",
  Literata        = "literata",
  // Slab
  PubSlab         = "slab",
  Vollkorn        = "vollkorn",
  KellySlab       = "kelly_slab",
  // Rounded
  PartyRounded    = "rounded",
  Nunito          = "nunito",
  Neucha          = "neucha",
  // Handwritten
  Caveat          = "caveat",
  Pacifico        = "pacifico",
  Lobster         = "lobster",
  // Mono
  TechMono        = "mono",
  FiraCode        = "fira_code",
}

export enum QuizFontCategory {
  All         = "all",
  Sans        = "sans",
  Display     = "display",
  Serif       = "serif",
  Slab        = "slab",
  Rounded     = "rounded",
  Handwritten = "handwritten",
  Mono        = "mono",
}

export enum GuessPictureStatus {
  Idle           = "IDLE",
  Guessing       = "GUESSING",
  Buzzed         = "BUZZED",
  PictureSuccess = "PICTURE_SUCCESS",
  PictureFailed  = "PICTURE_FAILED"
}

export enum GuessPictureStage {
  Stage1 = 1,
  Stage2 = 2,
  Stage3 = 3
}

export enum PictureRevealMode {
  Zoom = "zoom",
  Blur = "blur",
  Random = "random"
}

export enum GuessMovieStatus {
  Idle        = "IDLE",
  Guessing    = "GUESSING",
  Buzzed      = "BUZZED",
  MovieSuccess = "MOVIE_SUCCESS",
  MovieFailed  = "MOVIE_FAILED"
}

export enum GuessMovieStage {
  Stage1 = 1,
  Stage2 = 2,
  Stage3 = 3
}

export enum RoundStatus {
  Idle        = "IDLE",
  Active      = "ACTIVE",
  Checking    = "CHECKING",
  Finished    = "FINISHED",
  AllPressed  = "ALL_PRESSED",
  Waiting     = "WAITING"
}

export enum BoxEventStatus {
  Idle         = "IDLE",
  Pressed      = "PRESSED",
  PressedDown  = "PRESSED_DOWN",
  Locked       = "LOCKED",
  Success      = "SUCCESS",
  Failed       = "FAILED",
  Unregistered = "UNREGISTERED",
  Disqualified = "DISQUALIFIED"
}

export enum ButtonHardwareAction {
  Pressed     = "PRESSED",
  PressedDown = "PRESSED_DOWN"
}

export enum RoundResult {
  Success = "SUCCESS",
  Failed  = "FAILED"
}

export enum SimonPhase {
  Idle     = "idle",
  Playback = "playback",
  Player   = "player"
}

export enum FastestFingerPhase {
  Idle     = "idle",
  Waiting  = "waiting",
  Active   = "active",
  Finished = "finished"
}

export enum ButtonAssignmentMode {
  DirectEmulation    = "DIRECT_EMULATION",
  DedicatedPerTeam   = "DEDICATED_PER_TEAM",
  SharedTeamRotation = "SHARED_TEAM_ROTATION",
  SoloIndividual     = "SOLO_INDIVIDUAL"
}

export enum GameFormat {
  Solo = "solo",
  Team = "team"
}

export enum AssignmentStrategy {
  KeepExisting   = "KEEP_EXISTING",
  AutoSequential = "AUTO_SEQUENTIAL",
  Clear          = "CLEAR"
}

export enum ScoringMode {
  Raw            = "RAW",
  GrandPrixTiers = "GRAND_PRIX_TIERS"
}

export enum SoundEffectType {
  Correct    = "CORRECT",
  Incorrect  = "INCORRECT",
  Buzzer     = "BUZZER",
  FalseStart = "FALSE_START",
  RoundStart = "ROUND_START",
  RoundWin   = "ROUND_WIN",
  TimerTick  = "TIMER_TICK",
  Explosion  = "EXPLOSION"
}

export enum SoundPackId {
  TvQuiz         = "TV_QUIZ",
  ClassicArcade  = "CLASSIC_ARCADE",
  MinimalDigital = "MINIMAL_DIGITAL",
  CartoonFun     = "CARTOON_FUN",
  Custom         = "CUSTOM"
}

export enum ButtonAnimationMode {
  Breathing = "BREATHING",
  Still     = "STILL",
  Circle    = "CIRCLE",
  Rainbow   = "RAINBOW",
  Sparkle   = "SPARKLE",
  Pulse     = "PULSE"
}

export enum ProjectorZoomPreset {
  Fit    = 1.0,
  Normal = 1.5,
  Fill   = 2.0
}

export enum ProjectorColumns {
  Auto  = "auto",
  One   = "1",
  Two   = "2",
  Three = "3",
  Four  = "4",
  Six   = "6"
}

export enum ExternalDisplayEvent {
  Changed = "external_display_changed"
}

export enum LanguageCode {
  En = "en",
  Ru = "ru"
}

export enum ThemeMode {
  Dark  = "dark",
  Light = "light"
}

export enum ConnectionMode {
  Serial = "serial",
  Ble    = "ble"
}

export enum MovieCategory {
  All     = "all",
  Movie   = "movie",
  Series  = "series",
  Cartoon = "cartoon"
}

export enum SettingsTabId {
  Projector = "projector",
  Lighting  = "lighting",
  Audio     = "audio"
}

export enum StorageKey {
  Lang                 = "quest_hub_lang",
  Theme                = "quest_hub_theme",
  TestMode             = "quest_hub_test_mode",
  ConnectionMode       = "quest_hub_connection_mode",
  SelectedPalette      = "quest_hub_selected_palette",
  SelectedAnimation    = "quest_hub_selected_animation",
  BoxCustomNames       = "quest_hub_box_custom_names",
  ProjectorZoom        = "quest_hub_projector_zoom",
  ProjectorTitle       = "quest_hub_projector_title",
  ProjectorBg          = "quest_hub_projector_bg",
  ProjectorShowHeader  = "quest_hub_projector_show_header",
  ProjectorShowFooter  = "quest_hub_projector_show_footer",
  ProjectorColumns     = "quest_hub_projector_columns",
  AutoAdvanceTurns     = "quest_hub_auto_advance_turns",
  RosterTemplates      = "quest_hub_roster_templates_v2",
  ActiveTemplateId     = "quest_hub_active_template_id_v2",
  SessionTeams         = "quest_hub_session_teams_v2",
  BoxAssignments       = "quest_hub_box_assignments_v2",
  GameFormat           = "quest_hub_game_format_v2",
  ScoringMode          = "quest_hub_scoring_mode_v2",
  GuessMovies          = "quest_hub_guess_movies_v2",
  MovieLists           = "quest_hub_movie_lists_v1",
  GuessPictureSets     = "quest_hub_guess_picture_sets_v1",
  SoundPreset          = "quest_hub_sound_preset",
  SoundMasterVolume    = "quest_hub_sound_master_volume",
  SoundIsMuted         = "quest_hub_sound_is_muted",
  CustomSoundFiles     = "quest_hub_custom_sound_files",
  PictureDbName        = "quest_hub_picture_db",
  SoundDbName          = "quest_hub_sound_db",
  QuizDbName           = "quest_hub_quiz_db",
  QuizProgramsFallback = "quest_hub_quiz_programs_v1",
  QuizActiveProgramId  = "quest_hub_quiz_active_program_v1",
  QuizActiveInputMode  = "quest_hub_quiz_active_input_mode_v1",
  QuizOperatorPreviewMuted = "quest_hub_quiz_operator_muted_v1"
}

export enum ModalId {
  Teams       = "teams",
  Settings    = "settings",
  Leaderboard = "leaderboard"
}

export enum ManagerTabId {
  Movies = "movies",
  Lists  = "lists"
}

export enum TeamManagerTabId {
  Session   = "session",
  Templates = "templates"
}

export enum DeviceFlashType {
  Pressed = "pressed",
  Danger  = "danger"
}

export enum ConfirmVariant {
  Danger  = "danger",
  Warning = "warning",
  Primary = "primary"
}

export enum SyncMessageType {
  StateSync   = "STATE_SYNC",
  RequestSync = "REQUEST_SYNC"
}

export enum TauriEventName {
  ButtonEvent        = "button-event",
  SerialRx           = "serial-rx",
  SerialDisconnected = "serial-disconnected"
}

export enum AppView {
  Operator  = "operator",
  Projector = "projector"
}

