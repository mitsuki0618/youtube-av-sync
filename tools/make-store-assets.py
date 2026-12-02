"""合成 Chrome 应用商店素材（1280x800 截图 / 440x280 小型宣传图 / 1400x560 顶部宣传图）。

输入：tools/store/raw-*.png（由 capture-shots.mjs 用真实扩展界面 2x 截取）
输出：store/ 目录
"""
import os
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
RAW = os.path.join(HERE, "store")
OUT = os.path.join(ROOT, "store")
FONT_R = "C:/Windows/Fonts/msyh.ttc"
FONT_B = "C:/Windows/Fonts/msyhbd.ttc"
FONT_MONO = "C:/Windows/Fonts/CascadiaMono.ttf"
if not os.path.exists(FONT_MONO):
    FONT_MONO = "C:/Windows/Fonts/consola.ttf"

BG_TOP = (11, 13, 16)
BG_BOT = (23, 29, 38)
TEXT = (237, 241, 247)
DIM = (152, 162, 176)
BLUE = (90, 162, 255)
RED = (255, 92, 92)
AMBER = (255, 198, 92)

os.makedirs(OUT, exist_ok=True)


def font(path, size):
    return ImageFont.truetype(path, size)


def vgradient(size, top, bottom):
    w, h = size
    img = Image.new("RGB", (1, h))
    d = ImageDraw.Draw(img)
    for y in range(h):
        t = y / max(1, h - 1)
        d.point((0, y), tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3)))
    return img.resize((w, h), Image.BILINEAR)


def glow(base, center, radius, color, strength=70):
    layer = Image.new("RGBA", base.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    x, y = center
    d.ellipse([x - radius, y - radius, x + radius, y + radius], fill=color + (strength,))
    layer = layer.filter(ImageFilter.GaussianBlur(radius / 2.2))
    base.alpha_composite(layer) if base.mode == "RGBA" else base.paste(
        Image.alpha_composite(base.convert("RGBA"), layer).convert("RGB"), (0, 0))


def rounded(img, radius):
    mask = Image.new("L", img.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, img.size[0] - 1, img.size[1] - 1], radius=radius, fill=255)
    out = img.convert("RGBA")
    out.putalpha(mask)
    return out


def paste_panel(canvas, path, box_wh, pos, radius=16, border=(255, 255, 255, 26)):
    """把面板截图缩放后带圆角、边框和阴影贴到画布上"""
    src = Image.open(path).convert("RGB")
    w, h = box_wh
    scaled = src.resize((w, h), Image.LANCZOS)
    card = rounded(scaled, radius)
    # 阴影
    sh = Image.new("RGBA", (w + 120, h + 120), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle([60, 60, 60 + w, 60 + h], radius=radius, fill=(0, 0, 0, 150))
    sh = sh.filter(ImageFilter.GaussianBlur(26))
    canvas.alpha_composite(sh, (pos[0] - 60, pos[1] - 40))
    canvas.alpha_composite(card, pos)
    dr = ImageDraw.Draw(canvas)
    dr.rounded_rectangle([pos[0], pos[1], pos[0] + w, pos[1] + h], radius=radius, outline=border, width=1)
    return canvas


def wrap(draw, text, font_obj, max_w):
    """有空格按单词折行（英文），没空格按字符折行（中文）"""
    lines = []
    for para in text.split("\n"):
        if " " in para:
            cur = ""
            for word in para.split(" "):
                trial = word if not cur else cur + " " + word
                if draw.textlength(trial, font=font_obj) <= max_w:
                    cur = trial
                else:
                    if cur:
                        lines.append(cur)
                    cur = word
            if cur:
                lines.append(cur)
        else:
            cur = ""
            for ch in para:
                if draw.textlength(cur + ch, font=font_obj) <= max_w:
                    cur += ch
                else:
                    lines.append(cur)
                    cur = ch
            if cur:
                lines.append(cur)
    return lines


def bullet(draw, x, y, color, text, f, gap=26):
    r = 5
    draw.ellipse([x, y + 9, x + 2 * r, y + 9 + 2 * r], fill=color)
    draw.text((x + gap, y), text, font=f, fill=(214, 221, 231))
    return y


def base_canvas(w, h, glow_pos=None, glow_color=BLUE):
    bg = vgradient((w, h), BG_TOP, BG_BOT).convert("RGBA")
    if glow_pos:
        glow(bg, glow_pos, int(w * 0.42), glow_color, 46)
    # 细网格
    grid = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grid)
    for x in range(0, w, 48):
        gd.line([(x, 0), (x, h)], fill=(255, 255, 255, 6))
    for y in range(0, h, 48):
        gd.line([(0, y), (w, y)], fill=(255, 255, 255, 6))
    bg.alpha_composite(grid)
    return bg


