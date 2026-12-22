# Copies the game's Fluent Emoji 3D sprites (MIT, Microsoft) into game/assets/sprites: the icons of the
# upgrades and the interface. The list comes from game/js/data.js (artList). Prizes are not sprites: they
# are 3D models (game/js/looks), and their pictures come from tools/prize_icons.mjs.
# Usage: python3 tools/import_art.py <path to a clone of microsoft/fluentui-emoji>
# Clone it small: git clone --filter=blob:none --no-checkout --depth 1 https://github.com/microsoft/fluentui-emoji
#   then: git sparse-checkout set --no-cone '/assets/*/3D/*' && git checkout
import json, os, subprocess, sys
from PIL import Image

SRC = sys.argv[1] if len(sys.argv) > 1 else '/tmp/art/fluent'
OUT = 'game/assets/sprites'

def size_of(sid):
    return 96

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
print(f'{len(picks)} sprites in {OUT}')
