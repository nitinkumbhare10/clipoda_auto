#!/usr/bin/env python3
"""Generate all Auto Clipoda app icons from one master mark (needs Pillow)."""

import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
S = 1024
TEAL = (0, 223, 216, 255)
DARK = (7, 17, 31, 255)


def rounded_mask(size: int, radius: int) -> Image.Image:
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        (0, 0, size - 1, size - 1), radius=radius, fill=255
    )
    return mask


def star(draw: ImageDraw.ImageDraw, cx: int, cy: int, r: float, color) -> None:
    points = []
    for i in range(8):
        angle = -math.pi / 2 + i * math.pi / 4
        radius = r if i % 2 == 0 else r * 0.22
        points.append((cx + radius * math.cos(angle), cy + radius * math.sin(angle)))
    draw.polygon(points, fill=color)


def make_tile() -> Image.Image:
    """Rounded dark app tile with a vertical gradient and a soft teal glow."""
    gradient = Image.new("RGBA", (S, S))
    draw = ImageDraw.Draw(gradient)
    for y in range(S):
        t = y / (S - 1)
        draw.line(
            [(0, y), (S, y)],
            fill=(int(7 + 5 * t), int(17 + 29 * t), int(31 + 32 * t), 255),
        )

    mask = rounded_mask(S, 216)
    tile = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    tile.paste(gradient, (0, 0), mask)

    glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    glow_draw = ImageDraw.Draw(glow)
    for i in range(60, 0, -1):
        r = i * 9
        alpha = int((1 - i / 60) * 5)
        glow_draw.ellipse((260 - r, 230 - r, 260 + r, 230 + r), fill=(0, 223, 216, alpha))
    glow = glow.filter(ImageFilter.GaussianBlur(40))
    glow_layer = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    glow_layer.paste(glow, (0, 0), mask)
    tile = Image.alpha_composite(tile, glow_layer)

    ImageDraw.Draw(tile).rounded_rectangle(
        (6, 6, S - 7, S - 7), radius=212, outline=(0, 223, 216, 105), width=6
    )
    return tile


def make_mark() -> Image.Image:
    """Clapperboard + play symbol, transparent outside the mark itself."""
    mark = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    draw = ImageDraw.Draw(mark)

    # Film frame body
    draw.rounded_rectangle((244, 430, 780, 792), radius=56, fill=(235, 255, 252, 255))
    for y in (490, 566, 642, 718):
        draw.rounded_rectangle((274, y, 308, y + 34), radius=9, fill=(9, 28, 40, 150))
        draw.rounded_rectangle((716, y, 750, y + 34), radius=9, fill=(9, 28, 40, 150))

    # Play button
    draw.polygon([(452, 530), (452, 704), (642, 617)], fill=(0, 184, 185, 255))
    draw.polygon([(472, 552), (472, 602), (534, 577)], fill=(255, 255, 255, 105))

    # Clapper stick (striped, tilted)
    bar = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    bar_draw = ImageDraw.Draw(bar)
    bar_draw.rounded_rectangle((208, 292, 800, 372), radius=20, fill=(236, 255, 252, 255))
    for x in range(180, 820, 92):
        bar_draw.polygon(
            [(x, 292), (x + 46, 292), (x + 8, 372), (x - 38, 372)],
            fill=(6, 25, 36, 255),
        )
    bar = bar.rotate(9, center=(504, 332), resample=Image.Resampling.BICUBIC, expand=False)
    mark = Image.alpha_composite(mark, bar)

    # Second clapper stick
    bar2 = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    bar2_draw = ImageDraw.Draw(bar2)
    bar2_draw.rounded_rectangle((212, 392, 792, 452), radius=18, fill=TEAL)
    bar2 = bar2.rotate(9, center=(502, 422), resample=Image.Resampling.BICUBIC, expand=False)
    mark = Image.alpha_composite(mark, bar2)

    sparkles = ImageDraw.Draw(mark)
    star(sparkles, 838, 222, 34, TEAL)
    star(sparkles, 150, 588, 18, (112, 255, 244, 220))
    return mark


def scaled_center(image: Image.Image, scale: float) -> Image.Image:
    size = int(S * scale)
    small = image.resize((size, size), Image.Resampling.LANCZOS)
    out = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    out.paste(small, ((S - size) // 2, (S - size) // 2))
    return out


def save_png(image: Image.Image, path: Path, size: int) -> None:
    image.resize((size, size), Image.Resampling.LANCZOS).save(path)
    print(f"wrote {path.relative_to(ROOT)} ({size}x{size})")


def main() -> None:
    logo = Image.alpha_composite(make_tile(), make_mark())
    mark = make_mark()

    save_png(logo, ROOT / "assets/icon.png", 512)
    save_png(logo, ROOT / "desktop/assets/icon.png", 512)
    save_png(logo, ROOT / "assets/favicon.png", 192)
    save_png(scaled_center(logo, 0.62), ROOT / "assets/splash-icon.png", 1024)
    save_png(scaled_center(mark, 0.62), ROOT / "assets/adaptive-icon.png", 1024)

    header_dir = ROOT / "desktop/src/assets"
    header_dir.mkdir(parents=True, exist_ok=True)
    save_png(logo, header_dir / "auto-clipoda-logo.png", 128)

    ico_sizes = [(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
    for path in (ROOT / "assets/icon.ico", ROOT / "desktop/assets/icon.ico"):
        logo.save(path, format="ICO", sizes=ico_sizes)
        print(f"wrote {path.relative_to(ROOT)} (multi-size ICO)")


if __name__ == "__main__":
    main()
