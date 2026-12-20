"""Prepare product photos for the premium storefront.

Usage:  python3 scripts/optimize_images.py <folder-with-product-pics> [--cutouts]

Writes   public/img/p/<slug>-<n>.webp       900px square product photo
         public/img/p/<slug>-<n>-sm.webp    480px version for cards
         public/img/p/<slug>-og.jpg         1200x630 social share image
         public/img/c/<category>.webp       category cover
         public/img/cut/<slug>.webp         transparent cut-out (--cutouts, studio photos only)
         data/photo-kinds.json              'studio' (clean white background) or 'scene'

Studio photos sit on the steel-grey backdrop with a multiply blend, so the white
disappears. Scene photos (workshop, shop floor) fill the whole square instead.
Requires: pip install pillow  (and  rembg onnxruntime  for --cutouts)
"""
import json, os, subprocess, sys
import numpy as np
from PIL import Image, ImageOps, ImageFilter

args = [a for a in sys.argv[1:] if not a.startswith('--')]
src = args[0] if args else 'product-pics'
want_cuts = '--cutouts' in sys.argv
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out_p, out_c, out_cut = (os.path.join(root, 'public/img', d) for d in ('p', 'c', 'cut'))
for d in (out_p, out_c, out_cut):
    os.makedirs(d, exist_ok=True)

data = json.loads(subprocess.check_output(
    ['node', '-e', "import('./data/products.mjs').then(m=>console.log(JSON.stringify({p:m.products,c:m.categories})))"], cwd=root))


def load(name):
    im = ImageOps.exif_transpose(Image.open(os.path.join(src, name))).convert('RGB')
    if name == 'Mixer 3.jpg':
        # this supplier photo has another seller's WhatsApp number across the top: crop it off
        w, h = im.size
        im = im.crop((0, int(h * .21), w, h))
    return im


def kind(im):
    a = np.asarray(im).astype(int)
    h, w, _ = a.shape
    b = max(3, int(min(h, w) * .02))
    border = np.concatenate([a[:b].reshape(-1, 3), a[-b:].reshape(-1, 3), a[:, :b].reshape(-1, 3), a[:, -b:].reshape(-1, 3)])
    return 'studio' if (border.min(axis=1) > 232).mean() >= .88 else 'scene'


def square(im, size, k):
    if k == 'studio':
        im = ImageOps.contain(im, (int(size * .94), int(size * .94)), Image.LANCZOS)
        bg = Image.new('RGB', (size, size), (255, 255, 255))
        bg.paste(im, ((size - im.width) // 2, (size - im.height) // 2))
        return bg
    ratio = im.width / im.height
    if .85 <= ratio <= 1.18:
        return ImageOps.fit(im, (size, size), Image.LANCZOS)
    bg = ImageOps.fit(im, (size, size), Image.LANCZOS).filter(ImageFilter.GaussianBlur(28))
    bg = Image.blend(bg, Image.new('RGB', (size, size), (30, 38, 33)), .25)
    fg = ImageOps.contain(im, (size, size), Image.LANCZOS)
    bg.paste(fg, ((size - fg.width) // 2, (size - fg.height) // 2))
    return bg


logo = Image.open(os.path.join(root, 'public/img/brand/logo.png')).convert('RGBA')
logo.thumbnail((300, 96))
kinds, n, cache = {}, 0, {}
for p in data['p']:
    for i, f in enumerate(p['photos'], 1):
        im = cache.setdefault(f, load(f))
        k = kind(im)
        kinds[f'{p["slug"]}-{i}'] = k
        square(im, 900, k).save(f"{out_p}/{p['slug']}-{i}.webp", quality=80, method=6)
        square(im, 480, k).save(f"{out_p}/{p['slug']}-{i}-sm.webp", quality=78, method=6)
        n += 1
    im = cache[p['photos'][0]]
    og = Image.new('RGB', (1200, 630), (255, 255, 255))
    fg = ImageOps.contain(im, (590, 590), Image.LANCZOS)
    og.paste(fg, (600 - fg.width // 2, 20))
    og.paste(logo, (40, 630 - logo.height - 28), logo)
    og.save(f"{out_p}/{p['slug']}-og.jpg", quality=84)
for c in data['c']:
    if not c.get('cover'):
        continue
    im = cache.setdefault(c['cover'], load(c['cover']))
    square(im, 640, kind(im)).save(f"{out_c}/{c['slug']}.webp", quality=78, method=6)
json.dump(kinds, open(os.path.join(root, 'data/photo-kinds.json'), 'w'), indent=1)
print('wrote', n, 'photos;', sum(v == 'studio' for v in kinds.values()), 'studio,', sum(v == 'scene' for v in kinds.values()), 'scene')

if want_cuts:
    from rembg import remove, new_session
    sess = new_session('isnet-general-use')
    done = set()
    for p in data['p']:
        f = p['photos'][0]
        if kinds[f'{p["slug"]}-1'] != 'studio' or f in done:
            continue
        done.add(f)
        cut = remove(cache[f], session=sess)
        cut = cut.crop(cut.getbbox())
        cut.thumbnail((900, 900), Image.LANCZOS)
        cut.save(f"{out_cut}/{p['slug']}.webp", quality=88, method=6)
    print('cut-outs:', len(done))
