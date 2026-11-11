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
  GuessPicture    = 10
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

export enum ExternalDisplayEvent {
  Changed = "external_display_changed"
}

export enum LanguageCode {
  En = "en",
  Ru = "ru"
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

