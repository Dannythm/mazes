"""
Composes retail-grade Sony PSP XMB media assets from master key-art & logo:
  - psp/assets/logo_transparent.png : Clean alpha-extracted master logo
  - psp/assets/ICON0.PNG            : 144x80 glossy PSP XMB game tile icon
  - psp/assets/PIC0.PNG             : 310x180 transparent floating XMB logo + tagline
  - psp/assets/PIC1.PNG             : 480x272 widescreen XMB background splash
  - psp/build-psp/shots/xmb_preview.png : Simulated PSP XMB composite preview
"""
from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance, ImageFont, ImageOps

REPO = Path(__file__).resolve().parents[2]
ASSETS_DIR = REPO / "psp" / "assets"
SHOTS_DIR = REPO / "psp" / "build-psp" / "shots"

BRAIN_DIR = Path(r"C:\Users\danny\.gemini\antigravity\brain\daa1c140-0f7c-4d1e-b540-1ba2969cfc00")
LOGO_SRC = BRAIN_DIR / "maze_explorer_logo_1798668216220.jpg"
BG_SRC   = BRAIN_DIR / "kid_maze_explorer_xmb_bg_1798667572728.jpg"


def extract_logo_rgba(src_path: Path) -> Image.Image:
    """Exterior flood-fill alpha extraction that keeps dark navy outlines & cyan glow crisp."""
    im = Image.open(src_path).convert("RGBA")
    W, H = im.size
    px = im.load()

    # Step 1: Flood-fill exterior near-black background from all 4 edges
    visited = bytearray(W * H)
    ext_bg = bytearray(W * H)
    q = deque()

    def is_bg(r, g, b):
        # Pure black or very faint dark outer glow
        return max(r, g, b) <= 22

    for x in range(W):
        for y in (0, H - 1):
            idx = y * W + x
            if not visited[idx] and is_bg(*px[x, y][:3]):
                visited[idx] = 1
                ext_bg[idx] = 1
                q.append((x, y))
    for y in range(H):
        for x in (0, W - 1):
            idx = y * W + x
            if not visited[idx] and is_bg(*px[x, y][:3]):
                visited[idx] = 1
                ext_bg[idx] = 1
                q.append((x, y))

    while q:
        x, y = q.popleft()
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < W and 0 <= ny < H:
                nidx = ny * W + nx
                if not visited[nidx]:
                    r, g, b, _ = px[nx, ny]
                    if is_bg(r, g, b):
                        visited[nidx] = 1
                        ext_bg[nidx] = 1
                        q.append((nx, ny))

    # Step 1b: Also clear tiny enclosed pure-black gaps between letters (e.g. between E and X in EXPLORER)
    # Dark navy letter outlines have B >= 26, whereas background holes are near-pure black (max <= 14).
    for y in range(H):
        for x in range(W):
            idx = y * W + x
            if not ext_bg[idx]:
                r, g, b, _ = px[x, y]
                if max(r, g, b) <= 14:
                    ext_bg[idx] = 1

    # Step 2: Softly feather outer glow pixels adjacent to ext_bg (max(r,g,b) in 23..60)
    # Use a 2-ring BFS outward into faint dark-teal outer halo so edges blend seamlessly!
    soft_q = deque()
    soft_dist = {}
    for y in range(H):
        for x in range(W):
            idx = y * W + x
            if ext_bg[idx]:
                px[x, y] = (0, 0, 0, 0)
            else:
                # Check if touching ext_bg
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < W and 0 <= ny < H and ext_bg[ny * W + nx]:
                        soft_dist[idx] = 1
                        soft_q.append((x, y, 1))
                        break

    while soft_q:
        x, y, d = soft_q.popleft()
        if d >= 10:
            continue
        r, g, b, _ = px[x, y]
        mx = max(r, g, b)
        # Only soften faint dark outer glow (never eat into solid dark-navy outlines!)
        if mx <= 54:
            for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if 0 <= nx < W and 0 <= ny < H:
                    nidx = ny * W + nx
                    if not ext_bg[nidx] and nidx not in soft_dist:
                        nr, ng, nb, _ = px[nx, ny]
                        if max(nr, ng, nb) <= 58:
                            soft_dist[nidx] = d + 1
                            soft_q.append((nx, ny, d + 1))

    for idx, d in soft_dist.items():
        x = idx % W
        y = idx // W
        r, g, b, _ = px[x, y]
        mx = max(r, g, b)
        if mx <= 58:
            # Map brightness smoothly to alpha and un-premultiply slight glow color
            a = int(min(255, max(0, (mx - 12) * 255 / 46)))
            if a < 10:
                px[x, y] = (0, 0, 0, 0)
            else:
                boost = min(2.2, 255.0 / max(1, a))
                px[x, y] = (
                    min(255, int(r * boost * 0.85)),
                    min(255, int(g * boost * 0.95)),
                    min(255, int(b * boost * 0.95)),
                    a,
                )

    # Crop tightly to non-transparent bounding box with small padding
    bbox = im.getbbox()
    if bbox:
        pad = 12
        x0 = max(0, bbox[0] - pad)
        y0 = max(0, bbox[1] - pad)
        x1 = min(W, bbox[2] + pad)
        y1 = min(H, bbox[3] + pad)
        im = im.crop((x0, y0, x1, y1))
    return im


