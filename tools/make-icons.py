#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成扩展图标：蓝色圆角方块 + 白色麦克风
用法：python tools/make-icons.py
"""
import os

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(HERE), 'icons')

BLUE = (37, 99, 235, 255)
WHITE = (255, 255, 255, 255)
SS = 8  # 超采样倍数


def rounded(draw, box, radius, fill):
    try:
        draw.rounded_rectangle(box, radius=radius, fill=fill)
    except AttributeError:
        draw.rectangle(box, fill=fill)


def build(size):
    s = size * SS
    img = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    rounded(d, [0, 0, s - 1, s - 1], int(s * 0.23), BLUE)

    # 麦克风头（胶囊）
    w = int(s * 0.21)
    h = int(s * 0.30)
    x0 = (s - w) // 2
    y0 = int(s * 0.19)
    rounded(d, [x0, y0, x0 + w, y0 + h], w // 2, WHITE)

    # 拾音弧
    aw = int(s * 0.40)
    ah = int(s * 0.32)
    ax0 = (s - aw) // 2
    ay0 = y0 + int(s * 0.145)
    d.arc([ax0, ay0, ax0 + aw, ay0 + ah], start=15, end=165,
          fill=WHITE, width=max(2, int(s * 0.042)))

    # 支架
    sw = max(2, int(s * 0.040))
    d.rectangle([(s - sw) // 2, ay0 + ah - int(s * 0.02),
                 (s + sw) // 2, int(s * 0.785)], fill=WHITE)

    # 底座
    bw = int(s * 0.26)
    bh = max(2, int(s * 0.045))
    rounded(d, [(s - bw) // 2, int(s * 0.785), (s + bw) // 2, int(s * 0.785) + bh],
            bh // 2, WHITE)

    return img.resize((size, size), Image.LANCZOS)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for n in (16, 32, 48, 128):
        p = os.path.join(OUT, 'icon%d.png' % n)
        build(n).save(p, 'PNG')
        print('wrote', p, os.path.getsize(p), 'bytes')
