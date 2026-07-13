import { useState, useEffect } from "react";

export type Language = "en" | "ru";

const translations = {
  en: {
    // Sidebar
    logoSub: "MACRO ROUTER V1.0",
    usbReceiverPort: "USB Receiver Port",
    noPortsFound: "No ports found",
    disconnectDongle: "Disconnect Dongle",
    connectReceiver: "Connect Receiver",
    connecting: "Connecting...",
    receiverConnected: "Receiver Connected (115200)",
    inactive: "Inactive",
    lastPing: "Last Ping: ",
    waiting: "Waiting...",
    ecosystemPins: "Ecosystem Pins",
    onboardLed: "Onboard LED:",
    bootButtonLabel: "BOOT Button:",
    receiverMacLabel: "Receiver MAC:",
    liveSerialConsole: "Live Serial Console",
    verboseLogs: "Verbose logs",

    // DeviceGrid
    interactiveDevices: "Interactive Devices",
    subHeader: "Configure wireless button boxes connected to the active ESP32 hub",
    activeNodes: "Active Nodes: ",
    awaitingConnections: "Awaiting Device Connections",
    noBoxesRegistered: "No boxes are registered. Press any physical button box to pair and register it dynamically over the air.",

    // DeviceCard
    boxHardwareId: "Box Hardware ID: ",
    lockStatus: "Status:",
    locked: "Locked",
    enabled: "Enabled",
    lastBroadcast: "Last Broadcast:",
    idleColor: "Idle color",
    macroAction: "Macro Action",
    pressHotkey: "Press hotkey...",
    save: "Save",
    recordKey: "Record Key",
    unlockBox: "Unlock Box",
    lockMacro: "Lock Macro",
    defaultBoxName: "Default Button",
    buttonBoxPrefix: "Button #",
    operatingMode: "Operating Mode",
    modeSimple: "Direct Emulation",
    modeSimpleDesc: "Macros trigger instantly. No automatic lockout.",
    modeFirstWin: "Buzzer Duel",
    modeFirstWinDesc: "First press locks out all other buttons.",
    modePressAll: "All-Press Challenge",
    modePressAllDesc: "Each button must press once to lock. Reset when all finish.",
    modeColorMatch: "Color Match Game",
    modeColorMatchDesc: "Match the chosen target color displayed on screen!",
    modeSimon: "Simon Says",
    modeSimonDesc: "Memorize and repeat the light sequence shown on the boxes!",
    modeHotPotato: "Hot Potato",
    modeHotPotatoDesc: "Avoid pressing the secretly \"hot\" box. Safe presses survive, hot press loses!",
    modeFastestFinger: "Fastest Finger",
    modeFastestFingerDesc: "Wait for GO, then press first! False starts mean permanent disqualification.",
    modeWhackMole: "Whack-a-Mole",
    modeWhackMoleDesc: "Hit the lit box as fast as possible! Score within the limits to win.",
    modeElimination: "Elimination",
    modeEliminationDesc: "All press each round — the slowest is eliminated. Last player standing wins!",
    roundControl: "Round Control Center",
    startRound: "Start Round",
    success: "Success",
    skip: "Skip",
    restartRound: "Restart",
    resetRound: "Reset Round",
    resetGame: "Reset Game",
    statusRound: "Round Status",
    statusActive: "Active",
    statusChecking: "Checking",
    statusFinished: "Finished",
    statusAllPressed: "All Pressed",
    statusIdle: "Idle",
    statusWaiting: "Get Ready!",
    winnerLabel: "Winner",
    unregisterConfirm: "Are you sure you want to unregister this device? It will be removed from the receiver's database.",
    activeTime: "Active Time",
    statusSuccess: "SUCCESS",
    statusPressed: "PRESSED",
    statusFailed: "FAILED",
    deleteDevice: "Unregister Device",
    targetColorLabel: "Target Color",
    targetBoxLabel: "Target Box",
    correctButtonPressed: "Correct button pressed! Winner!",
    wrongButtonPressed: "Wrong button pressed! Failure.",
    // Simon Says UI
    simonStepsLabel: "Starting Steps",
    simonGrowLabel: "Grow Each Round",
    simonPlaybackLabel: "Replaying Sequence...",
    simonPlayerLabel: "Your Turn! Replicate the Sequence",
    simonStepLabel: "Step",
    simonRoundLabel: "Round",
    simonNextStepBtn: "Next Step",
    simonExpectedSequence: "Expected Sequence",
    // Hot Potato UI
    hotPotatoInfo: "Avoid the hot box — don't press it!",
    hotPotatoLose: "You pressed the hot potato!",
    hotPotatoWin: "Safe players win!",
    secretHotPotato: "Secret Hot Potato",
    // Fastest Finger UI
    ffGetReady: "Get Ready...",
    ffGo: "GO!",
    ffDisqualifiedLabel: "Disqualified",
    ffReactionLabel: "Reaction Time",
    ffWinnerLabel: "First Finger!",
    // Whack-a-Mole UI
    moleScoreLimitLabel: "Score Limit",
    moleTimeLimitLabel: "Time Limit (s)",
    moleIntervalLabel: "Mole Duration (s)",
    moleScoreLabel: "Score",
    moleMissLabel: "Misses",
    moleTimeLabel: "Time Left",
    moleNoLimit: "No Limit",
    // Elimination UI
    elimRoundLabel: "Round",
    elimPressOrder: "Press Order",
    elimEliminatedLabel: "Eliminated",
    elimEvaluateBtn: "Eliminate Slowest",
    elimNextRoundBtn: "Next Round",
    elimWinnerLabel: "Last Standing!",
    elimWaitingPress: "Waiting for all players to press...",
    // Projector View
    openProjector: "Open Projector Screen",
    projectorTitle: "Projector Screen",
    projectorWaiting: "Awaiting round start...",
    projectorDisconnect: "Hub disconnected",
    projectorDisqualified: "DISQUALIFIED",
    projectorSafe: "SAFE",
    projectorEliminated: "ELIMINATED",
    projectorSlowest: "SLOWEST!",
    projectorAwaitingAction: "Awaiting Gameplay Action",
    projectorWaitingLabel: "WAITING...",
    projectorCompleted: "COMPLETED",
    projectorFailed: "FAILED",
    projectorActive: "ACTIVE",
    projectorCompanionScreen: "Companion Screen",
    projectorStatus: "STATUS:",
    projectorWinner: "WINNER!"
  },
  ru: {
    // Sidebar
    logoSub: "МАРШРУТИЗАТОР МАКРОСОВ V1.0",
    usbReceiverPort: "USB-порт приемника",
    noPortsFound: "Порты не найдены",
    disconnectDongle: "Отключить приемник",
    connectReceiver: "Подключить приемник",
    connecting: "Подключение...",
    receiverConnected: "Приемник подключен (115200)",
    inactive: "Неактивен",
    lastPing: "Последний пинг: ",
    waiting: "Ожидание...",
    ecosystemPins: "Контакты экосистемы",
    onboardLed: "Встроенный светодиод:",
    bootButtonLabel: "Кнопка BOOT:",
    receiverMacLabel: "MAC-адрес приемника:",
    liveSerialConsole: "Консоль последовательного порта",
    verboseLogs: "Подробные логи",

    // DeviceGrid
    interactiveDevices: "Интерактивные устройства",
    subHeader: "Настройка беспроводных кнопочных пультов, подключенных к активному хабу ESP32",
    activeNodes: "Активные узлы: ",
    awaitingConnections: "Ожидание подключения устройств",
    noBoxesRegistered: "Нет зарегистрированных пультов. Нажмите кнопку на любом физическом беспроводном пульте, чтобы зарегистрировать его в реальном времени.",

    // DeviceCard
    boxHardwareId: "Аппаратный ID пульта: ",
    lockStatus: "Статус:",
    locked: "Заблокирован",
    enabled: "Активен",
    lastBroadcast: "Последняя передача:",
    idleColor: "Цвет ожидания",
    macroAction: "Макро-действие",
    pressHotkey: "Нажмите клавишу...",
    save: "Сохр.",
    recordKey: "Записать кнопку",
    unlockBox: "Разблокировать",
    lockMacro: "Заблокировать",
    defaultBoxName: "Кнопка по умолчанию 1",
    buttonBoxPrefix: "Кнопка #",
    operatingMode: "Режим работы",
    modeSimple: "Прямая эмуляция",
    modeSimpleDesc: "Макросы срабатывают сразу. Автоблокировки нет.",
    modeFirstWin: "Дуэль кнопок",
    modeFirstWinDesc: "Первое нажатие блокирует все остальные пульты.",
    modePressAll: "Нажатие всех",
    modePressAllDesc: "Каждый пульт нажимается один раз и блокируется.",
    modeColorMatch: "Угадай цвет",
    modeColorMatchDesc: "Нажми кнопку с цветом, который отображается на экране!",
    modeSimon: "Саймон говорит",
    modeSimonDesc: "Запомни и повтори последовательность световых сигналов!",
    modeHotPotato: "Горячая картошка",
    modeHotPotatoDesc: "Не нажимай \"горячую\" кнопку! Остальные нажми — и ты в безопасности!",
    modeFastestFinger: "Быстрый палец",
    modeFastestFingerDesc: "Жди сигнала ГО, затем нажми первым! Фальстарт — дисквалификация.",
    modeWhackMole: "Удар по кроту",
    modeWhackMoleDesc: "Бей по светящейся кнопке как можно быстрее! Набери очки в пределах лимита.",
    modeElimination: "Выбывание",
    modeEliminationDesc: "Все нажимают кнопку в каждом раунде — самый медленный выбывает. Побеждает последний!",
    roundControl: "Центр управления раундами",
    startRound: "Начать раунд",
    success: "Успех",
    skip: "Пропустить",
    restartRound: "Перезапуск",
    resetRound: "Сброс раунда",
    resetGame: "Сброс игры",
    statusRound: "Статус раунда",
    statusActive: "Активен",
    statusChecking: "Проверка",
    statusFinished: "Завершен",
    statusAllPressed: "Все нажали",
    statusIdle: "Ожидание",
    statusWaiting: "Приготовьтесь!",
    winnerLabel: "Победитель",
    unregisterConfirm: "Вы уверены, что хотите отменить регистрацию устройства? Оно будет удалено из базы данных приемника.",
    activeTime: "Активное время",
    statusSuccess: "УСПЕХ",
    statusPressed: "НАЖАТО",
    statusFailed: "НЕУДАЧА",
    deleteDevice: "Отменить регистрацию",
    targetColorLabel: "Целевой цвет",
    targetBoxLabel: "Целевая кнопка",
    correctButtonPressed: "Правильная кнопка нажата! Победитель!",
    wrongButtonPressed: "Неправильная кнопка! Неудача.",
    // Simon Says UI
    simonStepsLabel: "Начальных шагов",
    simonGrowLabel: "Рост каждый раунд",
    simonPlaybackLabel: "Воспроизведение...",
    simonPlayerLabel: "Ваша очередь! Повторите последовательность",
    simonStepLabel: "Шаг",
    simonRoundLabel: "Раунд",
    simonNextStepBtn: "Следующий шаг",
    simonExpectedSequence: "Ожидаемая последовательность",
    // Hot Potato UI
    hotPotatoInfo: "Не нажимай горячую кнопку!",
    hotPotatoLose: "Вы нажали горячую картошку!",
    hotPotatoWin: "Безопасные игроки победили!",
    secretHotPotato: "Секретная горячая картошка",
    // Fastest Finger UI
    ffGetReady: "Приготовьтесь...",
    ffGo: "ГО!",
    ffDisqualifiedLabel: "Дисквалифицировано",
    ffReactionLabel: "Время реакции",
    ffWinnerLabel: "Быстрый палец!",
    // Whack-a-Mole UI
    moleScoreLimitLabel: "Лимит очков",
    moleTimeLimitLabel: "Лимит времени (с)",
    moleIntervalLabel: "Длительность крота (с)",
    moleScoreLabel: "Счёт",
    moleMissLabel: "Промахи",
    moleTimeLabel: "Осталось",
    moleNoLimit: "Без лимита",
    // Elimination UI
    elimRoundLabel: "Раунд",
    elimPressOrder: "Порядок нажатий",
    elimEliminatedLabel: "Выбыл",
    elimEvaluateBtn: "Устранить медленнейшего",
    elimNextRoundBtn: "Следующий раунд",
    elimWinnerLabel: "Последний оставшийся!",
    elimWaitingPress: "Ожидаем нажатия всех игроков...",
    // Projector View
    openProjector: "Открыть экран проектора",
    projectorTitle: "Экран проектора",
    projectorWaiting: "Ожидание начала раунда...",
    projectorDisconnect: "Приемник отключен",
    projectorDisqualified: "ДИСКВАЛИФИЦИРОВАН",
    projectorSafe: "В БЕЗОПАСНОСТИ",
    projectorEliminated: "ВЫБЫЛ",
    projectorSlowest: "САМЫЙ МЕДЛЕННЫЙ!",
    projectorAwaitingAction: "Ожидание игровых действий",
    projectorWaitingLabel: "ОЖИДАНИЕ...",
    projectorCompleted: "ЗАВЕРШЕНО",
    projectorFailed: "ОШИБКА",
    projectorActive: "АКТИВЕН",
    projectorCompanionScreen: "Экран зрителя",
    projectorStatus: "СТАТУС:",
    projectorWinner: "ПОБЕДИТЕЛЬ!"
  }
};

export function useI18n() {
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem("quest_hub_lang");
    if (saved === "en" || saved === "ru") {
      return saved;
    }
    // Fallback to browser language if it is Russian
    return navigator.language.startsWith("ru") ? "ru" : "en";
  });

  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === "quest_hub_lang" && (e.newValue === "en" || e.newValue === "ru")) {
        setLanguageState(e.newValue);
      }
    };
    window.addEventListener("storage", handleStorageChange);
    return () => window.removeEventListener("storage", handleStorageChange);
  }, []);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem("quest_hub_lang", lang);
  };

  const t = (key: keyof typeof translations.en): string => {
    return translations[language][key] || translations["en"][key] || key;
  };

  return {
    language,
    setLanguage,
    t
  };
}
