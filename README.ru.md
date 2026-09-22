# Hello Party Quest: Интерактивная игровая экосистема и брейн-ринг пульты

[![Сайт](https://img.shields.io/badge/Website-hello--party--quest.levshitsvv.pro-gold?style=flat&logo=safari)](https://hello-party-quest.levshitsvv.pro/)
[![Архитектура](https://img.shields.io/badge/Docs-Architecture-blue?style=flat)](https://hello-party-quest.levshitsvv.pro/architecture.html)
[![Language](https://img.shields.io/badge/Язык-Русский%20%7C%20English-green?style=flat)](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/README.md)
[![Политика конфиденциальности](https://img.shields.io/badge/Privacy-Policy-green?style=flat)](https://hello-party-quest.levshitsvv.pro/privacy.html)
[![Поддержка](https://img.shields.io/badge/Support-Help%20Center-cyan?style=flat)](https://hello-party-quest.levshitsvv.pro/support.html)

**Hello Party Quest (Quest Hub)** — это аппаратно-программная экосистема с ультранизкой задержкой (< 5 мс), превращающая **iPad** или **Mac** в интерактивную консоль ведущего и экран проектора для проведения викторин, телешоу и брейн-рингов.

Система использует автономный **ESP32 Хаб-приемник**, подключаемый по BLE / USB Serial, связывающийся по радиопротоколу **ESP-NOW** напрямую с беспроводными **ESP32-C3 пультами игроков**.

🌐 **Официальный сайт и портал**: [https://hello-party-quest.levshitsvv.pro/](https://hello-party-quest.levshitsvv.pro/)  
🇬🇧 **English Documentation**: [`README.md`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/README.md)

---

## 📚 Навигатор по технической документации

Полный пакет инженерной и игровой документации синхронизирован на русском и английском языках:

| Раздел | Документация на русском | English Documentation | Ключевые темы |
| :---: | :--- | :--- | :--- |
| **01** | [**Архитектура системы**](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/ru/01_architecture.md) | [**System Architecture**](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/en/01_architecture.md) | Трехуровневая топология, бэкенд на Rust, IPC Tauri, полифония Web Audio. |
| **02** | [**Игровые механики**](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/ru/02_gameplay_mechanics.md) | [**Gameplay Mechanics**](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/en/02_gameplay_mechanics.md) | 11 игровых режимов, конечный автомат (FSM), система очков Grand Prix. |
| **03** | [**Протокол связи**](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/ru/03_serial_protocol.md) | [**Serial & Radio Protocol**](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/en/03_serial_protocol.md) | Бинарные структуры ESP-NOW, Nordic UART Service (NUS), опкоды команд. |
| **04** | [**Сборка и прошивка**](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/ru/04_setup_and_build.md) | [**Setup & Compilation**](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/en/04_setup_and_build.md) | Прошивка в PlatformIO, сборка Tauri v2, установка на iPad через `devicectl`. |
| **05** | [**Конфигурация и профили**](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/ru/05_configuration.md) | [**Configuration & Tuning**](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/en/05_configuration.md) | Баланс игр, пресеты командных ростеров, звуковые паки, тайминги. |
| **06** | [**Диагностика неполадок**](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/ru/06_troubleshooting.md) | [**Troubleshooting**](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/en/06_troubleshooting.md) | Поиск BLE, права Accessibility в macOS, фиксация каналов ESP-NOW. |

---

## 🎮 11 поддерживаемых игровых режимов

| Режим | Название (RU) | Модель назначения | Описание |
| :---: | :--- | :--- | :--- |
| **0** | **Прямая эмуляция** | `DIRECT_EMULATION` | Макро-триггеры для OBS, PowerPoint или vMix без блокировок. |
| **1** | **Дуэль кнопок** | `DEDICATED_PER_TEAM` | Брейн-ринг / «Своя Игра»: первый нажавший блокирует соперников. |
| **2** | **Нажатие всеми** | `SHARED_TEAM_ROTATION` | Командная эстафета: каждый участник должен нажать кнопку один раз. |
| **3** | **Угадай цвет** | `SHARED_TEAM_ROTATION` | Когнитивная битва: сопоставление цвета на экране со светящимися пультами. |
| **4** | **Симон говорит** | `SHARED_TEAM_ROTATION` | Запоминание и повторение свето-музыкальных цепочек Симона. |
| **5** | **Горячая картошка** | `SOLO_INDIVIDUAL` | Игра на удачу: нажатие безопасных пультов и поиск скрытой «бомбы». |
| **6** | **Быстрый палец** | `DEDICATED_PER_TEAM` | Тест на скорость реакции со строгим контролем фальстартов. |
| **7** | **Поймай крота** | `SHARED_TEAM_ROTATION` | Аркадная игра: нажатие случайно загорающихся кнопок по комнате. |
| **8** | **На выбывание** | `DEDICATED_PER_TEAM` | Королевская битва: самый медленный участник выбывает каждый раунд. |
| **9** | **Угадай фильм** | `DEDICATED_PER_TEAM` | 3-стадийная викторина по эмодзи с подсказками и блокировками команд. |
| **10** | **Угадай картинку** | `DEDICATED_PER_TEAM` | Визуальная викторина с постепенным проявлением (Зум, Размытие, Тайлы). |

---

## ⚡ Быстрый старт (Quickstart)

### 1. Прошивка микроконтроллеров
```bash
# 1. Прошивка хаба-приемника (ESP32-WROOM-32)
cd firmware-receiver
pio run -t upload

# 2. Прошивка беспроводных пультов (ESP32-C3 SuperMini)
cd ../firmware-button-box
pio run -t upload
```

### 2. Запуск хост-приложения
```bash
cd host-app
npm install

# Запуск на macOS (десктоп)
npm run tauri dev

# Запуск в симуляторе iPad
npx tauri ios dev "iPad Pro 13-inch (M5)"
```

---

## 🔌 Назначение выводов и радиоканал

### 1. Хаб-приемник (ESP32-WROOM-32)
* **USB-UART / BLE NUS**: 115200 бод (CP2102/CH340) и GATT служба Nordic UART (`6e400001-...`).
* **Радиоканал ESP-NOW**: Режим Wi-Fi Station на **1-м канале**, кастомный MAC `DE:AD:BE:EF:32:01`.

### 2. Беспроводной пульт (ESP32-C3 SuperMini)
* **Аркадная кнопка**: **GPIO 3** (`INPUT_PULLUP`, активный `LOW`, пробуждение из сна).
* **Светодиоды WS2812B**: **GPIO 4** (32 адресных RGB светодиода, 6 аппаратных режимов анимации, монохроматические палитры и поиск/идентификация пульта).
* **Энергосбережение**: Автоматический глубокий сон через 10 мин бездействия (< 15 мкА).

---

## 📄 Ссылки и поддержка
* **Официальный сайт**: [https://hello-party-quest.levshitsvv.pro/](https://hello-party-quest.levshitsvv.pro/)
* **Политика конфиденциальности**: [https://hello-party-quest.levshitsvv.pro/privacy.html](https://hello-party-quest.levshitsvv.pro/privacy.html)
* **Центр поддержки**: [https://hello-party-quest.levshitsvv.pro/support.html](https://hello-party-quest.levshitsvv.pro/support.html)
