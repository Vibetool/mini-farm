"""Generate assets/extras.png: fence pieces + meadow flower.

The Kenney "Tiny Farm" tilesheet (132 tiles) does not ship the wooden fence or
the small meadow flower that appear in Kenney's own promo screenshot, so those
two sprites are lifted pixel-exactly out of the (CC0) promo art and stored in a
small companion sheet.  Layout of extras.png (16x16 cells):

    0,0 fenceH   1,0 fenceV   2,0 postH   3,0 postV
    0,1 cornTL   1,1 cornTR   2,1 cornBL  3,1 cornBR
    4,0 flower
"""
from PIL import Image
import numpy as np, os

HERE = os.path.dirname(os.path.abspath(__file__))
TARGET = os.path.join(HERE, "promo_native.png")
OUT = os.path.join(HERE, "..", "assets", "extras.png")
GRASS = (132, 198, 105)

src = Image.open(TARGET).convert("RGB")
A = np.asarray(src)

def cut(x, y, w=16, h=16, flip=False):
    """Crop a sprite and knock out the flat grass background."""
    im = src.crop((x, y, x + w, y + h)).convert("RGBA")
    a = np.asarray(im).copy()
    bg = (np.abs(a[:, :, :3].astype(int) - np.array(GRASS)).sum(axis=2) == 0)
    a[bg] = (0, 0, 0, 0)
    im = Image.fromarray(a)
    return im.transpose(Image.FLIP_LEFT_RIGHT) if flip else im

fenceH = cut(272, 48)          # post at left + rail across  (cow pen top edge)
fenceV = cut(320, 64)          # vertical rail               (cow pen right edge)
cornTR = cut(320, 48)
cornBR = cut(320, 96)
cornTL = cut(320, 48, flip=True)
cornBL = cut(320, 96, flip=True)

# lone posts, used to close the open end of a run
postH = fenceH.copy(); pa = np.asarray(postH).copy(); pa[:, 10:] = (0,0,0,0); postH = Image.fromarray(pa)
postV = fenceV.copy(); pv = np.asarray(postV).copy(); pv[11:, :] = (0,0,0,0); postV = Image.fromarray(pv)

# meadow flower: locate an isolated blossom by its unique gold
gold = (np.abs(A.astype(int) - np.array([253,190,83])).sum(axis=2) < 12)
ys, xs = np.nonzero(gold)
fx, fy = None, None
for y, x in zip(ys, xs):
    win = gold[max(0,y-6):y+7, max(0,x-6):x+7]
    if win.sum() >= 8 and 40 < y < 200:
        fx, fy = x - 3, y - 3
        break
flower = cut(fx - 1, fy - 1, 9, 9)

sheet = Image.new("RGBA", (16 * 5, 16 * 2), (0, 0, 0, 0))
for i, im in enumerate([fenceH, fenceV, postH, postV]):
    sheet.paste(im, (i * 16, 0))
for i, im in enumerate([cornTL, cornTR, cornBL, cornBR]):
    sheet.paste(im, (i * 16, 16))
sheet.paste(flower, (4 * 16 + 3, 3))
sheet.save(OUT)
print("wrote", OUT, sheet.size, "flower from", (fx, fy))