def load_font(size: int) -> ImageFont.FreeTypeFont:
    for p in (r"C:\Windows\Fonts\segoeuib.ttf", r"C:\Windows\Fonts\arialbd.ttf"):
        if Path(p).exists():
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def build_pic1(bg_src: Image.Image) -> Image.Image:
    """480x272 widescreen PSP XMB background splash."""
    pic1 = ImageOps.fit(bg_src.convert("RGB"), (480, 272), method=Image.Resampling.LANCZOS, centering=(0.45, 0.50))
    pic1 = ImageEnhance.Contrast(pic1).enhance(1.06)
    pic1 = ImageEnhance.Sharpness(pic1).enhance(1.12)
    return pic1


def build_pic0(logo: Image.Image) -> Image.Image:
    """310x180 transparent PSP XMB floating logo & tagline card (rendered at 160,82 on XMB)."""
    S = 2  # 2x supersampled for razor-sharp edges
    W, H = 310 * S, 180 * S
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))

    # Scale logo to sit cleanly in the right-biased upper area (over calm starry cosmic sky!)
    target_w = int(248 * S)
    scale = target_w / logo.width
    target_h = int(logo.height * scale)
    if target_h > int(134 * S):
        scale = int(134 * S) / logo.height
        target_w = int(logo.width * scale)
        target_h = int(logo.height * scale)

    logo_s = logo.resize((target_w, target_h), Image.Resampling.LANCZOS)

    # Soft dark drop-shadow behind logo for maximum pop over cosmic clouds
    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    lx = W - target_w - int(10 * S)
    ly = int(4 * S)
    alpha_mask = logo_s.split()[3]
    dark_sil = Image.new("RGBA", logo_s.size, (4, 8, 18, 185))
    shadow.paste(dark_sil, (lx + 3 * S, ly + 4 * S), alpha_mask)
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=5 * S))
    canvas = Image.alpha_composite(canvas, shadow)
    canvas.paste(logo_s, (lx, ly), logo_s)

    # Sleek translucent dark glass tagline pill underneath the logo (composited cleanly!)
    pill_w = int(236 * S)
    pill_h = int(25 * S)
    px0 = min(W - pill_w - int(6 * S), max(int(6 * S), lx + (target_w - pill_w) // 2))
    py0 = min(H - pill_h - int(4 * S), ly + target_h + int(6 * S))

    pill_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pill_layer)
    pd.rounded_rectangle(
        [px0, py0, px0 + pill_w, py0 + pill_h],
        radius=pill_h // 2,
        fill=(10, 20, 36, 215),
        outline=(85, 224, 218, 235),
        width=max(2, int(1.5 * S)),
    )
    canvas = Image.alpha_composite(canvas, pill_layer)

    gloss_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(gloss_layer)
    gd.rounded_rectangle(
        [px0 + 4 * S, py0 + 2 * S, px0 + pill_w - 4 * S, py0 + pill_h // 2],
        radius=pill_h // 4,
        fill=(255, 255, 255, 34),
    )
    canvas = Image.alpha_composite(canvas, gloss_layer)

    d = ImageDraw.Draw(canvas)
    tagline = "21 WORLDS  •  650 STAGES  •  154 MEDALS"
    font = load_font(int(9.6 * S))
    bbox = d.textbbox((0, 0), tagline, font=font)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    tx = px0 + (pill_w - tw) // 2
    ty = py0 + (pill_h - th) // 2 - bbox[1]
    d.text((tx + S, ty + S), tagline, font=font, fill=(4, 8, 16, 225))
    d.text((tx, ty), tagline, font=font, fill=(252, 236, 174, 255))

    return canvas.resize((310, 180), Image.Resampling.LANCZOS)


def build_icon0(bg_src: Image.Image, logo: Image.Image) -> Image.Image:
    """144x80 glossy retail PSP XMB game tile icon."""
    S = 4  # 4x supersampled -> ultra-sharp at 144x80!
    W, H = 144 * S, 80 * S

    # Zoomed dramatic sky-citadel crop as icon backdrop
    bg = ImageOps.fit(bg_src.convert("RGBA"), (W, H), method=Image.Resampling.LANCZOS, centering=(0.35, 0.42))
    # Subtle radial vignette so the golden-cyan logo pops unmistakably at small icon size
    vig = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    vd = ImageDraw.Draw(vig)
    vd.rectangle([0, 0, W, H], fill=(8, 16, 30, 95))
    bg = Image.alpha_composite(bg, vig)

    # Top PSP glossy glass arc highlight
    gloss = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(gloss)
    gd.ellipse([-W * 0.2, -H * 0.65, W * 1.2, H * 0.48], fill=(255, 255, 255, 42))
    bg = Image.alpha_composite(bg, gloss)

    # Center the Kid Maze Explorer logo boldly across the icon
    max_w = int(W * 0.88)
    max_h = int(H * 0.84)
    scale = min(max_w / logo.width, max_h / logo.height)
    lw, lh = int(logo.width * scale), int(logo.height * scale)
    logo_s = logo.resize((lw, lh), Image.Resampling.LANCZOS)
    lx = (W - lw) // 2
    ly = (H - lh) // 2

    # Crisp dark drop shadow behind logo
    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    dark_sil = Image.new("RGBA", logo_s.size, (4, 8, 18, 215))
    shadow.paste(dark_sil, (lx, ly + 2 * S), logo_s.split()[3])
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=3 * S))
    bg = Image.alpha_composite(bg, shadow)
    bg.paste(logo_s, (lx, ly), logo_s)

    # Rounded PSP tile alpha mask + crisp glowing cyan-gold dual border
    mask = Image.new("L", (W, H), 0)
    md = ImageDraw.Draw(mask)
    rad = 10 * S
    md.rounded_rectangle([1 * S, 1 * S, W - 1 * S, H - 1 * S], radius=rad, fill=255)

    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    out.paste(bg, (0, 0), mask)

    od = ImageDraw.Draw(out)
    od.rounded_rectangle([1 * S, 1 * S, W - 1 * S, H - 1 * S], radius=rad, outline=(96, 232, 224, 245), width=int(2.2 * S))
    od.rounded_rectangle([3 * S, 3 * S, W - 3 * S, H - 3 * S], radius=rad - 2 * S, outline=(255, 220, 110, 175), width=int(1.0 * S))

    return out.resize((144, 80), Image.Resampling.LANCZOS)


