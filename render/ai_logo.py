import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage

FB = '/usr/share/fonts/opentype/inter/InterDisplay-Black.otf'
FM = '/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf'
BLUE = (31, 72, 168); YEL = (255, 198, 26); NAVY = (20, 49, 122); WHITE = (255, 255, 255)

# logo kalıbı: (arka plan, yazı) ; quad: TL TR BR BL (614x409 ekran görüntüsü koordinatı)
LOGO = {
 'panel':    ('y', [(52, 86), (205, 80), (205, 146), (52, 150)], 'kurye · lojistik'),
 'panelxl':  ('y', [(48, 88), (270, 76), (270, 170), (48, 174)], 'kurye · lojistik'),
 'kamyonet': ('b', [(70, 92), (290, 68), (290, 200), (70, 205)], 'kamyonet'),
 'frigo':    ('b', [(70, 92), (280, 64), (280, 205), (70, 212)], 'soğuk zincir'),
 'kamyon6':  ('b', [(80, 104), (300, 72), (300, 210), (80, 216)], '6 teker'),
 'kamyon8':  ('b', [(62, 106), (322, 70), (322, 210), (62, 216)], '8 teker'),
 'kamyon10': ('b', [(58, 98), (318, 58), (318, 208), (58, 214)], '10 teker'),
 'kirkayak': ('b', [(58, 118), (348, 72), (348, 206), (58, 212)], 'kırkayak'),
 'tir':      ('b', [(62, 134), (318, 92), (318, 206), (62, 210)], 'Türkiye geneli'),
 'motor':    ('b', [(118, 58), (220, 60), (218, 112), (118, 108)], None),
 'bisiklet': ('b', [(72, 58), (178, 62), (178, 120), (72, 116)], None),
 'yaya':     ('b', [(210, 102), (276, 98), (276, 150), (210, 152)], None),
}

def logo_img(kind, sub, W=900, H=None):
    H = H or (380 if sub else 330)
    bg, fg = (YEL, NAVY) if kind == 'y' else (BLUE, WHITE)
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, W - 1, H - 1], radius=int(H * .12), fill=bg + (255,))
    f = ImageFont.truetype(FB, int(H * (.56 if sub else .66)))
    tb = d.textbbox((0, 0), 'KAPI', font=f); tw, th = tb[2] - tb[0], tb[3] - tb[1]
    ty = (H * (.40 if sub else .5)) - th / 2 - tb[1]
    d.text(((W - tw) / 2 - tb[0], ty), 'KAPI', font=f, fill=fg + (255,))
    if sub:
        fs = ImageFont.truetype(FM, int(H * .15)); sb = d.textbbox((0, 0), sub, font=fs)
        d.text(((W - (sb[2] - sb[0])) / 2 - sb[0], H * .74), sub, font=fs, fill=fg + (235,))
    return im

def fit_quad(q, aspect):
    # quad içinde logo oranını korumak için yatay/dikey kenar boşluğu ekle (merkezden küçült)
    (x0, y0), (x1, y1), (x2, y2), (x3, y3) = q
    w = ((x1 - x0) + (x2 - x3)) / 2; h = ((y3 - y0) + (y2 - y1)) / 2
    if w / h > aspect: s_w, s_h = (h * aspect) / w, 1
    else: s_w, s_h = 1, (w / aspect) / h
    s_w *= .9; s_h *= .9
    cx = sum(p[0] for p in q) / 4; cy = sum(p[1] for p in q) / 4
    # bilineer: kenarları merkez etrafında ölçekle
    def lerp(a, b, t): return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
    u0, u1 = .5 - s_w / 2, .5 + s_w / 2; v0, v1 = .5 - s_h / 2, .5 + s_h / 2
    def pt(u, v):
        top = lerp(q[0], q[1], u); bot = lerp(q[3], q[2], u); return lerp(top, bot, v)
    return [pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1)]

def coeffs(dst, src):
    A = []; B = []
    for (x, y), (u, v) in zip(dst, src):
        A += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]; B += [u, v]
    return np.linalg.solve(np.array(A, float), np.array(B, float)).tolist()

