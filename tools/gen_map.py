"""Emit src/mapdata.js — the starting farm.

Terrain (dirt paths, tilled plots, fences, the barn) is hand-placed from
measurements taken off Kenney's promo screenshot; the scattered decoration
(forest, rocks, logs, bushes, flowers) is lifted from the same screenshot by
tools/extract_decor.py, which greedily fits tilesheet sprites to the art.

Differences from the screenshot, per the brief:
  * no crops and no livestock — the player grows and raises their own
  * the cow pen's feed trough sits *inside* the pen instead of beside it
  * the sheep pen, cropped by the screenshot's bottom edge, is completed as a
    square using the width that is visible (9 posts wide -> 8x8 tiles)
"""
import json, os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "src", "mapdata.js")

W, H = 32, 23          # the screenshot covers cols 0..29, rows 0..16

dirt = set()           # decorative packed earth (light soil)
farm = {}              # tilled plot -> 'h' | 'v'
fence = set()

def rect(store, c0, r0, c1, r1, val=None):
    for r in range(r0, r1 + 1):
        for c in range(c0, c1 + 1):
            if val is None:
                store.add((c, r))
            else:
                store[(c, r)] = val

# ---------------------------------------------------------------- dirt ----
rect(dirt, 11, 5, 11, 7)          # yard west of the barn (where the hens are)
rect(dirt, 12, 6, 14, 7)          # yard under / in front of the barn
rect(dirt, 15, 3, 15, 5)          # track running up towards the cow pen
for c, r0, r1 in [(3, 10, 11), (4, 9, 12), (5, 9, 12),
                  (6, 9, 12), (7, 9, 12), (8, 9, 10)]:
    rect(dirt, c, r0, c, r1)      # sunflower clearing
rect(dirt, 22, 8, W - 1, 9)       # the long east path

# ------------------------------------------------------------ tilled -----
for r in (9, 10, 11):             # three short beds by the barn
    rect(farm, 11, r, 13, r, 'h')
for r in (8, 9, 10, 12, 13, 14):  # the two big four-wide fields
    rect(farm, 16, r, 19, r, 'h')
for c in (22, 24, 26, 28):        # long north-south rows in the east
    rect(farm, c, 11, c, 17, 'v')

# ------------------------------------------------------------- fences ----
def pen(c0, r0, c1, r1, gates=()):
    for c in range(c0, c1 + 1):
        fence.add((c, r0)); fence.add((c, r1))
    for r in range(r0, r1 + 1):
        fence.add((c0, r)); fence.add((c1, r))
    for g in gates:
        fence.discard(g)

COW = (16, 3, 20, 6)
SHEEP = (5, 13, 13, 21)           # square: the screenshot shows the full width
pen(*COW, gates=[(18, 6)])
pen(*SHEEP, gates=[(9, 21)])
for c0 in (22, 26):               # the four ornamental rails east of the fields
    for r in (7, 10):
        fence.add((c0, r)); fence.add((c0 + 1, r))

# ---------------------------------------------------------- structures ---
BARN = dict(col=12, row=2)        # roof rows 2-5, facade rows 5-6
props = [
    # 2-tile props: [kind, col, row]
    dict(kind='feedTrough', col=17, row=4),   # moved INSIDE the cow pen
    dict(kind='waterTrough', col=6, row=14),  # inside the sheep pen
]
singles = [
    dict(tile=85, col=11, row=3),   # barrel by the barn
    dict(tile=97, col=21, row=9),   # hay bale by the path
    dict(tile=76, col=9, row=11),   # crate
    dict(tile=76, col=12, row=12),  # crate
    dict(tile=89, col=15, row=6),   # boulder beside the barn
]

# --------------------------------------------------------- decoration ----
with open(os.path.join(HERE, "decor.json")) as f:
    decor = json.load(f)

# The fences and dirt paths in the screenshot are not in the tilesheet, so the
# sprite fitter approximates them with logs and boulders.  Throw away anything
# that landed on a structure — it is fitting artwork, not scenery.
def in_pen(c, r):
    for c0, r0, c1, r1 in (COW, SHEEP):
        if c0 <= c <= c1 and r0 <= r <= r1:
            return True
    return False

def on_structure(x, y):
    for dx, dy in ((4, 6), (11, 6), (8, 12)):
        c, r = (x + dx) // 16, (y + dy) // 16
        if (c, r) in fence or (c, r) in farm or in_pen(c, r):
            return True
        if BARN['col'] <= c <= BARN['col'] + 2 and BARN['row'] <= r <= BARN['row'] + 5:
            return True
        for p in props:
            if r == p['row'] and p['col'] <= c <= p['col'] + 1:
                return True
    return False

decor = [d for d in decor if not on_structure(d[1], d[2])]

# Extend the world past the screenshot's crop: mirror the forest fringe down
# the left edge and along the new bottom so the completed pen isn't in a void.
import hashlib
def rnd(*key):
    h = hashlib.md5(("|".join(map(str, key))).encode()).digest()
    return h[0] / 255.0

extra = []
for r in range(17, H):
    for c in range(0, 5):
        if rnd('fL', c, r) < 0.72:
            extra.append([27, c * 16 + int(rnd('x', c, r) * 9) - 4,
                          r * 16 + int(rnd('y', c, r) * 9) - 4])
for c in range(14, W):
    for r in range(20, H):
        if rnd('fB', c, r) < 0.34:
            extra.append([27, c * 16 + int(rnd('x2', c, r) * 9) - 4,
                          r * 16 + int(rnd('y2', c, r) * 9) - 4])
for c in range(W):                       # a few tufts / flowers on open grass
    for r in range(17, H):
        if 5 <= c <= 13 and 13 <= r <= 21:
            continue
        v = rnd('tuft', c, r)
        if v < 0.10:
            extra.append([80, c * 16 + 4, r * 16 + 5])
        elif v < 0.16:
            extra.append([-1, c * 16 + 4, r * 16 + 4])   # -1 => meadow flower

decor = [[t, x, y] for t, x, y in decor] + extra

js = f"""// GENERATED by tools/gen_map.py — do not edit by hand.
export const MAP = {{
  w: {W}, h: {H},
  barn: {json.dumps(BARN)},
  cowPen: {json.dumps(list(COW))},
  sheepPen: {json.dumps(list(SHEEP))},
  spawn: {{ col: 13, row: 8 }},
  dirt: {json.dumps(sorted([list(t) for t in dirt]))},
  farm: {json.dumps([[c, r, a] for (c, r), a in sorted(farm.items())])},
  fence: {json.dumps(sorted([list(t) for t in fence]))},
  props: {json.dumps(props)},
  singles: {json.dumps(singles)},
  decor: {json.dumps(decor)},
}};
"""
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, "w") as f:
    f.write(js)
print("wrote", OUT, "dirt", len(dirt), "farm", len(farm), "fence", len(fence),
      "decor", len(decor))