def kbd(draw, x, y, label, f, w=None, h=34):
    tw = draw.textlength(label, font=f)
    w = w or int(tw + 28)
    draw.rounded_rectangle([x, y, x + w, y + h], radius=8, fill=(30, 37, 47), outline=(64, 74, 88), width=1)
    draw.text((x + (w - tw) / 2, y + (h - f.size) / 2 - 3), label, font=f, fill=TEXT)
    return x + w


# ------------------------------------------------------------------ 1. 主图（中/英）
HERO_TEXT = {
    "zh": {
        "eyebrow": "CHROME 扩展  ·  YOUTUBE",
        "title1": "声音和画面，",
        "title2": "自己对齐到毫秒",
        "sub": "有些视频画面先出、声音后到。装上它，在播放器右上角直接拖，边看边调，不用换播放器也不用下载。",
        "bullets": [(BLUE, "支持 ±2000 ms，10 ms 级微调"),
                  (RED, "两个方向：延后声音 / 延后画面"),
                  (AMBER, "按视频记忆 · 快捷键 · 一键归零")],
        "foot": "实测：设定 200 ms，测得 200 ms（自动化量测）",
        "raw": "zh-raw-panel-neg.png",
        "out": "screenshot-1-1280x800.png",
    },
    "en": {
        "eyebrow": "CHROME EXTENSION  ·  YOUTUBE",
        "title1": "Line the sound up",
        "title2": "with the picture",
        "sub": "Some videos play with the picture ahead of the sound. Drag the panel in the player and tune by ear — no extra player, no downloads.",
        "bullets": [(BLUE, "±2000 ms range, 10 ms steps"),
                  (RED, "Two engines: delay audio or delay picture"),
                  (AMBER, "Per-video memory · hotkeys · one-click reset")],
        "foot": "Verified: set 200 ms, measured 200 ms (automated)",
        "raw": "en-raw-panel-neg.png",
        "out": "screenshot-4-1280x800-en.png",
    },
}


def hero(lang):
    c = HERO_TEXT[lang]
    W, H = 1280, 800
    canvas = base_canvas(W, H, glow_pos=(1000, 220), glow_color=BLUE)
    d = ImageDraw.Draw(canvas)

    f_eyebrow = font(FONT_B, 19)
    f_title = font(FONT_B, 58 if lang == "zh" else 52)
    f_sub = font(FONT_R, 22 if lang == "zh" else 21)
    f_bullet = font(FONT_R, 21 if lang == "zh" else 19)
    f_small = font(FONT_R, 17)

    d.text((72, 74), c["eyebrow"], font=f_eyebrow, fill=(120, 132, 148))
    d.text((70, 112), c["title1"], font=f_title, fill=TEXT)
    d.text((70, 182), c["title2"], font=f_title, fill=TEXT)

    y = 274
    for line in wrap(d, c["sub"], f_sub, 520):
        d.text((72, y), line, font=f_sub, fill=DIM)
        y += 34

    y = 400 if lang == "en" else 396
    for color, text in c["bullets"]:
        bullet(d, 74, y, color, text, f_bullet)
        y += 46

    paste_panel(canvas, os.path.join(RAW, c["raw"]), (544, 624), (664, 96))
    d.text((76, 742), c["foot"], font=f_small, fill=(107, 118, 133))

    canvas.convert("RGB").save(os.path.join(OUT, c["out"]))
    print("hero", lang, "ok")


# ------------------------------------------------------------------ 2. 两个方向
def shot2():
    W, H = 1280, 800
    c = base_canvas(W, H, glow_pos=(320, 420), glow_color=BLUE)
    d = ImageDraw.Draw(c)

    f_title = font(FONT_B, 46)
    f_sub = font(FONT_R, 20)
    f_label = font(FONT_B, 24)
    f_tiny = font(FONT_R, 17)

    d.text((72, 62), "两个方向都能调", font=f_title, fill=TEXT)
    for i, line in enumerate(["Web Audio 只能把声音往后推，所以负偏移走的是「延迟画面」这条路。",
                              "两条引擎自动切换，你只管拖滑块。"]):
        d.text((74, 128 + i * 30), line, font=f_sub, fill=DIM)

    pw, ph = (404, 464)
    paste_panel(c, os.path.join(RAW, "zh-raw-panel-neg.png"), (pw, ph), (74, 268))
    paste_panel(c, os.path.join(RAW, "zh-raw-panel-pos.png"), (pw, ph), (702, 268))

    d.text((74, 214), "−  声音更早（画面后移）", font=f_label, fill=BLUE)
    d.text((702, 214), "+  声音更晚（画面不动）", font=f_label, fill=AMBER)

    d.text((74, 752), "负偏移 → captureStream 逐帧延迟画面，原视频继续出声", font=f_tiny, fill=(120, 132, 148))
    d.text((702, 752), "正偏移 → DelayNode 延迟音频，零画质损失", font=f_tiny, fill=(120, 132, 148))

    d.line([(622, 500), (664, 500)], fill=(70, 80, 94), width=2)
    d.polygon([(664, 494), (676, 500), (664, 506)], fill=(70, 80, 94))
    d.polygon([(622, 494), (610, 500), (622, 506)], fill=(70, 80, 94))

    c.convert("RGB").save(os.path.join(OUT, "screenshot-2-1280x800.png"))
    print("shot2 ok")


