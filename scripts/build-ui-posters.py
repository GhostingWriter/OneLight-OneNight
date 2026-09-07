"""Build device-stable cabinet posters.

V3 keeps lighter orientation baked into square PNGs and replaces the old
photographed cigarette-pack source with a deterministic three-stick ritual-case
render. The pack generator deliberately mirrors PackStage's design language:
thin shell, shallow fitted tray, exactly three slots and restrained branding.
"""

from pathlib import Path
import math

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "docs" / "assets" / "model-posters"
OUTPUT = ROOT / "miniprogram" / "assets" / "ui"
POSTER_SIZE = 384
LIGHTER_LONG_EDGE = 292
PACK_SCALE = 4

LIGHTERS = {
    "lighter-brass": 0,
    "lighter1": 0,
    "lighter2": 0,
    "lighter3": 0,
    "lighter4": 0,
    "lighter-engraved": 0,
}

PACK_THEMES = {
    "baiqiao": {"body": (215, 206, 188), "side": (166, 154, 134), "tray": (187, 176, 157), "filter": (107, 77, 146), "mark": (112, 94, 67)},
    "yehang": {"body": (32, 42, 59), "side": (21, 29, 43), "tray": (48, 58, 75), "filter": (44, 52, 68), "mark": (185, 196, 214)},
    "yuanshan": {"body": (36, 51, 39), "side": (25, 37, 29), "tray": (52, 66, 56), "filter": (58, 68, 56), "mark": (185, 167, 120)},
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


def mix(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def polygon_gradient(size, points, top, bottom, alpha=255):
    """Return an RGBA layer containing a vertical gradient clipped to polygon."""
    w, h = size
    mask = Image.new("L", size, 0)
    ImageDraw.Draw(mask).polygon(points, fill=alpha)
    grad = Image.new("RGBA", size)
    px = grad.load()
    ys = [p[1] for p in points]
    y0, y1 = min(ys), max(ys)
    span = max(1, y1 - y0)
    draw = ImageDraw.Draw(grad)
    for y in range(max(0, y0), min(h, y1 + 1)):
        t = max(0.0, min(1.0, (y - y0) / span))
        c = mix(top, bottom, t)
        draw.line((0, y, w, y), fill=(*c, 255))
    grad.putalpha(mask)
    return grad


def cigarette_strip(scale, filter_color, angle=0):
    w, h = 54 * scale, 360 * scale
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    r = 18 * scale
    paper_top = 216 * scale
    band_top = 202 * scale
    # shadow edge first
    d.rounded_rectangle((8 * scale, 8 * scale, 46 * scale, h - 6 * scale), radius=r, fill=(0, 0, 0, 42))
    d.rounded_rectangle((5 * scale, 5 * scale, 43 * scale, paper_top), radius=r, fill=(*filter_color, 255))
    d.rectangle((5 * scale, band_top, 43 * scale, paper_top + 10 * scale), fill=(154, 130, 82, 255))
    d.rounded_rectangle((5 * scale, paper_top, 43 * scale, h - 10 * scale), radius=r, fill=(241, 237, 227, 255))
    d.line((12 * scale, paper_top + 28 * scale, 12 * scale, h - 34 * scale), fill=(255, 255, 255, 80), width=max(1, 2 * scale))
    if angle:
        im = im.rotate(angle, expand=True, resample=resample_bicubic())
    return im


def draw_emblem(draw, kind, cx, cy, color, s):
    width = max(1, 4 * s)
    if kind == "baiqiao":
        box = (cx - 34 * s, cy - 2 * s, cx + 34 * s, cy + 42 * s)
        draw.arc(box, 180, 360, fill=(*color, 185), width=width)
        draw.line((cx - 38 * s, cy + 20 * s, cx + 38 * s, cy + 20 * s), fill=(*color, 165), width=max(1, 2 * s))
    elif kind == "yehang":
        pts = []
        for i in range(10):
            a = -math.pi / 2 + i * math.pi / 5
            r = (27 if i % 2 == 0 else 11) * s
            pts.append((cx + math.cos(a) * r, cy + math.sin(a) * r))
        draw.line(pts + [pts[0]], fill=(*color, 185), width=width, joint="curve")
    else:
        draw.line((cx - 36 * s, cy + 24 * s, cx, cy - 28 * s, cx + 36 * s, cy + 24 * s), fill=(*color, 185), width=width, joint="curve")


def build_pack(kind: str) -> None:
    s = PACK_SCALE
    size = POSTER_SIZE * s
    theme = PACK_THEMES[kind]
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))

    # Soft contact shadow; the transparent poster remains usable on every page background.
    shadow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.ellipse((330 * s, 300 * s, 1240 * s, 1450 * s), fill=(0, 0, 0, 95))
    shadow = shadow.filter(ImageFilter.GaussianBlur(54 * s))
    canvas.alpha_composite(shadow)

    # Back/open lid: thin shell with a muted inner face.
    lid_outer = [(370 * s, 565 * s), (1115 * s, 510 * s), (1045 * s, 245 * s), (350 * s, 330 * s)]
    lid_side = [(1115 * s, 510 * s), (1160 * s, 535 * s), (1092 * s, 266 * s), (1045 * s, 245 * s)]
    canvas.alpha_composite(polygon_gradient((size, size), lid_outer, mix(theme["body"], (255, 255, 255), .08), mix(theme["body"], (0, 0, 0), .12)))
    ImageDraw.Draw(canvas).polygon(lid_side, fill=(*theme["side"], 255))
    inner = [(405 * s, 540 * s), (1078 * s, 492 * s), (1017 * s, 292 * s), (390 * s, 366 * s)]
    ImageDraw.Draw(canvas).polygon(inner, fill=(*theme["tray"], 235))

    # Main case body: tall/slim, small side plane, hairline bevel highlights.
    body_front = [(410 * s, 575 * s), (1118 * s, 520 * s), (1066 * s, 1290 * s), (455 * s, 1380 * s)]
    body_side = [(1118 * s, 520 * s), (1170 * s, 551 * s), (1125 * s, 1240 * s), (1066 * s, 1290 * s)]
    canvas.alpha_composite(polygon_gradient((size, size), body_front, mix(theme["body"], (255, 255, 255), .11), mix(theme["body"], (0, 0, 0), .08)))
    ImageDraw.Draw(canvas).polygon(body_side, fill=(*theme["side"], 255))

    # Shallow fitted tray, intentionally visible at the mouth instead of a solid filler block.
    tray = [(432 * s, 562 * s), (1095 * s, 510 * s), (1037 * s, 676 * s), (470 * s, 729 * s)]
    ImageDraw.Draw(canvas).polygon(tray, fill=(*theme["tray"], 255))
    td = ImageDraw.Draw(canvas, "RGBA")
    slot_centers = [(610, 605), (770, 590), (930, 575)]
    for cx, cy in slot_centers:
        td.ellipse(((cx - 44) * s, (cy - 18) * s, (cx + 44) * s, (cy + 22) * s), fill=(0, 0, 0, 52), outline=(*theme["mark"], 52), width=max(1, 2 * s))

    # Exactly three cigarettes. Their tiny alignment differences read as hand-assembled, not “remaining stock”.
    cigarette_positions = [(590, 320, -2), (747, 274, 1), (904, 312, 2)]
    for x, y, angle in cigarette_positions:
        cig = cigarette_strip(s, theme["filter"], angle)
        canvas.alpha_composite(cig, (x * s - cig.width // 2, y * s))

    # Repaint tray lip over cigarette bases so they feel seated in dedicated sockets.
    lip = [(430 * s, 674 * s), (1040 * s, 626 * s), (1037 * s, 677 * s), (470 * s, 730 * s)]
    td.polygon(lip, fill=(*mix(theme["tray"], (0, 0, 0), .08), 242))
    td.line(body_front + [body_front[0]], fill=(255, 255, 255, 44), width=max(1, 2 * s), joint="curve")

    # Quiet face mark only; page-level object-poster owns the readable name.
    draw_emblem(td, kind, 755 * s, 930 * s, theme["mark"], s)
    td.line((676 * s, 1018 * s, 836 * s, 998 * s), fill=(*theme["mark"], 80), width=max(1, 2 * s))

    # Crop to visible bounds, then fit into the square with generous negative space.
    bbox = canvas.getchannel("A").getbbox()
    if not bbox:
        raise RuntimeError(f"empty generated pack: {kind}")
    visible = canvas.crop(bbox)
    target = int(344 * s)
    ratio = min(target / visible.width, target / visible.height)
    visible = visible.resize((round(visible.width * ratio), round(visible.height * ratio)), resample_lanczos())
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.alpha_composite(visible, ((size - visible.width) // 2, (size - visible.height) // 2 - 8 * s))
    out = out.resize((POSTER_SIZE, POSTER_SIZE), resample_lanczos())
    out.save(OUTPUT / f"pack-{kind}.png", optimize=True, compress_level=9)


def main() -> None:
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for name, rotation in LIGHTERS.items():
        build_lighter(name, rotation)
    for kind in ("baiqiao", "yehang", "yuanshan"):
        build_pack(kind)
    print("built", len(LIGHTERS), "lighter posters and 3 V3 pack posters in", OUTPUT)


if __name__ == "__main__":
    main()
