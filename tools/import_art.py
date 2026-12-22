# Copies the game's Fluent Emoji 3D sprites (MIT, Microsoft) into game/assets/sprites
# and draws the Lucky 7. The list comes from game/js/data.js (artList).
# Usage: python3 tools/import_art.py <path to a clone of microsoft/fluentui-emoji>
# Clone it small: git clone --filter=blob:none --no-checkout --depth 1 https://github.com/microsoft/fluentui-emoji
#   then: git sparse-checkout set --no-cone '/assets/*/3D/*' && git checkout
import json, os, subprocess, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops

SRC = sys.argv[1] if len(sys.argv) > 1 else '/tmp/art/fluent'
OUT = 'game/assets/sprites'
REEL = {'cherry', 'lemon', 'grapes', 'melon', 'bell', 'clover', 'gem', 'crown', 'wild', 'fire'}

def size_of(sid):
    if sid in REEL: return 224          # reel symbols, drawn big on win
    if sid.startswith('up_') or sid.startswith('ic_'): return 96
    return 176                          # loot and crates

picks = json.loads(subprocess.check_output(['node', 'tools/art_list.mjs']))
os.makedirs(OUT, exist_ok=True)
for old in os.listdir(OUT):
    if old.endswith('.png'): os.remove(os.path.join(OUT, old))
for sid, name in picks.items():
    folder = os.path.join(SRC, 'assets', name, '3D')
    png = [f for f in os.listdir(folder) if f.endswith('.png')][0]
    im = Image.open(os.path.join(folder, png)).convert('RGBA')
    n = size_of(sid)
    im.resize((n, n), Image.LANCZOS).save(os.path.join(OUT, sid + '.png'), optimize=True)

# The Lucky 7: a fat red 7 with a gold rim, made here (font: Luckiest Guy, Apache 2.0).
S = 448
font = ImageFont.truetype('game/assets/fonts/LuckiestGuy-Regular.ttf', 400)
def layer(stroke, fill):
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((S // 2 + 6, S // 2 + 34), '7', font=font, anchor='mm', fill=fill, stroke_width=stroke, stroke_fill=fill)
    return im
out = Image.new('RGBA', (S, S), (0, 0, 0, 0))
out.alpha_composite(layer(30, (122, 62, 0, 255)))        # dark gold edge
rim = layer(22, (255, 255, 255, 255))                    # gold rim with a vertical gradient
grad = Image.new('RGBA', (S, S))
gd = ImageDraw.Draw(grad)
for y in range(S):
    t = y / S
    gd.line([(0, y), (S, y)], fill=(255, int(236 - 96 * t), int(120 - 100 * t), 255))
out.alpha_composite(Image.composite(grad, Image.new('RGBA', (S, S), (0, 0, 0, 0)), rim.split()[3]))
out.alpha_composite(layer(6, (120, 0, 22, 255)))         # dark red edge
body = layer(0, (255, 255, 255, 255)).split()[3]
red = Image.new('RGBA', (S, S))
rd = ImageDraw.Draw(red)
for y in range(S):
    t = y / S
    rd.line([(0, y), (S, y)], fill=(int(255 - 60 * t), int(74 - 60 * t), int(86 - 50 * t), 255))
out.alpha_composite(Image.composite(red, Image.new('RGBA', (S, S), (0, 0, 0, 0)), body))
# gloss: the top of the 7, shifted, lighter
shine = ImageChops.subtract(body, ImageChops.offset(body, 10, 16))
shine = shine.filter(ImageFilter.GaussianBlur(3))
white = Image.new('RGBA', (S, S), (255, 255, 255, 0))
white.putalpha(shine.point(lambda v: int(v * 0.75)))
out.alpha_composite(white)
out = out.crop(out.getbbox())
side = max(out.size) + 16
sq = Image.new('RGBA', (side, side), (0, 0, 0, 0))
sq.alpha_composite(out, ((side - out.size[0]) // 2, (side - out.size[1]) // 2))
sq.resize((224, 224), Image.LANCZOS).save(os.path.join(OUT, 'seven.png'), optimize=True)
print(len(picks) + 1, 'sprites in', OUT)
