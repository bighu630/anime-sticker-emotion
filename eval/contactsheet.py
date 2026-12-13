# -*- coding: utf-8 -*-
"""把批次表情包拼成带编号的 contact sheet。"""
import sys, glob, os
from PIL import Image, ImageDraw, ImageFont

CELL = 220          # 单格边长（含内边距）
COLS, ROWS = 8, 6
PAD = 4
BG = (17, 17, 17)

files = sorted(glob.glob("/tmp/sheet/*.png"))
files = [f for f in files if "047" not in f]  # 去掉占位空白帧
assert files, "没有输入帧"

sheet = Image.new("RGB", (COLS * CELL + PAD * (COLS + 1), ROWS * CELL + PAD * (ROWS + 1)), BG)
d = ImageDraw.Draw(sheet)
try:
    font = ImageFont.load_default(size=16)
except TypeError:
    font = ImageFont.load_default()

for i, f in enumerate(files[: COLS * ROWS]):
    r, c = divmod(i, COLS)
    x = PAD + c * (CELL + PAD)
    y = PAD + r * (CELL + PAD)
    im = Image.open(f).convert("RGB")
    im = im.resize((CELL, CELL), Image.LANCZOS)
    sheet.paste(im, (x, y))
    d.rectangle([x, y, x + 26, y + 18], fill=(0, 0, 0))
    d.text((x + 3, y + 1), str(i + 1), fill=(255, 255, 0), font=font)

out = sys.argv[1] if len(sys.argv) > 1 else "/tmp/contactsheet.png"
sheet.save(out, quality=92)
print(out, sheet.size, len(files))