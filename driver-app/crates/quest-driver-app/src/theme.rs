use gpui::{Hsla, Rgba, WindowAppearance, rgb};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ThemeMode {
    System,
    Dark,
    Light,
}

impl ThemeMode {
    pub fn from_config_str(raw: &str) -> Self {
        match raw.trim().to_ascii_lowercase().as_str() {
            "light" => Self::Light,
            "system" => Self::System,
            _ => Self::Dark,
        }
    }

    pub const fn as_config_str(self) -> &'static str {
        match self {
            Self::System => "system",
            Self::Dark => "dark",
            Self::Light => "light",
        }
    }

    pub const fn label(self) -> &'static str {
        match self {
            Self::System => "System",
            Self::Dark => "Dark",
            Self::Light => "Light",
        }
    }
}

/// OpenLogi-inspired neutral hardware utility palette with a single `#2563eb` system-blue accent.
#[derive(Debug, Clone, Copy)]
pub struct Palette {
    pub is_dark: bool,
    pub canvas: Rgba,
    pub header: Rgba,
    pub sidebar: Rgba,
    pub card: Rgba,
    pub card_hover: Rgba,
    pub surface_inset: Rgba,
    pub border: Rgba,
    pub border_subtle: Rgba,
    pub text_primary: Rgba,
    pub text_secondary: Rgba,
    pub text_muted: Rgba,
    pub accent: Rgba,
    pub accent_hover: Rgba,
    pub sidebar_active_bg: Rgba,
    pub sidebar_active_text: Rgba,
    pub dot_green: Rgba,
    pub dot_amber: Rgba,
    pub dot_blue: Rgba,
    pub dot_red: Rgba,
    pub dot_neutral: Rgba,
    pub chassis_bg: Rgba,
    pub chassis_ring_bg: Rgba,
    pub dome_bg: Rgba,
}

impl Palette {
    pub fn dark() -> Self {
        Self {
            is_dark: true,
            canvas: rgb(0x121418),
            header: rgb(0x1e222a),
            sidebar: rgb(0x191c22),
            card: rgb(0x22262f),
            card_hover: rgb(0x2a303c),
            surface_inset: rgb(0x161920),
            border: rgb(0x3a4150),
            border_subtle: rgb(0x2f3542),
            text_primary: rgb(0xf8fafc),
            text_secondary: rgb(0xb8c1d1),
            text_muted: rgb(0x94a0b5),
            accent: rgb(0x3b82f6),
            accent_hover: rgb(0x2563eb),
            sidebar_active_bg: rgb(0x243452),
            sidebar_active_text: rgb(0xeef4ff),
            dot_green: rgb(0x22c55e),
            dot_amber: rgb(0xf59e0b),
            dot_blue: rgb(0x3b82f6),
            dot_red: rgb(0xef4444),
            dot_neutral: rgb(0x94a0b5),
            chassis_bg: rgb(0x1c2028),
            chassis_ring_bg: rgb(0x13161d),
            dome_bg: rgb(0x2a303c),
        }
    }

    pub fn light() -> Self {
        Self {
            is_dark: false,
            canvas: rgb(0xf5f6f8),
            header: rgb(0xffffff),
            sidebar: rgb(0xf0f2f5),
            card: rgb(0xffffff),
            card_hover: rgb(0xf8f9fb),
            surface_inset: rgb(0xebedf2),
            border: rgb(0xc7cfdd),
            border_subtle: rgb(0xd6dce8),
            text_primary: rgb(0x111827),
            text_secondary: rgb(0x374151),
            text_muted: rgb(0x525e70),
            accent: rgb(0x2563eb),
            accent_hover: rgb(0x1d4ed8),
            sidebar_active_bg: rgb(0xe8f0fe),
            sidebar_active_text: rgb(0x1d4ed8),
            dot_green: rgb(0x16a34a),
            dot_amber: rgb(0xd97706),
            dot_blue: rgb(0x2563eb),
            dot_red: rgb(0xdc2626),
            dot_neutral: rgb(0x6b7280),
            chassis_bg: rgb(0x1b1d23),
            chassis_ring_bg: rgb(0x14161b),
            dome_bg: rgb(0x252832),
        }
    }

    pub fn resolve(mode: ThemeMode, appearance: WindowAppearance) -> Self {
        match mode {
            ThemeMode::Dark => Self::dark(),
            ThemeMode::Light => Self::light(),
            ThemeMode::System => match appearance {
                WindowAppearance::Light | WindowAppearance::VibrantLight => Self::light(),
                WindowAppearance::Dark | WindowAppearance::VibrantDark => Self::dark(),
            },
        }
    }

    pub fn accent_hsla(&self) -> Hsla {
        self.accent.into()
    }
}
