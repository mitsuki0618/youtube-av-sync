"""生成扩展图标：深色圆角底 + 上下两条错位的横条（画面 / 声音）。"""
import os
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "icons")
os.makedirs(OUT, exist_ok=True)

BG = (18, 20, 26, 255)
VIDEO = (98, 168, 255, 255)   # 蓝：画面
AUDIO = (255, 92, 92, 255)    # 红：声音

for size in (16, 32, 48, 128):
    s = 8  # 超采样
    S = size * s
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    radius = int(S * 0.22)
    d.rounded_rectangle([0, 0, S - 1, S - 1], radius=radius, fill=BG)

    bar_h = int(S * 0.13)
    gap = int(S * 0.115)
    left = int(S * 0.16)
    full = int(S * 0.68)
    shift = int(S * 0.14)
    top_y = int(S * 0.50 - gap / 2 - bar_h)
    bot_y = int(S * 0.50 + gap / 2)

    # 画面条：靠左
    d.rounded_rectangle([left, top_y, left + full, top_y + bar_h], radius=bar_h // 2, fill=VIDEO)
    # 声音条：向右错开
    d.rounded_rectangle(
        [left + shift, bot_y, left + full + shift, bot_y + bar_h],
        radius=bar_h // 2,
        fill=AUDIO,
    )

    img = img.resize((size, size), Image.LANCZOS)
    path = os.path.join(OUT, f"icon{size}.png")
    img.save(path)
    print("wrote", path, os.path.getsize(path), "bytes")