def put_logo(im, k, S):
    kind, q, sub = LOGO[k]; L = logo_img(kind, sub)
    q = [(x * S, y * S) for x, y in fit_quad(q, L.width / L.height)]
    c = coeffs(q, [(0, 0), (L.width, 0), (L.width, L.height), (0, L.height)])
    w = L.transform(im.size, Image.PERSPECTIVE, c, Image.BICUBIC)
    # alttaki yüzeyin ışığını logoya hafifçe uygula
    base = np.asarray(im.convert('L'), float) / 255
    a = np.asarray(w, float); m = a[..., 3:] / 255
    lum = np.clip(base / max(np.percentile(base[m[..., 0] > .5], 70), .1), .82, 1.05)[..., None] if (m > .5).any() else 1
    a[..., :3] = np.clip(a[..., :3] * lum, 0, 255)
    out = np.asarray(im, float).copy(); out[..., :3] = out[..., :3] * (1 - m) + a[..., :3] * m; out[..., 3] = np.maximum(out[..., 3], m[..., 0] * 255)
    return Image.fromarray(out.astype('uint8'), 'RGBA')

def cutout(im, k=''):
    a = np.asarray(im.convert('RGB'), float); mn = a.min(2); mx = a.max(2); sat = mx - mn
    lab, _ = ndimage.label((mn >= 226) & (sat <= 14))
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(border))
    # gölge: zemine bağlı, renksiz, açık gri pikseller
    lab2, _ = ndimage.label((mn >= 165) & (sat <= 16))
    keep = set(np.unique(lab2[bg])) - {0}
    low = np.zeros_like(bg); low[int(bg.shape[0] * .70):] = True
    bg = bg | (np.isin(lab2, list(keep)) & low)
    if k != 'frigo':  # kafes, jant içi gibi kapalı beyaz boşluklar
        lab3, n3 = ndimage.label((mn >= 243) & (sat <= 8))
        if n3:
            sz = ndimage.sum(np.ones_like(mn), lab3, range(1, n3 + 1))
            big = [i + 1 for i, v in enumerate(sz) if v > 25]
            bg = bg | np.isin(lab3, big)
    # kenar saçağı: zemine komşu açık pikseller
    ring = ndimage.binary_dilation(bg, iterations=1) & ~bg & (mn > 200)
    bg = bg | ring
    alpha = np.ones(mn.shape)
    sh = np.clip((246 - mn) / 160, 0, .5)
    alpha[bg] = sh[bg]
    rgb = a.copy(); rgb[bg] = 40
    # kenarı yumuşat
    al = Image.fromarray((alpha * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(.6))
    o = Image.fromarray(rgb.astype('uint8'), 'RGB').convert('RGBA'); o.putalpha(al)
    return o

def finish(o, W=480, H=280):
    al = np.asarray(o)[..., 3]; ys, xs = np.where(al > 40)
    o = o.crop((max(xs.min() - 6, 0), max(ys.min() - 6, 0), min(xs.max() + 7, o.width), min(ys.max() + 7, o.height)))
    s = min((W - 16) / o.width, (H - 12) / o.height); o = o.resize((round(o.width * s), round(o.height * s)), Image.LANCZOS)
    c = Image.new('RGBA', (W, H), (0, 0, 0, 0)); c.alpha_composite(o, ((W - o.width) // 2, H - 6 - o.height)); return c

if __name__ == '__main__':
    import sys
    keys = sys.argv[1:] or ['yaya', 'bisiklet', 'motor', 'oto', 'minivan', 'panel', 'panelxl', 'kamyonet', 'frigo', 'kamyon6', 'kamyon8', 'kamyon10', 'kirkayak', 'tir', 'forklift', 'kepce']
    for k in keys:
        im = Image.open('src_%s.png' % k).convert('RGBA'); S = im.width / 614
        im = cutout(im, k)
        if k in LOGO: im = put_logo(im, k, S)
        o = finish(im); o.save('out_%s.webp' % k, quality=88, method=6); o.save('out_%s.png' % k)
    print('ok', len(keys))
