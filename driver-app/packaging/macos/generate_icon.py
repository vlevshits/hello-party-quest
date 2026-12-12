#!/usr/bin/env python3
"""Generate macOS hardware AppIcon (1024x1024 PNG + iconset) and DMG Retina background."""

from __future__ import annotations

import math
from pathlib import Path
from typing import Tuple

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

PACKAGING_DIR = Path(__file__).resolve().parent


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def lerp_rgb(c1: Tuple[int, int, int], c2: Tuple[int, int, int], t: float) -> Tuple[int, int, int]:
    t = max(0.0, min(1.0, t))
    return (
        int(round(lerp(c1[0], c2[0], t))),
        int(round(lerp(c1[1], c2[1], t))),
        int(round(lerp(c1[2], c2[2], t))),
    )


def make_squircle_mask(canvas_size: int, box_size: int, exponent: float = 5.0) -> Image.Image:
    """Create a superellipse mask matching macOS Big Sur+ icon silhouette."""
    half = box_size / 2.0
    cx = canvas_size / 2.0
    cy = canvas_size / 2.0
    mask = Image.new("L", (canvas_size, canvas_size), 0)
    px = mask.load()

    x0 = int(max(0, math.floor(cx - half - 2)))
    x1 = int(min(canvas_size, math.ceil(cx + half + 2)))
    y0 = int(max(0, math.floor(cy - half - 2)))
    y1 = int(min(canvas_size, math.ceil(cy + half + 2)))

    # Normalize against slight inset for clean anti-aliased falloff
    for y in range(y0, y1):
        ny = abs((y + 0.5) - cy) / half
        ny_p = ny ** exponent
        for x in range(x0, x1):
            nx = abs((x + 0.5) - cx) / half
            val = nx ** exponent + ny_p
            if val <= 0.985:
                px[x, y] = 255
            elif val < 1.015:
                cov = (1.015 - val) / 0.030
                px[x, y] = int(max(0, min(255, round(cov * 255.0))))
    return mask


