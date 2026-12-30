"""
Generates PSP-grade HD sprites (4x supersampled anti-aliased RGBA PNGs),
illustrated 480x272 backdrops from web/assets/worlds/, and embeds them +
a crisp TrueType font into psp/src/embedded_assets.{hpp,cpp} so the final
EBOOT.PBP is 100% self-contained with zero missing-file risks.
"""
import io
import math
import os
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance, ImageOps

REPO = Path(__file__).resolve().parents[2]
PSP_DIR = REPO / "psp"
WORLDS_DIR = REPO / "web" / "assets" / "worlds"
OUT_HPP = PSP_DIR / "src" / "embedded_assets.hpp"
OUT_CPP = PSP_DIR / "src" / "embedded_assets.cpp"


def to_png_bytes(img: Image.Image) -> bytes:
    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def to_jpg_bytes(img: Image.Image, quality: int = 84) -> bytes:
    buf = io.BytesIO()
    img.convert("RGB").save(buf, format="JPEG", quality=quality, optimize=True)
    return buf.getvalue()


def make_backdrop(src_jpg: Path, tint_top, tint_bot, darken: float = 0.55) -> bytes:
    W, H = 480, 272
    if src_jpg.exists():
        im = Image.open(src_jpg).convert("RGB")
        # Cover-crop to 480x272
        src_ratio = im.width / im.height
        dst_ratio = W / H
        if src_ratio > dst_ratio:
            new_w = int(im.height * dst_ratio)
            left = (im.width - new_w) // 2
            im = im.crop((left, 0, left + new_w, im.height))
        else:
            new_h = int(im.width / dst_ratio)
            top = (im.height - new_h) // 2
            im = im.crop((0, top, im.width, top + new_h))
        im = im.resize((W, H), Image.Resampling.LANCZOS)
        im = ImageEnhance.Brightness(im).enhance(darken)
        im = im.filter(ImageFilter.GaussianBlur(radius=1.2))
    else:
        im = Image.new("RGB", (W, H), tint_top[:3])

    # Apply rich vertical PSP-style gradient glaze + soft vignette
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    px = overlay.load()
    for y in range(H):
        t = y / (H - 1)
        r = int(tint_top[0] * (1 - t) + tint_bot[0] * t)
        g = int(tint_top[1] * (1 - t) + tint_bot[1] * t)
        b = int(tint_top[2] * (1 - t) + tint_bot[2] * t)
        a = int(tint_top[3] * (1 - t) + tint_bot[3] * t)
        for x in range(W):
            dx = (x - W * 0.5) / (W * 0.55)
            dy = (y - H * 0.5) / (H * 0.65)
            vig = min(1.0, (dx * dx + dy * dy) * 0.35)
            va = min(255, int(a + vig * 65))
            px[x, y] = (r, g, b, va)

    comp = Image.alpha_composite(im.convert("RGBA"), overlay)
    return to_jpg_bytes(comp, quality=85)


