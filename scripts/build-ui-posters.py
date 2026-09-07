"""Build device-stable cabinet posters.

V3 keeps lighter orientation baked into square PNGs and replaces the old
photographed cigarette-pack source with a deterministic three-stick ritual-case
render. The pack generator mirrors PackStage: thin shell, shallow fitted tray,
exactly three slots and restrained branding.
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
    "lighter-brass": 0, "lighter1": 0, "lighter2": 0,
    "lighter3": 0, "lighter4": 0, "lighter-engraved": 0,
}

PACK_THEMES = {
    "baiqiao": {"body": (215, 206, 188), "side": (166, 154, 134), "tray": (187, 176, 157), "filter": (107, 77, 146), "mark": (112, 94, 67)},
    "yehang": {"body": (32, 42, 59), "side": (21, 29, 43), "tray": (48, 58, 75), "filter": (44, 52, 68), "mark": (185, 196, 214)},
    "yuanshan": {"body": (36, 51, 39), "side": (25, 37, 29), "tray": (52, 66, 56), "filter": (58, 68, 56), "mark": (185, 167, 120)},
}


def resample_lanczos(): return getattr(Image, "Resampling", Image).LANCZOS

def resample_bicubic(): return getattr(Image, "Resampling", Image).BICUBIC

def mix(a, b, t): return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))

def sc(v): return round(v * PACK_SCALE)

def pts(values): return [(sc(x), sc(y)) for x, y in values]


def build_lighter(name: str, css_rotation: float) -> None:
    source = Image.open(SOURCE / f"{name}.png").convert("RGBA")
    bounds = source.getchannel("A").getbbox()
    if not bounds: raise RuntimeError(f"empty lighter poster: {name}")
    visible = source.crop(bounds).rotate(-css_rotation, expand=True, resample=resample_bicubic())
    visible_bounds = visible.getchannel("A").getbbox()
    if visible_bounds: visible = visible.crop(visible_bounds)
    ratio = LIGHTER_LONG_EDGE / max(visible.size)
    visible = visible.resize((max(1, round(visible.width * ratio)), max(1, round(visible.height * ratio))), resample_lanczos())
    canvas = Image.new("RGBA", (POSTER_SIZE, POSTER_SIZE), (0, 0, 0, 0))
    canvas.alpha_composite(visible, ((POSTER_SIZE - visible.width) // 2, (POSTER_SIZE - visible.height) // 2))
    canvas.save(OUTPUT / f"{name}.png", optimize=True, compress_level=9)


def polygon_gradient(size, points, top, bottom):
    mask = Image.new("L", size, 0); ImageDraw.Draw(mask).polygon(points, fill=255)
    grad = Image.new("RGBA", size, (0, 0, 0, 0)); draw = ImageDraw.Draw(grad)
    y0, y1 = min(p[1] for p in points), max(p[1] for p in points); span = max(1, y1 - y0)
    for y in range(y0, y1 + 1):
        c = mix(top, bottom, (y - y0) / span); draw.line((0, y, size[0], y), fill=(*c, 255))
    grad.putalpha(mask); return grad


def cigarette_strip(filter_color, angle=0):
    s = PACK_SCALE; w, h = sc(16), sc(92)
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    x0, x1 = sc(3), sc(13); band_y = sc(55); paper_y = sc(58)
    d.rounded_rectangle((x0 + sc(1), sc(2), x1 + sc(1), h - sc(1)), radius=sc(4), fill=(0, 0, 0, 42))
    d.rounded_rectangle((x0, sc(1), x1, paper_y), radius=sc(4), fill=(*filter_color, 255))
    d.rectangle((x0, band_y, x1, paper_y + sc(2)), fill=(154, 130, 82, 255))
    d.rounded_rectangle((x0, paper_y, x1, h - sc(2)), radius=sc(4), fill=(241, 237, 227, 255))
    d.line((x0 + sc(2), paper_y + sc(7), x0 + sc(2), h - sc(8)), fill=(255, 255, 255, 78), width=max(1, sc(.7)))
    return im.rotate(angle, expand=True, resample=resample_bicubic()) if angle else im


def draw_emblem(draw, kind, cx, cy, color):
    s = PACK_SCALE; cx, cy = sc(cx), sc(cy)
    if kind == "baiqiao":
        draw.arc((cx - sc(9), cy - sc(1), cx + sc(9), cy + sc(11)), 180, 360, fill=(*color, 180), width=sc(1))
        draw.line((cx - sc(10), cy + sc(5), cx + sc(10), cy + sc(5)), fill=(*color, 150), width=sc(.6))
    elif kind == "yehang":
        star = []
        for i in range(10):
            a = -math.pi / 2 + i * math.pi / 5; r = sc(7 if i % 2 == 0 else 3)
            star.append((cx + math.cos(a) * r, cy + math.sin(a) * r))
        draw.line(star + [star[0]], fill=(*color, 180), width=sc(1), joint="curve")
    else:
        draw.line((cx - sc(9), cy + sc(6), cx, cy - sc(7), cx + sc(9), cy + sc(6)), fill=(*color, 180), width=sc(1), joint="curve")


def build_pack(kind: str) -> None:
    s = PACK_SCALE; size = POSTER_SIZE * s; theme = PACK_THEMES[kind]
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    # Contact shadow intentionally excludes the crop calculation later.
    shadow = Image.new("RGBA", (size, size), (0, 0, 0, 0)); sd = ImageDraw.Draw(shadow)
    sd.ellipse((sc(78), sc(270), sc(306), sc(358)), fill=(0, 0, 0, 82)); shadow = shadow.filter(ImageFilter.GaussianBlur(sc(14)))
    canvas.alpha_composite(shadow)

    body, side, tray, filt, mark = theme["body"], theme["side"], theme["tray"], theme["filter"], theme["mark"]
    # Open lid sits behind the body and has a clearly thinner edge than V2.
    lid = pts([(92, 143), (279, 129), (262, 62), (88, 83)])
    canvas.alpha_composite(polygon_gradient((size, size), lid, mix(body, (255,255,255), .08), mix(body, (0,0,0), .12)))
    d = ImageDraw.Draw(canvas, "RGBA")
    d.polygon(pts([(279,129),(291,135),(274,67),(262,62)]), fill=(*side,255))
    d.polygon(pts([(102,137),(270,124),(255,75),(98,93)]), fill=(*tray,235))

    # Tall/slim front shell.
    front = pts([(102,145),(280,132),(267,322),(114,345)])
    canvas.alpha_composite(polygon_gradient((size, size), front, mix(body,(255,255,255),.11), mix(body,(0,0,0),.08)))
    d = ImageDraw.Draw(canvas, "RGBA")
    d.polygon(pts([(280,132),(293,140),(281,310),(267,322)]), fill=(*side,255))
    d.line(front + [front[0]], fill=(255,255,255,42), width=max(1, sc(.55)), joint="curve")

    # Shallow fitted tray + three explicit sockets.
    tray_poly = pts([(108,142),(274,129),(260,170),(118,183)])
    d.polygon(tray_poly, fill=(*tray,255))
    slots = [(151,153),(190,150),(229,147)]
    for cx, cy in slots:
        d.ellipse((sc(cx-11),sc(cy-4.5),sc(cx+11),sc(cy+5.5)), fill=(0,0,0,48), outline=(*mark,48), width=max(1,sc(.5)))

    # Exactly three cigarettes; center is slightly higher.
    for x, y, angle in [(146,80,-2),(185,69,1),(224,78,2)]:
        cig = cigarette_strip(filt, angle); canvas.alpha_composite(cig, (sc(x) - cig.width//2, sc(y)))

    # Front tray lip occludes the lower cigarette ends so they read as seated in slots.
    d = ImageDraw.Draw(canvas, "RGBA")
    d.polygon(pts([(108,170),(261,158),(260,171),(118,184)]), fill=(*mix(tray,(0,0,0),.08),242))
    draw_emblem(d, kind, 190, 235, mark)
    d.line((sc(170),sc(258),sc(210),sc(255)), fill=(*mark,75), width=max(1,sc(.55)))

    # Keep consistent negative space without allowing blurred shadow to drive crop scale.
    object_box = (sc(78), sc(50), sc(300), sc(352))
    visible = canvas.crop(object_box)
    target = sc(344); ratio = min(target / visible.width, target / visible.height)
    visible = visible.resize((round(visible.width * ratio), round(visible.height * ratio)), resample_lanczos())
    out = Image.new("RGBA", (size, size), (0,0,0,0)); out.alpha_composite(visible, ((size-visible.width)//2, (size-visible.height)//2 - sc(3)))
    out = out.resize((POSTER_SIZE,POSTER_SIZE), resample_lanczos())
    out.save(OUTPUT / f"pack-{kind}.png", optimize=True, compress_level=9)


def main() -> None:
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for name, rotation in LIGHTERS.items(): build_lighter(name, rotation)
    for kind in ("baiqiao", "yehang", "yuanshan"): build_pack(kind)
    print("built", len(LIGHTERS), "lighter posters and 3 V3 pack posters in", OUTPUT)

if __name__ == "__main__": main()
