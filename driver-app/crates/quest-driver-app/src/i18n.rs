use quest_driver_protocol::{AnimationMode, TransportState};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum Language {
    #[default]
    En,
    Ru,
}

impl Language {
    pub fn from_config_str(raw: &str) -> Self {
        if raw.trim().eq_ignore_ascii_case("ru") {
            Self::Ru
        } else {
            Self::En
        }
    }

    pub fn as_config_str(self) -> &'static str {
        match self {
            Self::En => "en",
            Self::Ru => "ru",
        }
    }

    pub fn short_label(self) -> &'static str {
        match self {
            Self::En => "EN",
            Self::Ru => "RU",
        }
    }

    pub fn native_label(self) -> &'static str {
        match self {
            Self::En => "English",
            Self::Ru => "Русский",
        }
    }

    pub fn toggle(self) -> Self {
        match self {
            Self::En => Self::Ru,
            Self::Ru => Self::En,
        }
    }
}

/// Returns the right Russian noun form for count `n`.
pub fn ru_plural<'a>(n: usize, one: &'a str, few: &'a str, many: &'a str) -> &'a str {
    let rem100 = n % 100;
    let rem10 = n % 10;
    if (11..=14).contains(&rem100) {
        many
    } else if rem10 == 1 {
        one
    } else if (2..=4).contains(&rem10) {
        few
    } else {
        many
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct L10n(pub Language);

impl L10n {
    pub fn lang(self) -> Language {
        self.0
    }

    #[inline]
    pub fn tr(self, en: &'static str, ru: &'static str) -> &'static str {
        match self.0 {
            Language::En => en,
            Language::Ru => ru,
        }
    }

    pub fn plural_devices(self, n: usize) -> &'static str {
        match self.0 {
            Language::En => {
                if n == 1 {
                    "device"
                } else {
                    "devices"
                }
            }
            Language::Ru => ru_plural(n, "устройство", "устройства", "устройств"),
        }
    }

    pub fn plural_virtual_devices(self, n: usize) -> String {
        match self.0 {
            Language::En => {
                let word = if n == 1 { "device" } else { "devices" };
                format!("{n} virtual {word}")
            }
            Language::Ru => {
                let adj = if n % 10 == 1 && n % 100 != 11 {
                    "виртуальное"
                } else {
                    "виртуальных"
                };
                format!("{n} {adj} {}", ru_plural(n, "устройство", "устройства", "устройств"))
            }
        }
    }

    pub fn plural_online_devices(self, online: usize, total: usize) -> String {
        match self.0 {
            Language::En => {
                let word = if total == 1 { "device" } else { "devices" };
                format!("{online} of {total} {word} online")
            }
            Language::Ru => {
                format!("{online} из {total} в сети")
            }
        }
    }

    pub fn plural_boxes(self, n: usize) -> String {
        match self.0 {
            Language::En => format!("{n} {}", if n == 1 { "box" } else { "boxes" }),
            Language::Ru => format!("{n} {}", ru_plural(n, "кнопка", "кнопки", "кнопок")),
        }
    }

    pub fn plural_boxes_genitive(self, n: usize) -> String {
        match self.0 {
            Language::En => self.plural_boxes(n),
            Language::Ru => {
                let word = if n % 10 == 1 && n % 100 != 11 {
                    "кнопки"
                } else {
                    "кнопок"
                };
                format!("{n} {word}")
            }
        }
    }

    pub fn plural_phones(self, n: usize) -> String {
        match self.0 {
            Language::En => format!("{n} {}", if n == 1 { "phone" } else { "phones" }),
            Language::Ru => format!("{n} {}", ru_plural(n, "смартфон", "смартфона", "смартфонов")),
        }
    }

    pub fn plural_clients(self, n: usize) -> String {
        match self.0 {
            Language::En => format!("{n} {}", if n == 1 { "client" } else { "clients" }),
            Language::Ru => format!("{n} {}", ru_plural(n, "клиент", "клиента", "клиентов")),
        }
    }

    pub fn plural_updates(self, n: usize) -> String {
        match self.0 {
            Language::En => {
                if n == 1 {
                    "1 update".to_string()
                } else {
                    format!("{n} updates")
                }
            }
            Language::Ru => {
                format!("{n} {}", ru_plural(n, "обновление", "обновления", "обновлений"))
            }
        }
    }

    pub fn animation_name(self, mode: AnimationMode) -> &'static str {
        match mode {
            AnimationMode::Breathing => self.tr("Breathing", "Дыхание"),
            AnimationMode::Still => self.tr("Still", "Постоянное свечение"),
            AnimationMode::Circle => self.tr("Rotating Ring", "Круговой чейзер"),
            AnimationMode::Rainbow => self.tr("Rainbow", "Радужная волна"),
            AnimationMode::Sparkle => self.tr("Sparkle", "Звёздное мерцание"),
            AnimationMode::Pulse => self.tr("Heartbeat Pulse", "Пульс"),
            AnimationMode::Progress => self.tr("Progress Fill", "Индикатор прогресса"),
            AnimationMode::Quadrants => self.tr("Quadrants", "Квадранты"),
            AnimationMode::Strobe => self.tr("Strobe", "Стробоскоп"),
            AnimationMode::ChaseDual => self.tr("Dual Chase", "Двойной бегущий огонь"),
            AnimationMode::Confetti => self.tr("Confetti", "Конфетти"),
        }
    }

    pub fn palette_name(self, name: &'static str) -> &'static str {
        match name {
            "Classic" => self.tr("Classic", "Классика"),
            "Ocean" => self.tr("Ocean", "Океан"),
            "Sunset" => self.tr("Sunset", "Закат"),
            "Neon" => self.tr("Neon", "Неон"),
            "Pastel" => self.tr("Pastel", "Пастель"),
            _ => name,
        }
    }

    pub fn color_preset_name(self, name: &'static str) -> &'static str {
        match name {
            "Blue" => self.tr("Blue", "Синий"),
            "Cyan" => self.tr("Cyan", "Голубой"),
            "Green" => self.tr("Green", "Зелёный"),
            "Amber" => self.tr("Amber", "Янтарный"),
            "Orange" => self.tr("Orange", "Оранжевый"),
            "Red" => self.tr("Red", "Красный"),
            "Pink" => self.tr("Pink", "Розовый"),
            "Purple" => self.tr("Purple", "Фиолетовый"),
            "White" => self.tr("White", "Белый"),
            _ => name,
        }
    }

    pub fn transport_label(self, state: TransportState) -> &'static str {
        match state {
            TransportState::Connected => self.tr("Connected", "Подключено"),
            TransportState::Connecting => self.tr("Connecting", "Подключение"),
            TransportState::Reconnecting => self.tr("Reconnecting", "Переподключение"),
            TransportState::TestMode => self.tr("Test Mode", "Тестовый режим"),
            TransportState::Disconnected => self.tr("Disconnected", "Отключено"),
        }
    }

    pub fn box_status_label(self, online: bool, pressed: bool, locked: bool, unregistered: bool) -> &'static str {
        if !online {
            self.tr("Offline", "Не в сети")
        } else if pressed {
            self.tr("Pressed", "Нажата")
        } else if locked {
            self.tr("Locked", "Заблокирована")
        } else if unregistered {
            self.tr("Unregistered", "Не зарегистрирована")
        } else {
            self.tr("Ready", "Готова")
        }
    }

    pub fn mini_status_label(self, online: bool, pressed: bool, locked: bool, unregistered: bool) -> &'static str {
        if !online {
            self.tr("Offline", "Офлайн")
        } else if pressed {
            self.tr("Pressed", "Нажата")
        } else if locked {
            self.tr("Locked", "Заблок.")
        } else if unregistered {
            self.tr("Unreg.", "Не рег.")
        } else {
            self.tr("Unlocked", "Готова")
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn language_parsing_and_toggle() {
        assert_eq!(Language::from_config_str("en"), Language::En);
        assert_eq!(Language::from_config_str("ru"), Language::Ru);
        assert_eq!(Language::from_config_str(" RU "), Language::Ru);
        assert_eq!(Language::from_config_str("fr"), Language::En);
        assert_eq!(Language::En.toggle(), Language::Ru);
        assert_eq!(Language::Ru.toggle(), Language::En);
    }

    #[test]
    fn russian_pluralization_rules() {
        assert_eq!(ru_plural(1, "кнопка", "кнопки", "кнопок"), "кнопка");
        assert_eq!(ru_plural(2, "кнопка", "кнопки", "кнопок"), "кнопки");
        assert_eq!(ru_plural(4, "кнопка", "кнопки", "кнопок"), "кнопки");
        assert_eq!(ru_plural(5, "кнопка", "кнопки", "кнопок"), "кнопок");
        assert_eq!(ru_plural(11, "кнопка", "кнопки", "кнопок"), "кнопок");
        assert_eq!(ru_plural(14, "кнопка", "кнопки", "кнопок"), "кнопок");
        assert_eq!(ru_plural(21, "кнопка", "кнопки", "кнопок"), "кнопка");
        assert_eq!(ru_plural(22, "кнопка", "кнопки", "кнопок"), "кнопки");
    }

    #[test]
    fn russian_genitive_boxes_plural() {
        let en = L10n(Language::En);
        let ru = L10n(Language::Ru);
        assert_eq!(en.plural_boxes_genitive(1), "1 box");
        assert_eq!(en.plural_boxes_genitive(4), "4 boxes");
        assert_eq!(ru.plural_boxes_genitive(1), "1 кнопки");
        assert_eq!(ru.plural_boxes_genitive(2), "2 кнопок");
        assert_eq!(ru.plural_boxes_genitive(4), "4 кнопок");
        assert_eq!(ru.plural_boxes_genitive(5), "5 кнопок");
        assert_eq!(ru.plural_boxes_genitive(11), "11 кнопок");
        assert_eq!(ru.plural_boxes_genitive(21), "21 кнопки");
    }

    #[test]
    fn animation_names_are_localized() {
        let en = L10n(Language::En);
        let ru = L10n(Language::Ru);
        assert_eq!(en.animation_name(AnimationMode::Breathing), "Breathing");
        assert_eq!(ru.animation_name(AnimationMode::Breathing), "Дыхание");
        assert_eq!(en.animation_name(AnimationMode::Rainbow), "Rainbow");
        assert_eq!(ru.animation_name(AnimationMode::Rainbow), "Радужная волна");
    }
}