def make_glossy_medallion(bg_top, bg_bot, rim_col, draw_fn, size: int = 64) -> bytes:
    S = size * 4  # 4x supersampling for ultra-crisp anti-aliased edges!
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    pad = S // 16
    # Outer soft drop shadow
    shadow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.ellipse([pad, pad + S // 24, S - pad, S - pad + S // 24], fill=(0, 0, 0, 120))
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=S // 28))
    im = Image.alpha_composite(im, shadow)

    # Vertical gradient circle fill
    grad = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    gp = grad.load()
    cx, cy = S * 0.5, S * 0.5
    rad = S * 0.5 - pad
    for y in range(S):
        t = max(0.0, min(1.0, (y - pad) / (S - 2 * pad)))
        r = int(bg_top[0] * (1 - t) + bg_bot[0] * t)
        g = int(bg_top[1] * (1 - t) + bg_bot[1] * t)
        b = int(bg_top[2] * (1 - t) + bg_bot[2] * t)
        for x in range(S):
            dist = math.hypot(x - cx, y - cy)
            if dist <= rad:
                gp[x, y] = (r, g, b, 255)
    im = Image.alpha_composite(im, grad)

    # Top PSP-style glass specular dome highlight
    gloss = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    gd = ImageDraw.Draw(gloss)
    gd.ellipse([pad + S // 10, pad + S // 24, S - pad - S // 10, S // 2 + S // 20],
               fill=(255, 255, 255, 72))
    im = Image.alpha_composite(im, gloss)

    # Draw crisp character/icon artwork inside medallion
    art = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ad = ImageDraw.Draw(art)
    draw_fn(ad, S)
    im = Image.alpha_composite(im, art)

    # Crisp double glossy rim
    rd = ImageDraw.Draw(im)
    rd.ellipse([pad, pad, S - pad, S - pad], outline=rim_col + (255,), width=max(4, S // 26))
    rd.ellipse([pad + S // 30, pad + S // 30, S - pad - S // 30, S - pad - S // 30],
               outline=(255, 255, 255, 130), width=max(2, S // 64))

    return to_png_bytes(im.resize((size, size), Image.Resampling.LANCZOS))


def draw_unicorn(d: ImageDraw.ImageDraw, S: int):
    # Golden spiraled horn
    d.polygon([(S*0.46, S*0.34), (S*0.56, S*0.14), (S*0.59, S*0.36)], fill=(255, 215, 70, 255))
    d.line([(S*0.49, S*0.29), (S*0.57, S*0.26)], fill=(255, 250, 200, 255), width=S//40)
    # Rainbow mane tufts
    d.ellipse([S*0.22, S*0.30, S*0.48, S*0.58], fill=(255, 105, 180, 255))
    d.ellipse([S*0.20, S*0.44, S*0.44, S*0.72], fill=(142, 118, 255, 255))
    d.ellipse([S*0.25, S*0.58, S*0.46, S*0.80], fill=(80, 220, 255, 255))
    # Cute white neck & head
    d.polygon([(S*0.34, S*0.82), (S*0.42, S*0.42), (S*0.64, S*0.48), (S*0.58, S*0.82)], fill=(255, 252, 255, 255))
    d.ellipse([S*0.38, S*0.31, S*0.78, S*0.63], fill=(255, 252, 255, 255))
    # Pink muzzle
    d.ellipse([S*0.59, S*0.44, S*0.80, S*0.62], fill=(255, 204, 224, 255))
    # Ear
    d.polygon([(S*0.38, S*0.38), (S*0.42, S*0.22), (S*0.50, S*0.34)], fill=(255, 252, 255, 255))
    d.polygon([(S*0.40, S*0.35), (S*0.43, S*0.26), (S*0.47, S*0.34)], fill=(255, 150, 195, 255))
    # Sparkly eye & nostril
    d.ellipse([S*0.50, S*0.41, S*0.60, S*0.51], fill=(42, 28, 68, 255))
    d.ellipse([S*0.54, S*0.42, S*0.58, S*0.46], fill=(255, 255, 255, 255))
    d.ellipse([S*0.70, S*0.50, S*0.74, S*0.54], fill=(205, 110, 155, 255))


def draw_fairy(d: ImageDraw.ImageDraw, S: int):
    # Shimmering translucent wings
    d.ellipse([S*0.14, S*0.26, S*0.52, S*0.56], fill=(165, 240, 255, 210), outline=(255, 255, 255, 230), width=S//50)
    d.ellipse([S*0.48, S*0.26, S*0.86, S*0.56], fill=(165, 240, 255, 210), outline=(255, 255, 255, 230), width=S//50)
    d.ellipse([S*0.22, S*0.50, S*0.50, S*0.74], fill=(255, 190, 235, 195))
    d.ellipse([S*0.50, S*0.50, S*0.78, S*0.74], fill=(255, 190, 235, 195))
    # Dress
    d.polygon([(S*0.50, S*0.50), (S*0.35, S*0.82), (S*0.65, S*0.82)], fill=(255, 92, 168, 255))
    # Hair & head
    d.ellipse([S*0.36, S*0.24, S*0.64, S*0.52], fill=(255, 214, 94, 255))
    d.ellipse([S*0.40, S*0.30, S*0.60, S*0.52], fill=(255, 224, 196, 255))
    # Crown star
    d.polygon([(S*0.43, S*0.28), (S*0.50, S*0.16), (S*0.57, S*0.28)], fill=(255, 230, 80, 255))
    # Eyes & smile
    d.ellipse([S*0.44, S*0.39, S*0.48, S*0.44], fill=(50, 32, 70, 255))
    d.ellipse([S*0.52, S*0.39, S*0.56, S*0.44], fill=(50, 32, 70, 255))
    d.arc([S*0.45, S*0.42, S*0.55, S*0.49], 15, 165, fill=(220, 80, 120, 255), width=S//55)


def draw_star_poly(d, cx, cy, r_out, r_in, fill, outline=None, width=2):
    pts = []
    for i in range(10):
        ang = -math.pi / 2 + i * math.pi / 5
        r = r_out if i % 2 == 0 else r_in
        pts.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r))
    d.polygon(pts, fill=fill)
    if outline:
        d.polygon(pts, outline=outline, width=width)


def draw_wand(d: ImageDraw.ImageDraw, S: int):
    # Wand handle
    d.line([(S*0.24, S*0.78), (S*0.60, S*0.42)], fill=(120, 68, 175, 255), width=S//14)
    d.line([(S*0.24, S*0.78), (S*0.60, S*0.42)], fill=(220, 180, 255, 255), width=S//34)
    # Glowing golden star tip
    draw_star_poly(d, S*0.62, S*0.38, S*0.22, S*0.10, (255, 215, 55, 255), (255, 255, 220, 255), S//48)
    draw_star_poly(d, S*0.62, S*0.38, S*0.11, S*0.05, (255, 252, 210, 255))
    # Magic sparkles
    for sx, sy, sr in [(0.32, 0.30, 0.07), (0.76, 0.64, 0.06), (0.44, 0.20, 0.045), (0.80, 0.25, 0.045)]:
        draw_star_poly(d, S*sx, S*sy, S*sr, S*sr*0.35, (255, 245, 170, 245))


def draw_rocket(d: ImageDraw.ImageDraw, S: int):
    # Flame exhaust
    d.polygon([(S*0.22, S*0.78), (S*0.30, S*0.56), (S*0.44, S*0.70)], fill=(255, 130, 35, 255))
    d.polygon([(S*0.27, S*0.73), (S*0.33, S*0.60), (S*0.40, S*0.67)], fill=(255, 235, 95, 255))
    # Red fins
    d.polygon([(S*0.28, S*0.50), (S*0.22, S*0.68), (S*0.42, S*0.60)], fill=(235, 65, 80, 255))
    d.polygon([(S*0.50, S*0.72), (S*0.32, S*0.78), (S*0.40, S*0.58)], fill=(235, 65, 80, 255))
    # Rocket body (diagonal capsule)
    d.line([(S*0.36, S*0.64), (S*0.68, S*0.32)], fill=(246, 250, 255, 255), width=S//4)
    # Nose cone
    d.polygon([(S*0.58, S*0.24), (S*0.80, S*0.20), (S*0.76, S*0.42)], fill=(235, 65, 80, 255))
    # Blue porthole window
    d.ellipse([S*0.46, S*0.38, S*0.62, S*0.54], fill=(64, 210, 255, 255), outline=(140, 170, 200, 255), width=S//42)
    d.ellipse([S*0.49, S*0.41, S*0.55, S*0.46], fill=(255, 255, 255, 210))


def draw_dino(d: ImageDraw.ImageDraw, S: int):
    # Cute green T-Rex
    green = (62, 214, 128, 255)
    dark_g = (32, 158, 92, 255)
    belly = (198, 248, 170, 255)
    # Tail & body
    d.polygon([(S*0.18, S*0.68), (S*0.42, S*0.52), (S*0.46, S*0.78)], fill=dark_g)
    d.ellipse([S*0.30, S*0.44, S*0.68, S*0.82], fill=green)
    d.ellipse([S*0.44, S*0.54, S*0.65, S*0.78], fill=belly)
    # Head & snout
    d.rounded_rectangle([S*0.38, S*0.22, S*0.80, S*0.50], radius=S//10, fill=green)
    # Spikes along back
    for sy in [0.28, 0.40, 0.52]:
        d.polygon([(S*0.32, S*sy), (S*0.42, S*(sy-0.04)), (S*0.42, S*(sy+0.05))], fill=(255, 206, 72, 255))
    # Eye & cheerful grin
    d.ellipse([S*0.54, S*0.28, S*0.64, S*0.38], fill=(255, 255, 255, 255))
    d.ellipse([S*0.57, S*0.30, S*0.63, S*0.36], fill=(22, 34, 42, 255))
    d.line([(S*0.58, S*0.44), (S*0.76, S*0.43)], fill=(22, 92, 55, 255), width=S//48)


def draw_car(d: ImageDraw.ImageDraw, S: int):
    # Sporty red racing car side view
    # Spoiler
    d.rectangle([S*0.16, S*0.38, S*0.26, S*0.54], fill=(190, 30, 45, 255))
    d.rectangle([S*0.13, S*0.36, S*0.28, S*0.42], fill=(255, 215, 70, 255))
    # Sleek red chassis
    d.rounded_rectangle([S*0.18, S*0.46, S*0.84, S*0.68], radius=S//14, fill=(238, 52, 68, 255))
    # Cockpit & racing helmet
    d.polygon([(S*0.34, S*0.48), (S*0.46, S*0.32), (S*0.66, S*0.34), (S*0.74, S*0.48)], fill=(70, 210, 255, 255))
    d.ellipse([S*0.46, S*0.35, S*0.58, S*0.47], fill=(255, 232, 85, 255))
    # Racing stripe
    d.rectangle([S*0.20, S*0.54, S*0.82, S*0.58], fill=(255, 255, 255, 235))
    # Wheels
    for wx in [0.30, 0.70]:
        d.ellipse([S*(wx-0.11), S*0.58, S*(wx+0.11), S*0.80], fill=(34, 40, 50, 255))
        d.ellipse([S*(wx-0.055), S*0.635, S*(wx+0.055), S*0.745], fill=(210, 220, 235, 255))


def make_star_sprite(filled: bool, size: int = 48) -> bytes:
    S = size * 4
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if filled:
        # Warm golden glow
        glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        gd = ImageDraw.Draw(glow)
        draw_star_poly(gd, S*0.5, S*0.52, S*0.46, S*0.22, (255, 196, 30, 145))
        glow = glow.filter(ImageFilter.GaussianBlur(radius=S//18))
        im = Image.alpha_composite(im, glow)
        d = ImageDraw.Draw(im)
        draw_star_poly(d, S*0.5, S*0.52, S*0.42, S*0.19, (255, 204, 42, 255), (218, 134, 10, 255), S//36)
        draw_star_poly(d, S*0.5, S*0.49, S*0.28, S*0.12, (255, 238, 128, 255))
        d.ellipse([S*0.42, S*0.30, S*0.54, S*0.40], fill=(255, 255, 240, 200))
    else:
        draw_star_poly(d, S*0.5, S*0.52, S*0.40, S*0.18, (64, 78, 98, 165), (120, 140, 165, 200), S//42)
    return to_png_bytes(im.resize((size, size), Image.Resampling.LANCZOS))


def make_trophy_sprite(size: int = 48) -> bytes:
    S = size * 4
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([S*0.12, S*0.10, S*0.88, S*0.86], fill=(255, 205, 50, 95))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=S//16))
    im = Image.alpha_composite(im, glow)
    d = ImageDraw.Draw(im)
    # Handles
    d.arc([S*0.16, S*0.22, S*0.40, S*0.54], 80, 280, fill=(245, 178, 28, 255), width=S//18)
    d.arc([S*0.60, S*0.22, S*0.84, S*0.54], 260, 100, fill=(245, 178, 28, 255), width=S//18)
    # Cup body
    d.rounded_rectangle([S*0.26, S*0.16, S*0.74, S*0.58], radius=S//8, fill=(255, 208, 48, 255),
                        outline=(210, 132, 12, 255), width=S//42)
    # Highlight stripe
    d.rounded_rectangle([S*0.34, S*0.22, S*0.43, S*0.50], radius=S//28, fill=(255, 248, 190, 210))
    # Stem & base
    d.rectangle([S*0.44, S*0.56, S*0.56, S*0.74], fill=(235, 168, 24, 255))
    d.rounded_rectangle([S*0.30, S*0.72, S*0.70, S*0.86], radius=S//28, fill=(142, 76, 48, 255),
                        outline=(255, 208, 48, 255), width=S//48)
    d.rectangle([S*0.38, S*0.76, S*0.62, S*0.82], fill=(255, 218, 72, 255))
    return to_png_bytes(im.resize((size, size), Image.Resampling.LANCZOS))


def make_flag_sprite(size: int = 48) -> bytes:
    S = size * 4
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.ellipse([S*0.08, S*0.08, S*0.92, S*0.92], fill=(24, 180, 128, 210),
              outline=(120, 255, 210, 240), width=S//30)
    # Checkered 4x3 flag
    fx0, fy0, fw, fh = int(S*0.26), int(S*0.26), int(S*0.52), int(S*0.36)
    cw, ch = fw // 4, fh // 3
    for r in range(3):
        for c in range(4):
            col = (255, 255, 255, 255) if (r + c) % 2 == 0 else (26, 36, 48, 255)
            d.rectangle([fx0 + c*cw, fy0 + r*ch, fx0 + (c+1)*cw, fy0 + (r+1)*ch], fill=col)
    # Flagpole
    d.rectangle([S*0.22, S*0.22, S*0.28, S*0.78], fill=(245, 248, 255, 255))
    return to_png_bytes(im.resize((size, size), Image.Resampling.LANCZOS))


def make_lock_sprite(size: int = 48) -> bytes:
    S = size * 4
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    # Shackle
    d.arc([S*0.30, S*0.14, S*0.70, S*0.56], 180, 360, fill=(195, 210, 228, 255), width=S//14)
    # Body
    d.rounded_rectangle([S*0.22, S*0.42, S*0.78, S*0.86], radius=S//14,
                        fill=(96, 112, 134, 245), outline=(185, 202, 224, 255), width=S//38)
    # Keyhole
    d.ellipse([S*0.43, S*0.54, S*0.57, S*0.68], fill=(32, 42, 56, 255))
    d.polygon([(S*0.47, S*0.64), (S*0.53, S*0.64), (S*0.55, S*0.77), (S*0.45, S*0.77)], fill=(32, 42, 56, 255))
    return to_png_bytes(im.resize((size, size), Image.Resampling.LANCZOS))


def make_world_backdrop(src_jpg: Path) -> bytes:
    """Native 480x272 crisp PSP backdrop (zero 2.5x upscaling blur!)."""
    W, H = 480, 272
    if src_jpg.exists():
        im = Image.open(src_jpg).convert("RGB")
        src_ratio = im.width / im.height
        dst_ratio = W / H
        if src_ratio > dst_ratio:
            new_w = int(im.height * dst_ratio)
            left = (im.width - new_w) // 2
            im = im.crop((left, 0, left + new_w, im.height))
        else:
            new_h = int(im.width / dst_ratio)
            top = (im.height - new_h) // 2
            im = im.crop((0, top, im.width, top + new_h))
        im = im.resize((W, H), Image.Resampling.LANCZOS)
        im = ImageEnhance.Contrast(im).enhance(1.06)
        im = ImageEnhance.Color(im).enhance(1.12)
        im = ImageEnhance.Sharpness(im).enhance(1.15)
    else:
        im = Image.new("RGB", (W, H), (24, 38, 54))
    return to_jpg_bytes(im, quality=84)


def make_9slice_card(size: int = 64, radius: int = 14) -> bytes:
    """4x supersampled anti-aliased frosted glass card (white-tinted for hardware RGB color modulation)."""
    S = size * 4
    R = radius * 4
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    # Soft vertical gradient fill (brighter top edge -> slightly deeper bottom)
    mask = Image.new("L", (S, S), 0)
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle([4, 4, S - 5, S - 5], radius=R, fill=255)

    grad = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    gp = grad.load()
    for y in range(S):
        t = y / (S - 1)
        # Subtle sheen: 255 at top -> 212 at bottom
        v = int(255 - 43 * t)
        # Extra delicate top-edge glass rim reflection (first 8% only, never a harsh 1/3 bar!)
        if t < 0.08:
            v = min(255, int(v + (1.0 - t / 0.08) * 18))
        for x in range(S):
            gp[x, y] = (v, v, v, 255)

    im.paste(grad, (0, 0), mask)
    return to_png_bytes(im.resize((size, size), Image.Resampling.LANCZOS))


def make_9slice_border(size: int = 64, radius: int = 14, width_px: int = 2) -> bytes:
    """4x supersampled anti-aliased rounded border ring (white for hardware color modulation)."""
    S = size * 4
    R = radius * 4
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([4, 4, S - 5, S - 5], radius=R, outline=(255, 255, 255, 255), width=width_px * 4)
    return to_png_bytes(im.resize((size, size), Image.Resampling.LANCZOS))


def make_beam_texture(size: int = 32) -> bytes:
    """Anti-aliased soft-edged beam texture for razor-smooth hardware-rotated SDL_RenderGeometry walls & trails."""
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    px = im.load()
    mid = (size - 1) * 0.5
    for y in range(size):
        # Smooth anti-aliased profile across thickness (Y axis)
        dy = abs(y - mid) / mid  # 0 at center, 1 at outer edge
        # Crisp flat solid core (0..0.72), silky smooth AA ramp (0.72..1.0)
        if dy <= 0.72:
            a = 255
        else:
            t = max(0.0, min(1.0, (1.0 - dy) / 0.28))
            a = int((t * t * (3.0 - 2.0 * t)) * 255)
        # Subtle specular highlight down the middle of the beam!
        bright = int(255 - 24 * dy * dy)
        for x in range(size):
            px[x, y] = (bright, bright, bright, a)
    return to_png_bytes(im)


def make_glow_texture(size: int = 64) -> bytes:
    """Smooth Gaussian radial glow sprite for SDL_BLENDMODE_ADD hardware bloom."""
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    px = im.load()
    mid = (size - 1) * 0.5
    for y in range(size):
        for x in range(size):
            r = math.hypot(x - mid, y - mid) / mid
            if r >= 1.0:
                px[x, y] = (255, 255, 255, 0)
            else:
                g = math.exp(-3.4 * r * r) * (1.0 - r * r)
                px[x, y] = (255, 255, 255, max(0, min(255, int(g * 255))))
    return to_png_bytes(im)


def make_ps_button(kind: str, size: int = 48) -> bytes:
    """Authentic glossy PlayStation PSP button icons (4x supersampled, DBZ-grade contrast)."""
    S = size * 4
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if kind in ("L", "R"):
        # High-contrast dark metallic PSP shoulder trigger pill
        d.rounded_rectangle([S*0.04, S*0.16, S*0.96, S*0.84], radius=S//3,
                            fill=(18, 24, 34, 252), outline=(228, 238, 252, 255), width=S//16)
        d.rounded_rectangle([S*0.10, S*0.22, S*0.90, S*0.46], radius=S//5, fill=(255, 255, 255, 58))
        w = max(5, S // 10)
        col = (248, 252, 255, 255)
        if kind == "L":
            d.line([(S*0.37, S*0.31), (S*0.37, S*0.69), (S*0.67, S*0.69)], fill=col, width=w, joint="curve")
        else:
            d.line([(S*0.34, S*0.69), (S*0.34, S*0.31), (S*0.58, S*0.31)], fill=col, width=w)
            d.arc([S*0.44, S*0.31, S*0.68, S*0.53], -90, 90, fill=col, width=w)
            d.line([(S*0.34, S*0.52), (S*0.58, S*0.52)], fill=col, width=w)
            d.line([(S*0.50, S*0.52), (S*0.67, S*0.69)], fill=col, width=w)
    else:
        # Glossy jet-black PlayStation face button sphere with crisp silver rim & bold glowing symbol
        d.ellipse([S*0.04, S*0.04, S*0.96, S*0.96], fill=(16, 20, 28, 255),
                  outline=(215, 226, 242, 250), width=S//16)
        d.ellipse([S*0.16, S*0.10, S*0.84, S*0.46], fill=(255, 255, 255, 52))
        w = max(6, S // 9)
        if kind == "cross":
            c = (126, 192, 255, 255)  # PlayStation Blue Cross
            d.line([(S*0.30, S*0.30), (S*0.70, S*0.70)], fill=c, width=w)
            d.line([(S*0.70, S*0.30), (S*0.30, S*0.70)], fill=c, width=w)
        elif kind == "circle":
            c = (255, 114, 126, 255)  # PlayStation Red Circle
            d.ellipse([S*0.27, S*0.27, S*0.73, S*0.73], outline=c, width=w)
        elif kind == "triangle":
            c = (78, 240, 174, 255)   # PlayStation Green Triangle
            pts = [(S*0.50, S*0.22), (S*0.76, S*0.70), (S*0.24, S*0.70)]
            d.polygon(pts, outline=c, width=w)
        elif kind == "square":
            c = (250, 140, 224, 255)  # PlayStation Pink Square
            d.rectangle([S*0.29, S*0.29, S*0.71, S*0.71], outline=c, width=w)
    return to_png_bytes(im.resize((size, size), Image.Resampling.LANCZOS))


def make_mouse_sprite(size: int = 48) -> bytes:
    S = size * 4
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    # Soft glow
    d.ellipse([S*0.08, S*0.12, S*0.92, S*0.92], fill=(255, 160, 185, 65))
    # Big round ears
    d.ellipse([S*0.14, S*0.12, S*0.44, S*0.42], fill=(195, 204, 218, 255), outline=(125, 136, 152, 255), width=S//42)
    d.ellipse([S*0.20, S*0.18, S*0.38, S*0.36], fill=(255, 175, 200, 255))
    d.ellipse([S*0.56, S*0.12, S*0.86, S*0.42], fill=(195, 204, 218, 255), outline=(125, 136, 152, 255), width=S//42)
    d.ellipse([S*0.62, S*0.18, S*0.80, S*0.36], fill=(255, 175, 200, 255))
    # Cute face
    d.ellipse([S*0.22, S*0.28, S*0.78, S*0.84], fill=(215, 222, 234, 255), outline=(125, 136, 152, 255), width=S//42)
    # Eyes & pink nose
    d.ellipse([S*0.34, S*0.44, S*0.43, S*0.54], fill=(28, 32, 42, 255))
    d.ellipse([S*0.57, S*0.44, S*0.66, S*0.54], fill=(28, 32, 42, 255))
    d.ellipse([S*0.44, S*0.60, S*0.56, S*0.70], fill=(255, 105, 148, 255))
    # Whiskers
    d.line([(S*0.14, S*0.60), (S*0.36, S*0.64)], fill=(90, 100, 118, 220), width=S//54)
    d.line([(S*0.86, S*0.60), (S*0.64, S*0.64)], fill=(90, 100, 118, 220), width=S//54)
    return to_png_bytes(im.resize((size, size), Image.Resampling.LANCZOS))


def make_snake_sprite(size: int = 48) -> bytes:
    S = size * 4
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    # Forked red tongue
    d.line([(S*0.50, S*0.74), (S*0.50, S*0.92)], fill=(255, 62, 78, 255), width=S//26)
    d.line([(S*0.50, S*0.86), (S*0.41, S*0.96)], fill=(255, 62, 78, 255), width=S//34)
    d.line([(S*0.50, S*0.86), (S*0.59, S*0.96)], fill=(255, 62, 78, 255), width=S//34)
    # Viper head diamond
    d.polygon([(S*0.50, S*0.10), (S*0.84, S*0.46), (S*0.68, S*0.80), (S*0.32, S*0.80), (S*0.16, S*0.46)],
              fill=(46, 214, 112, 255), outline=(18, 128, 64, 255), width=S//36)
    # Fierce golden eyes
    d.ellipse([S*0.28, S*0.38, S*0.44, S*0.54], fill=(255, 220, 48, 255))
    d.ellipse([S*0.56, S*0.38, S*0.72, S*0.54], fill=(255, 220, 48, 255))
    d.rectangle([S*0.34, S*0.40, S*0.38, S*0.52], fill=(24, 18, 16, 255))
    d.rectangle([S*0.62, S*0.40, S*0.66, S*0.52], fill=(24, 18, 16, 255))
    return to_png_bytes(im.resize((size, size), Image.Resampling.LANCZOS))


def make_medal_sprite(size: int = 48) -> bytes:
    S = size * 4
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    # Ribbon
    d.polygon([(S*0.26, S*0.08), (S*0.46, S*0.08), (S*0.50, S*0.46), (S*0.36, S*0.46)], fill=(235, 65, 92, 255))
    d.polygon([(S*0.54, S*0.08), (S*0.74, S*0.08), (S*0.64, S*0.46), (S*0.50, S*0.46)], fill=(64, 152, 245, 255))
    # Gold medallion
    d.ellipse([S*0.20, S*0.34, S*0.80, S*0.92], fill=(255, 204, 42, 255), outline=(204, 128, 12, 255), width=S//34)
    d.ellipse([S*0.27, S*0.41, S*0.73, S*0.85], fill=(255, 224, 92, 255))
    draw_star_poly(d, S*0.50, S*0.63, S*0.18, S*0.08, (255, 250, 220, 255))
    return to_png_bytes(im.resize((size, size), Image.Resampling.LANCZOS))


def pick_font_bytes(regular: bool = False) -> bytes:
    candidates = [
        Path(r"C:\Windows\Fonts\segoeui.ttf"),
        Path(r"C:\Windows\Fonts\arial.ttf"),
        Path(r"C:\Windows\Fonts\calibri.ttf"),
    ] if regular else [
        Path(r"C:\Windows\Fonts\segoeuib.ttf"),
        Path(r"C:\Windows\Fonts\arialbd.ttf"),
        Path(r"C:\Windows\Fonts\calibrib.ttf"),
    ]
    for p in candidates:
        if p.exists():
            print(f"Using {'Regular' if regular else 'Bold'} TTF font: {p} ({p.stat().st_size:,} bytes)")
            return p.read_bytes()
    raise RuntimeError("No TrueType font found in C:\\Windows\\Fonts!")


def format_c_array(name: str, data: bytes) -> str:
    lines = [f"const unsigned char {name}[] = {{"]
    for i in range(0, len(data), 16):
        chunk = ", ".join(f"0x{b:02x}" for b in data[i:i+16])
        lines.append(f"    {chunk},")
    lines.append("};")
    lines.append(f"const unsigned int {name}_len = {len(data)}u;\n")
    return "\n".join(lines)


def make_world_thumb_atlas() -> bytes:
    """Packs all 21 Worlds into one 384x144 (6x4 grid, 64x36 each) atlas so StoryMap scrolls at locked 60 FPS!"""
    TW, TH, COLS, ROWS = 64, 36, 6, 4
    atlas = Image.new("RGB", (TW * COLS, TH * ROWS), (14, 24, 36))
    for w in range(1, 22):
        idx = w - 1
        col, row = idx % COLS, idx // COLS
        src = WORLDS_DIR / f"w{w}.jpg"
        if src.exists():
            im = Image.open(src).convert("RGB")
            im = ImageOps.fit(im, (TW, TH), method=Image.Resampling.LANCZOS)
            atlas.paste(im, (col * TW, row * TH))
    return to_jpg_bytes(atlas, quality=88)


def main():
    assets = {
        "ASSET_FONT_TTF":       pick_font_bytes(regular=False),
        "ASSET_FONT_REG_TTF":   pick_font_bytes(regular=True),
        "ASSET_WORLD_THUMBS":   make_world_thumb_atlas(),
        "ASSET_BG_SPACE":     make_backdrop(WORLDS_DIR / "w20.jpg", (10, 20, 34, 155), (14, 28, 44, 195), 0.72),
        "ASSET_BG_MAGIC":     make_backdrop(WORLDS_DIR / "w7.jpg",  (248, 178, 224, 155), (168, 186, 245, 175), 0.92),
        "ASSET_BG_FOREST":    make_backdrop(WORLDS_DIR / "w1.jpg",  (14, 42, 30, 125), (10, 26, 22, 185), 0.78),
        "ASSET_BG_SUNSET":    make_backdrop(WORLDS_DIR / "w4.jpg",  (44, 18, 56, 135), (84, 34, 48, 185), 0.76),
        "ASSET_AVATAR_UNICORN": make_glossy_medallion((235, 165, 255), (142, 68, 173), (255, 225, 255), draw_unicorn, 64),
        "ASSET_AVATAR_FAIRY":   make_glossy_medallion((255, 156, 212), (218, 62, 142), (255, 232, 245), draw_fairy, 64),
        "ASSET_AVATAR_WAND":    make_glossy_medallion((152, 132, 255), (76, 48, 168),  (220, 210, 255), draw_wand, 64),
        "ASSET_AVATAR_ROCKET":  make_glossy_medallion((54, 196, 245),  (18, 92, 178),  (195, 245, 255), draw_rocket, 64),
        "ASSET_AVATAR_DINO":    make_glossy_medallion((64, 224, 168),  (18, 132, 92),  (195, 255, 232), draw_dino, 64),
        "ASSET_AVATAR_CAR":     make_glossy_medallion((255, 168, 72),  (204, 52, 62),  (255, 235, 195), draw_car, 64),
        "ASSET_ICON_STAR_ON":   make_star_sprite(True, 48),
        "ASSET_ICON_STAR_OFF":  make_star_sprite(False, 48),
        "ASSET_ICON_TROPHY":    make_trophy_sprite(48),
        "ASSET_ICON_FLAG":      make_flag_sprite(48),
        "ASSET_ICON_LOCK":      make_lock_sprite(48),
        "ASSET_ICON_MOUSE":     make_mouse_sprite(48),
        "ASSET_ICON_SNAKE":     make_snake_sprite(48),
        "ASSET_ICON_MEDAL":     make_medal_sprite(48),
        "ASSET_UI_CARD":        make_9slice_card(64, 14),
        "ASSET_UI_BORDER":      make_9slice_border(64, 14, 2),
        "ASSET_BEAM":           make_beam_texture(32),
        "ASSET_GLOW":           make_glow_texture(64),
        "ASSET_BTN_CROSS":      make_ps_button("cross", 48),
        "ASSET_BTN_CIRCLE":     make_ps_button("circle", 48),
        "ASSET_BTN_TRIANGLE":   make_ps_button("triangle", 48),
        "ASSET_BTN_SQUARE":     make_ps_button("square", 48),
        "ASSET_BTN_L":          make_ps_button("L", 48),
        "ASSET_BTN_R":          make_ps_button("R", 48),
    }
    for w in range(1, 22):
        assets[f"ASSET_WORLD_{w}"] = make_world_backdrop(WORLDS_DIR / f"w{w}.jpg")

    total_bytes = sum(len(v) for v in assets.values())
    print(f"Total embedded HD asset pack: {total_bytes:,} bytes ({total_bytes/1024:.1f} KB)")

    hpp_lines = [
        "#pragma once",
        "// Auto-generated by psp/tools/gen_assets.py — embedded TTF font, illustrated backdrops & glossy sprites.",
        "namespace assets {",
    ]
    for name in assets:
        hpp_lines.append(f"extern const unsigned char {name}[];")
        hpp_lines.append(f"extern const unsigned int {name}_len;")
    hpp_lines.append("} // namespace assets\n")
    OUT_HPP.write_text("\n".join(hpp_lines), encoding="utf-8")

    cpp_lines = [
        '#include "embedded_assets.hpp"',
        "namespace assets {\n",
    ]
    for name, data in assets.items():
        cpp_lines.append(format_c_array(name, data))
    cpp_lines.append("} // namespace assets\n")
    OUT_CPP.write_text("\n".join(cpp_lines), encoding="utf-8")
    print(f"Wrote {OUT_HPP} and {OUT_CPP}")


if __name__ == "__main__":
    main()