def generate_app_icon() -> Image.Image:
    """Render 2048x2048 supersampled hardware icon and downsample to 1024x1024."""
    s = 2048
    cx = cy = s / 2.0
    body_size = 1648  # 824 * 2 (macOS HIG icon grid)
    top_y = (s - body_size) / 2.0

    canvas = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    squircle_mask = make_squircle_mask(s, body_size, exponent=5.0)

    # 1. Soft ambient downward drop shadow beneath squircle
    shadow_layer = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    shadow_alpha = squircle_mask.point(lambda p: int(p * 0.45))
    shadow_fill = Image.new("RGBA", (s, s), (0, 0, 0, 255))
    shadow_fill.putalpha(shadow_alpha)
    shadow_shifted = ImageChops.offset(shadow_fill, 0, 28)
    shadow_blurred = shadow_shifted.filter(ImageFilter.GaussianBlur(radius=42))
    canvas.alpha_composite(shadow_blurred)

    # 2. Dark anodized graphite chassis vertical gradient
    body = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    top_col = (44, 49, 59)      # #2C313B
    mid_col = (29, 33, 41)      # #1D2129
    bot_col = (18, 21, 26)      # #12151A
    body_draw = ImageDraw.Draw(body)
    for y in range(int(top_y) - 4, int(top_y + body_size) + 4):
        t = max(0.0, min(1.0, (y - top_y) / body_size))
        if t < 0.45:
            col = lerp_rgb(top_col, mid_col, t / 0.45)
        else:
            col = lerp_rgb(mid_col, bot_col, (t - 0.45) / 0.55)
        body_draw.line([(0, y), (s, y)], fill=(*col, 255))

    # Crisp subtle top metallic rim highlight inside squircle
    inner_mask = make_squircle_mask(s, body_size - 8, exponent=5.0)
    rim_alpha = ImageChops.subtract(squircle_mask, inner_mask)
    rim_layer = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    rim_draw = ImageDraw.Draw(rim_layer)
    for y in range(int(top_y) - 4, int(top_y + body_size) + 4):
        t = max(0.0, min(1.0, (y - top_y) / body_size))
        alpha_v = int(lerp(96, 18, t))
        rim_draw.line([(0, y), (s, y)], fill=(255, 255, 255, alpha_v))
    rim_layer_alpha = rim_layer.getchannel("A")
    rim_layer.putalpha(ImageChops.multiply(rim_layer_alpha, rim_alpha))

    body.putalpha(squircle_mask)
    body.alpha_composite(rim_layer)
    canvas.alpha_composite(body)

    # 3. Recessed matte-black circular hardware well
    well_r = 656
    well_layer = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    wd = ImageDraw.Draw(well_layer)
    # Machined outer bezel groove highlight/shadow
    wd.ellipse(
        [cx - well_r - 10, cy - well_r - 10, cx + well_r + 10, cy + well_r + 10],
        fill=(10, 12, 16, 255),
        outline=(255, 255, 255, 22),
        width=4,
    )
    # Well interior subtle radial depth
    for step in range(40):
        frac = step / 39.0
        r_curr = well_r * (1.0 - frac * 0.25)
        shade = int(lerp(13, 21, frac))
        wd.ellipse(
            [cx - r_curr, cy - r_curr, cx + r_curr, cy + r_curr],
            fill=(shade, shade + 2, shade + 6, 255),
        )
    canvas.alpha_composite(well_layer)

    # 4. 32 glowing LED ring dots (cool cyan -> electric blue accent, no purple)
    ring_r = 556
    dot_r = 25
    led_count = 32
    cyan = (56, 189, 248)   # #38BDF8
    blue = (37, 99, 235)    # #2563EB

    bloom_layer = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    bd = ImageDraw.Draw(bloom_layer)
    dots_layer = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    dd = ImageDraw.Draw(dots_layer)

    for i in range(led_count):
        angle = (i / led_count) * math.tau - math.pi / 2.0
        lx = cx + ring_r * math.cos(angle)
        ly = cy + ring_r * math.sin(angle)
        # Smooth harmonic transition around the circle (no harsh seam)
        wave = 0.5 * (1.0 + math.cos(angle + math.pi / 4.0))
        col = lerp_rgb(blue, cyan, wave)

        # Bloom halo underneath
        bd.ellipse(
            [lx - dot_r * 2.1, ly - dot_r * 2.1, lx + dot_r * 2.1, ly + dot_r * 2.1],
            fill=(*col, 130),
        )
        # Crisp recessed socket + glowing LED lens
        dd.ellipse(
            [lx - dot_r * 1.28, ly - dot_r * 1.28, lx + dot_r * 1.28, ly + dot_r * 1.28],
            fill=(8, 10, 14, 235),
        )
        dd.ellipse(
            [lx - dot_r, ly - dot_r, lx + dot_r, ly + dot_r],
            fill=(*col, 255),
        )
        # Specular hotspot inside LED lens
        hot_col = lerp_rgb(col, (255, 255, 255), 0.55)
        dd.ellipse(
            [lx - dot_r * 0.45, ly - dot_r * 0.52, lx + dot_r * 0.35, ly + dot_r * 0.28],
            fill=(*hot_col, 230),
        )

    bloom_layer = bloom_layer.filter(ImageFilter.GaussianBlur(radius=30))
    canvas.alpha_composite(bloom_layer)
    canvas.alpha_composite(dots_layer)

    # 5. Tactile matte charcoal center arcade dome + collar shadow
    dome_r = 416
    collar_r = 448

    dome_shadow = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    dsd = ImageDraw.Draw(dome_shadow)
    dsd.ellipse(
        [cx - collar_r, cy - collar_r + 14, cx + collar_r, cy + collar_r + 14],
        fill=(0, 0, 0, 210),
    )
    dome_shadow = dome_shadow.filter(ImageFilter.GaussianBlur(radius=22))
    canvas.alpha_composite(dome_shadow)

    dome_layer = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    dld = ImageDraw.Draw(dome_layer)
    # Collar groove
    dld.ellipse(
        [cx - collar_r, cy - collar_r, cx + collar_r, cy + collar_r],
        fill=(15, 17, 22, 255),
        outline=(255, 255, 255, 18),
        width=3,
    )
    # Matte arcade dome radial shading shifted toward top-left
    light_cx = cx - dome_r * 0.24
    light_cy = cy - dome_r * 0.28
    px_d = dome_layer.load()
    d_x0 = int(cx - dome_r - 4)
    d_x1 = int(cx + dome_r + 4)
    d_y0 = int(cy - dome_r - 4)
    d_y1 = int(cy + dome_r + 4)
    for y in range(d_y0, d_y1):
        dy_c = (y + 0.5) - cy
        dy_l = (y + 0.5) - light_cy
        for x in range(d_x0, d_x1):
            dx_c = (x + 0.5) - cx
            dist_c = math.hypot(dx_c, dy_c)
            if dist_c <= dome_r + 1.5:
                aa = 1.0 if dist_c <= dome_r - 1.0 else max(0.0, (dome_r + 1.5 - dist_c) / 2.5)
                dx_l = (x + 0.5) - light_cx
                dist_l = min(1.0, math.hypot(dx_l, dy_l) / (dome_r * 1.28))
                # Soft spherical shading
                t = dist_l ** 1.45
                col = lerp_rgb((66, 73, 88), (22, 25, 32), t)
                # Subtle rim catchlight on top arc
                if dist_c > dome_r - 10 and dy_c < 0:
                    rim_t = max(0.0, (-dy_c / dome_r)) * 0.22
                    col = lerp_rgb(col, (148, 163, 184), rim_t)
                px_d[x, y] = (*col, int(round(aa * 255.0)))

    # Crisp inner dome dish ring accent (matching driver UI button cap)
    inner_dish_r = 248
    dld.ellipse(
        [cx - inner_dish_r, cy - inner_dish_r, cx + inner_dish_r, cy + inner_dish_r],
        outline=(255, 255, 255, 24),
        width=5,
    )
    canvas.alpha_composite(dome_layer)

    return canvas.resize((1024, 1024), Image.Resampling.LANCZOS)