def main():
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    SHOTS_DIR.mkdir(parents=True, exist_ok=True)

    bg_src = Image.open(BG_SRC)
    logo = extract_logo_rgba(LOGO_SRC)

    logo_out = ASSETS_DIR / "logo_transparent.png"
    logo.save(logo_out, format="PNG", optimize=True)

    pic1 = build_pic1(bg_src)
    pic0 = build_pic0(logo)
    icon0 = build_icon0(bg_src, logo)

    pic1.save(ASSETS_DIR / "PIC1.PNG", format="PNG", optimize=True)
    pic0.save(ASSETS_DIR / "PIC0.PNG", format="PNG", optimize=True)
    icon0.save(ASSETS_DIR / "ICON0.PNG", format="PNG", optimize=True)

    # Render an exact 480x272 simulated Sony PSP XMB preview (PIC1 + PIC0 at 160,82 + ICON0 at 68,96)
    preview = pic1.convert("RGBA")
    preview.paste(pic0, (160, 82), pic0)
    # Simulate XMB focused game icon slot on the left
    preview.paste(icon0, (44, 96), icon0)
    preview.convert("RGB").save(SHOTS_DIR / "xmb_preview.png", format="PNG")

    for name in ("ICON0.PNG", "PIC0.PNG", "PIC1.PNG", "logo_transparent.png"):
        p = ASSETS_DIR / name
        im = Image.open(p)
        print(f"Wrote {p.name:22s} {im.size[0]}x{im.size[1]} ({im.mode}) - {p.stat().st_size:,} bytes")
    print(f"Wrote XMB preview: {SHOTS_DIR / 'xmb_preview.png'}")


if __name__ == "__main__":
    main()