# ------------------------------------------------------------------ 3. 快捷键 / popup
def shot3():
    W, H = 1280, 800
    c = base_canvas(W, H, glow_pos=(980, 300), glow_color=AMBER)
    d = ImageDraw.Draw(c)

    f_title = font(FONT_B, 46)
    f_sub = font(FONT_R, 20)
    f_k = font(FONT_MONO, 18)
    f_desc = font(FONT_R, 20)
    f_small = font(FONT_R, 17)

    d.text((72, 62), "键盘微调 · 逐个视频记忆", font=f_title, fill=TEXT)
    d.text((74, 128), "看着画面按两下就对齐，关掉网页下次回来还是这个偏移。", font=f_sub, fill=DIM)

    paste_panel(c, os.path.join(RAW, "zh-raw-popup.png"), (402, 335), (74, 240), radius=14)

    rows = [
        ("Alt + [", "声音更早（画面后移）"),
        ("Alt + ]", "声音更晚（画面不动）"),
        ("Alt + \\", "偏移归零"),
        ("Alt + Shift + ,  .", "全局生效（焦点不在网页也行）"),
        ("Alt + Shift + P", "显示 / 隐藏面板"),
    ]
    y = 232
    for keys, desc in rows:
        x = 560
        for part in keys.split(" + "):
            x = kbd(d, x, y, part, f_k)
            if part != keys.split(" + ")[-1]:
                d.text((x + 9, y + 5), "+", font=f_desc, fill=(110, 120, 134))
                x += 30
        d.text((560, y + 48), desc, font=f_desc, fill=(206, 214, 226))
        y += 106

    d.text((74, 744), "偏移按 videoId 保存在本地（chrome.storage.local），不上传任何数据。", font=f_small, fill=(107, 118, 133))

    c.convert("RGB").save(os.path.join(OUT, "screenshot-3-1280x800.png"))
    print("shot3 ok")


# ------------------------------------------------------------------ 小型宣传图
def tile():
    W, H = 440, 280
    c = base_canvas(W, H, glow_pos=(110, 90), glow_color=BLUE)
    d = ImageDraw.Draw(c)
    icon = Image.open(os.path.join(ROOT, "icons", "icon128.png")).convert("RGBA").resize((96, 96), Image.LANCZOS)
    c.alpha_composite(icon, (34, 92))
    d.text((146, 96), "声画同步", font=font(FONT_B, 30), fill=TEXT)
    d.text((146, 138), "YouTube 画面先出声音后到？", font=font(FONT_R, 15), fill=DIM)
    d.text((146, 160), "拖一下，对齐到毫秒", font=font(FONT_R, 15), fill=DIM)
    c.convert("RGB").save(os.path.join(OUT, "tile-440x280.png"))
    print("tile ok")


# ------------------------------------------------------------------ 顶部宣传图
def marquee():
    W, H = 1400, 560
    c = base_canvas(W, H, glow_pos=(300, 280), glow_color=BLUE)
    d = ImageDraw.Draw(c)
    icon = Image.open(os.path.join(ROOT, "icons", "icon128.png")).convert("RGBA").resize((150, 150), Image.LANCZOS)
    c.alpha_composite(icon, (110, 200))
    d.text((300, 206), "YouTube 声画同步微调", font=font(FONT_B, 60), fill=TEXT)
    d.text((302, 292), "声音更早 / 更晚，10 ms 级微调，按视频记忆", font=font(FONT_R, 26), fill=DIM)
    d.text((302, 336), "两条引擎自动切换 · 不采集任何数据", font=font(FONT_R, 26), fill=(110, 122, 138))
    paste_panel(c, os.path.join(RAW, "zh-raw-panel-neg.png"), (380, 436), (940, 62))
    c.convert("RGB").save(os.path.join(OUT, "marquee-1400x560.png"))
    print("marquee ok")


if __name__ == "__main__":
    hero("zh"); hero("en"); shot2(); shot3(); tile(); marquee()
    src = os.path.join(ROOT, "icons", "icon128.png")
    Image.open(src).convert("RGB").save(os.path.join(OUT, "icon-128.png"))
    print("done ->", OUT)
