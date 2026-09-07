"""Build device-stable cabinet posters from preserved source PNGs.

Lighter orientation and framing are baked into square PNGs so Mini Program
clients only need ordinary aspectFit rendering. Cigarette skins are warped onto
the photographed pack face instead of floating as rectangular CSS overlays.
"""

from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "docs" / "assets" / "model-posters"
OUTPUT = ROOT / "miniprogram" / "assets" / "ui"
PACK_SOURCE = ROOT / "docs" / "assets" / "pack-source" / "pack-open.png"
POSTER_SIZE = 384
LIGHTER_LONG_EDGE = 292

LIGHTERS = {
    "lighter-brass": 0,
    "lighter1": 0,
    "lighter2": 0,
    "lighter3": 0,
    "lighter4": 0,
    "lighter-engraved": 0,
}


def resample_lanczos():
    return getattr(Image, "Resampling", Image).LANCZOS


def resample_bicubic():
    return getattr(Image, "Resampling", Image).BICUBIC


def build_lighter(name: str, css_rotation: float) -> None:
    source = Image.open(SOURCE / f"{name}.png").convert("RGBA")
    bounds = source.getchannel("A").getbbox()
    if not bounds:
        raise RuntimeError(f"empty lighter poster: {name}")
    visible = source.crop(bounds)
    # Pillow positive angles are counter-clockwise; CSS positive angles are clockwise.
    visible = visible.rotate(-css_rotation, expand=True, resample=resample_bicubic())
    visible_bounds = visible.getchannel("A").getbbox()
    if visible_bounds:
        visible = visible.crop(visible_bounds)
    ratio = LIGHTER_LONG_EDGE / max(visible.size)
    visible = visible.resize(
        (max(1, round(visible.width * ratio)), max(1, round(visible.height * ratio))),
        resample_lanczos(),
    )
    canvas = Image.new("RGBA", (POSTER_SIZE, POSTER_SIZE), (0, 0, 0, 0))
    canvas.alpha_composite(visible, ((POSTER_SIZE - visible.width) // 2, (POSTER_SIZE - visible.height) // 2))
    canvas.save(OUTPUT / f"{name}.png", optimize=True, compress_level=9)


def pack_texture(kind: str, size=(260, 270)) -> Image.Image:
    # The box shell itself carries the theme colour now, so the face texture is
    # an etched motif with no background fill — a filled quad reads as a loose
    # sticker that never quite matches the pack edges.
    w, h = size
    image = Image.new("RGBA", size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(image, "RGBA")
    if kind == "yehang":
        for x in range(-h, w + h, 24):
            draw.line((x, 0, x - h // 2, h), fill=(190, 208, 232, 46), width=2)
        draw.ellipse((w * .69, h * .16, w * .74, h * .21), fill=(228, 236, 246, 210))
        draw.line((w * .18, h * .72, w * .82, h * .72), fill=(196, 212, 234, 66), width=2)
        return image
    if kind == "yuanshan":
        draw.polygon(((0, h), (w * .42, h * .32), (w * .70, h),), fill=(158, 168, 146, 74))
        draw.polygon(((w * .24, h), (w * .72, h * .22), (w, h),), fill=(178, 186, 162, 62))
        draw.line((w * .12, h * .74, w * .88, h * .74), fill=(190, 196, 174, 78), width=2)
        return image
    return image


# 夜航/远山 differentiation: the photographed pack shell is tinted per theme and
# the three standing filter tips are recoloured to match each blend's filter.
PACK_THEMES = {
    "yehang": {"box": (46, 60, 86), "tip": (172, 186, 212)},    # 深夜蓝盒 + 钢蓝烟嘴
    "yuanshan": {"box": (64, 74, 58), "tip": (190, 200, 172)},  # 苔绿盒 + 灰绿烟嘴
}

# Bounding boxes of the three standing cigarettes in pack-open.png (480x499),
# x0/y0/x1/y1 plus the gold band rows, which stay untouched.
CIG_TIP_BOXES = (
    (201, 110, 237, 206, 180, 191),
    (270, 96, 305, 194, 163, 174),
    (321, 98, 356, 186, 160, 171),
)


def multiply_region(img: Image.Image, color, tips) -> Image.Image:
    """Multiply the shell by `color`; recolour the filter tips to `tips`."""
    arr = np.asarray(img).astype(np.float32)
    arr[..., :3] *= np.asarray(color, np.float32) / 255.0
    tip_factor = np.asarray(tips, np.float32) / 255.0
    h, w = arr.shape[:2]
    for x0, y0, x1, y1, band0, band1 in CIG_TIP_BOXES:
        mask = np.zeros((h, w), np.float32)
        mask[y0:y1, x0:x1] = 1.0
        mask[max(0, band0 - 1):band1 + 1, x0:x1] = 0.0  # keep the gold band
        for i in range(2):  # feather the rect rim so no seam shows
            v = (i + 1) / 3.0
            mask[y0 + i, x0:x1] *= v
            mask[y1 - 1 - i, x0:x1] *= v
            mask[y0:y1, x0 + i] *= v
            mask[y0:y1, x1 - 1 - i] *= v
        m = mask[..., None]
        arr[..., :3] = arr[..., :3] * (1.0 - m) + arr[..., :3] * tip_factor * m
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")


def warp_to_pack(texture: Image.Image, output_size) -> Image.Image:
    tw, th = texture.size
    source = np.float32(((0, 0), (tw - 1, 0), (tw - 1, th - 1), (0, th - 1)))
    # Pack front face corners in pack-open.png, clockwise from upper-left.
    # Stay a few pixels inside the physical front panel.  The right/lower
    # outline is strongly slanted, so using the image's outer alpha bounds here
    # makes the skin look like a loose quadrilateral on device.
    target = np.float32(((151, 220), (393, 205), (376, 405), (180, 463)))
    matrix = cv2.getPerspectiveTransform(source, target)
    warped = cv2.warpPerspective(
        np.array(texture), matrix, output_size,
        flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT,
        borderValue=(0, 0, 0, 0),
    )
    return Image.fromarray(warped, "RGBA")


def build_pack(kind: str) -> None:
    base = Image.open(PACK_SOURCE).convert("RGBA")
    if kind != "baiqiao":
        theme = PACK_THEMES[kind]
        base = multiply_region(base, theme["box"], theme["tip"])
        base = Image.alpha_composite(base, warp_to_pack(pack_texture(kind), base.size))
    target_h = POSTER_SIZE
    target_w = round(base.width * target_h / base.height)
    base = base.resize((target_w, target_h), resample_lanczos())
    canvas = Image.new("RGBA", (POSTER_SIZE, POSTER_SIZE), (0, 0, 0, 0))
    canvas.alpha_composite(base, ((POSTER_SIZE - target_w) // 2, 0))
    canvas.save(OUTPUT / f"pack-{kind}.png", optimize=True, compress_level=9)


def main() -> None:
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for name, rotation in LIGHTERS.items():
        build_lighter(name, rotation)
    for kind in ("baiqiao", "yehang", "yuanshan"):
        build_pack(kind)
    print("built", len(LIGHTERS), "lighter posters and 3 pack posters in", OUTPUT)


if __name__ == "__main__":
    main()
