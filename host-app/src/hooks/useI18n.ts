import { useState } from "react";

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
    roundControl: "Round Control Center",
    startRound: "Start Round",
    success: "Success",
    skip: "Skip",
    restartRound: "Restart",
    resetRound: "Reset Round",
    statusRound: "Round Status",
    statusActive: "Active",
    statusChecking: "Checking",
    statusFinished: "Finished",
    statusAllPressed: "All Pressed",
    statusIdle: "Idle",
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
    wrongButtonPressed: "Wrong button pressed! Failure."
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
    modeColorMatch: "Цветное совпадение",
    modeColorMatchDesc: "Нажмите кнопку цвета, выбранного на экране!",
    roundControl: "Центр управления раундом",
    startRound: "Начать раунд",
    success: "Верно",
    skip: "Пропустить",
    restartRound: "Сбросить",
    resetRound: "Сбросить раунд",
    statusRound: "Статус раунда",
    statusActive: "Активен",
    statusChecking: "Проверка",
    statusFinished: "Завершен",
    statusAllPressed: "Все нажаты",
    statusIdle: "Неактивен",
    winnerLabel: "Победитель",
    unregisterConfirm: "Вы уверены, что хотите удалить это устройство? Оно будет удалено из базы данных приемника.",
    activeTime: "Время активности",
    statusSuccess: "ВЕРНО",
    statusPressed: "НАЖАТА",
    statusFailed: "ОШИБКА",
    deleteDevice: "Удалить устройство",
    targetColorLabel: "Целевой цвет",
    targetBoxLabel: "Целевой пульт",
    correctButtonPressed: "Верная кнопка! Победа!",
    wrongButtonPressed: "Неверная кнопка! Ошибка."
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