def save_iconset(icon_1024: Image.Image, iconset_dir: Path) -> None:
    iconset_dir.mkdir(parents=True, exist_ok=True)
    specs = [
        ("icon_16x16.png", 16),
        ("icon_16x16@2x.png", 32),
        ("icon_32x32.png", 32),
        ("icon_32x32@2x.png", 64),
        ("icon_128x128.png", 128),
        ("icon_128x128@2x.png", 256),
        ("icon_256x256.png", 256),
        ("icon_256x256@2x.png", 512),
        ("icon_512x512.png", 512),
        ("icon_512x512@2x.png", 1024),
    ]
    for filename, px_size in specs:
        resized = (
            icon_1024
            if px_size == 1024
            else icon_1024.resize((px_size, px_size), Image.Resampling.LANCZOS)
        )
        resized.save(iconset_dir / filename, format="PNG")


def load_font(size: int, bold: bool = False) -> ImageFont.ImageFont | ImageFont.FreeTypeFont:
    candidates = [
        ("/System/Library/Fonts/HelveticaNeue.ttc", 1 if bold else 0),
        ("/System/Library/Fonts/Supplemental/Arial Bold.ttf" if bold else "/System/Library/Fonts/Supplemental/Arial.ttf", 0),
    ]
    for path, idx in candidates:
        p = Path(path)
        if p.exists():
            try:
                return ImageFont.truetype(str(p), size=size, index=idx)
            except Exception:
                pass
    return ImageFont.load_default()


def generate_dmg_background() -> Image.Image:
    """Render 1320x800 @2x Retina DMG window background (660x400 logical pt)."""
    w, h = 1320, 800
    bg = Image.new("RGBA", (w, h), (244, 247, 251, 255))
    draw = ImageDraw.Draw(bg)

    # Light anodized frost gradient so black Finder icon labels & dark graphite icon pop cleanly
    for y in range(h):
        t = y / (h - 1)
        col = lerp_rgb((247, 249, 252), (232, 237, 245), t)
        draw.line([(0, y), (w, y)], fill=(*col, 255))

    # Top centered title and subtitle (above icon cards)
    title_font = load_font(48, bold=True)
    sub_font = load_font(26, bold=False)

    title = "Quest Hub Driver"
    subtitle = "Drag to Applications to install"

    tb = draw.textbbox((0, 0), title, font=title_font)
    draw.text(((w - (tb[2] - tb[0])) / 2.0, 64), title, font=title_font, fill=(15, 23, 42, 255))

    sb = draw.textbbox((0, 0), subtitle, font=sub_font)
    draw.text(((w - (sb[2] - sb[0])) / 2.0, 132), subtitle, font=sub_font, fill=(71, 85, 105, 255))

    # Elevated white drop-zone cards aligned to Finder points {180, 214} & {480, 214}
    # Card bounds: x = spot_x +/- 192 px (192 pt wide), y = 272..640 px (184 pt tall)
    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    for spot_x in (360, 960):
        od.rounded_rectangle(
            [spot_x - 192, 272, spot_x + 192, 640],
            radius=40,
            fill=(255, 255, 255, 200),
            outline=(203, 213, 225, 235),
            width=2,
        )

    # Clean centered directional arrow between icon spots at icon center y = 428 px (214 pt)
    mid_x = w / 2.0
    mid_y = 428.0
    arrow_col = (37, 99, 235, 235)
    od.line([(mid_x - 52, mid_y), (mid_x + 36, mid_y)], fill=arrow_col, width=7)
    od.polygon(
        [
            (mid_x + 52, mid_y),
            (mid_x + 20, mid_y - 22),
            (mid_x + 20, mid_y + 22),
        ],
        fill=arrow_col,
    )
    bg.alpha_composite(overlay)

    return bg.convert("RGB")


def save_windows_ico(icon_1024: Image.Image, out_path: Path) -> None:
    """Save multi-resolution Windows .ico (16..256 px) cropped to the hardware squircle."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    cropped = icon_1024.crop((56, 56, 968, 968)).resize((256, 256), Image.Resampling.LANCZOS)
    sizes = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
    cropped.save(out_path, format="ICO", sizes=sizes)


def main() -> None:
    icon = generate_app_icon()
    icon.save(PACKAGING_DIR / "AppIcon.png", format="PNG")
    save_iconset(icon, PACKAGING_DIR / "AppIcon.iconset")
    save_windows_ico(icon, PACKAGING_DIR.parent / "windows" / "AppIcon.ico")

    bg_2x = generate_dmg_background()
    bg_2x.save(PACKAGING_DIR / "dmg-background@2x.png", format="PNG", dpi=(144, 144))
    bg_1x = bg_2x.resize((660, 400), Image.Resampling.LANCZOS)
    bg_1x.save(PACKAGING_DIR / "dmg-background.png", format="PNG", dpi=(72, 72))
    print(f"Generated AppIcon.png, AppIcon.iconset, Windows AppIcon.ico, and HiDPI dmg-background PNGs in {PACKAGING_DIR}")


if __name__ == "__main__":
    main()
