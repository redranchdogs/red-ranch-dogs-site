"""White and cream only. Port of week3-whitley/edit-white.py and its tone helpers."""

import numpy as np
from PIL import Image, ImageFilter

LUMA = np.array([0.2126, 0.7152, 0.0722], np.float32)
SHADOW_BG, SHADOW_SUBJ = 0.05, 0.11
FACE_EXTRA = 0.09
MID_BASE = 0.10
CEIL = 0.955


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def box_mask(shape, box, soft=0.08):
    h, w = shape
    x0, y0, x1, y1 = box
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    xx /= w
    yy /= h
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    rx, ry = (x1 - x0) / 2 * 1.15, (y1 - y0) / 2 * 1.15
    d = np.sqrt(((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2)
    return 1 - smoothstep(0.75, 1.0 + soft * 6, d)


def subject_mask(a):
    h, w, _ = a.shape
    mx = a.max(2)
    mn = a.min(2)
    sat = (mx - mn) / (mx + 1e-6)
    warm = (
        (a[..., 0] >= a[..., 1]) & (a[..., 1] >= a[..., 2]) & (sat > 0.30) & (mx > 0.12)
    ).astype(np.float32)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    gauss = np.exp(-(((xx / w - 0.5) / 0.30) ** 2 + ((yy / h - 0.48) / 0.36) ** 2))
    m = np.clip(0.75 * warm * (0.35 + 0.65 * gauss) + 0.55 * gauss, 0, 1)
    img = Image.fromarray((m * 255).astype(np.uint8)).filter(
        ImageFilter.GaussianBlur(max(h, w) / 40)
    )
    return np.asarray(img, np.float32) / 255


def tone(a, subj, face, st):
    """Shadow fill + midtone lift on luma, hue kept by scaling RGB with the luma ratio."""
    Y = a @ LUMA
    shadow_shape = 6.75 * Y * (1 - Y) ** 2  # peak 1.0 at Y=1/3
    shadow = (
        st
        * (SHADOW_BG + (SHADOW_SUBJ - SHADOW_BG) * subj + FACE_EXTRA * face)
        * shadow_shape
    )
    bell = 4 * Y * (1 - Y)
    prot = 1 - smoothstep(0.80, 0.98, Y)
    mid = st * MID_BASE * (0.7 + 0.3 * subj + 0.35 * face) * bell * prot
    Yn = np.clip(Y + shadow + mid, 0, 1)
    ratio = (Yn + 1e-4) / (Y + 1e-4)
    mxc = a.max(2)
    extra = np.maximum(ratio - 1, 0)
    allowed = np.maximum(CEIL / (mxc + 1e-4) - 1, 0)  # reds/whites never clip
    p = 5.0
    soft = extra * allowed / ((extra**p + allowed**p) ** (1 / p) + 1e-6)
    gain = np.where(ratio >= 1, 1 + soft, ratio)
    return a * gain[..., None]


COAT_P95 = 0.920  # target p95 of white coat luma
GAIN_MIN, GAIN_MAX = 0.80, 1.10
WB_LIMIT = 0.045
WARM = (1.006, 1.0, 0.994)  # slight warm bias on the whites
CONTRAST = 0.10  # S-curve strength
LIFT = 0.40  # fraction of the v3 shadow/midtone lift strength (v3 solved ~1.0-2.0 on these)
SHOULDER = 0.86  # highlight roll-off start
CLAR_WIDE = 0.35  # form / shading (sigma 30 px)
CLAR_FINE = 0.45  # fur micro contrast (sigma 3 px)
CLAR_MID = 0.25  # (sigma 10)
FACE_LIFT = 0.025
BLACK = 0.004
VIBRANCE = 0.12
SAT_GLOBAL = 1.04
SHARPEN = (1.2, 60, 2)


def gblur(Y, sigma):
    h, w = Y.shape
    P = np.pad(Y, ((h // 4, h // 4), (w // 4, w // 4)), mode="reflect")
    H, W = P.shape
    fy = np.fft.fftfreq(H)[:, None]
    fx = np.fft.rfftfreq(W)[None, :]
    G = np.exp(-2 * (np.pi * sigma) ** 2 * (fy**2 + fx**2))
    o = np.fft.irfft2(np.fft.rfft2(P) * G, s=P.shape).astype(np.float32)
    return o[h // 4 : h // 4 + h, w // 4 : w // 4 + w]


def white_region(a):
    Y = a @ LUMA
    mx = a.max(2)
    mn = a.min(2)
    sat = (mx - mn) / (mx + 1e-6)
    return (Y > 0.55) & (sat < 0.22)


def puppy_zone(shape, face_box):
    """Ellipse-ish zone around the puppy: face box x-range widened, from the head top to ~0.95 of the frame height."""
    h, w = shape
    x0, y0, x1, _y1 = face_box
    cx = (x0 + x1) / 2
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    xx /= w
    yy /= h
    top = max(y0 - 0.02, 0)
    z = (
        smoothstep(top - 0.02, top + 0.02, yy)
        * (1 - smoothstep(0.93, 1.0, yy))
        * (1 - smoothstep(0.30, 0.42, np.abs(xx - cx)))
    )
    return z


def wb_whites(a):
    sel = white_region(a) & ((a @ LUMA) > 0.62)
    if sel.sum() < 3000:
        return a, (1, 1, 1)
    med = np.array([np.median(a[..., c][sel]) for c in range(3)], np.float32)
    g = med.mean() / (med + 1e-6)
    g = np.clip(g, 1 - WB_LIMIT, 1 + WB_LIMIT)
    g = g / g[1]
    g = g * np.array(WARM, np.float32)
    mx = a.max(2)
    mn = a.min(2)
    sat = (mx - mn) / (mx + 1e-6)
    w = np.clip(1 - sat / 0.35, 0, 1)[..., None]
    return np.clip(a * (1 + (g - 1) * w), 0, 1), tuple(float(x) for x in g)


def scurve(Y):
    s = Y * Y * (3 - 2 * np.clip(Y, 0, 1))
    t = (1 - CONTRAST) * Y + CONTRAST * s
    k = np.clip((t - SHOULDER) / (1 - SHOULDER), 0, None)
    sh = SHOULDER + (1 - SHOULDER) * 0.97 * (1 - np.exp(-k * 1.1)) / (1 - np.exp(-1.1))
    return np.where(t > SHOULDER, sh, t)


def enhance(img, face_box, rep=None, gain=None):
    a = np.asarray(img, np.float32) / 255
    a, wb = wb_whites(a)
    Y = a @ LUMA
    zone = puppy_zone(Y.shape, face_box)
    face = box_mask(Y.shape, face_box)
    wr = (
        white_region(a)
        & (zone > 0.5)
        & (np.arange(Y.shape[0])[:, None] < 0.80 * Y.shape[0])
    )
    if wr.sum() < 2000:
        wr = white_region(a) & (zone > 0.5)
    p95 = float(np.percentile(Y[wr], 95)) if wr.sum() > 500 else 0.9
    g = (
        float(np.clip(COAT_P95 / (p95 + 1e-6), GAIN_MIN, GAIN_MAX))
        if gain is None
        else gain
    )
    a = np.clip(a * g, 0, 1.4)
    subj = subject_mask(a)
    a = tone(np.clip(a, 0, 1), subj, face, LIFT)
    Y = a @ LUMA
    # local contrast on puppy, before the curve so the curve shapes the result
    zs = np.clip(0.30 + 0.70 * zone, 0, 1)
    wide = Y - gblur(Y, 30)
    mid = Y - gblur(Y, 10)
    fine = Y - gblur(Y, 3)
    bright = smoothstep(0.35, 0.65, Y)  # detail help on the whites
    Yd = Y + zs * (
        CLAR_WIDE * wide
        + CLAR_MID * mid * 0.6
        + CLAR_FINE * fine * (0.5 + 0.5 * bright)
    )
    Yd = Yd + FACE_LIFT * face * 4 * Yd * (1 - Yd)
    Yt = scurve(np.clip(Yd, 0, 1.4))
    Yt = np.clip((Yt - BLACK) / (1 - BLACK), 0, 1)
    ratio = (Yt + 1e-4) / (Y + 1e-4)
    o = a * ratio[..., None]
    # keep channels in range: where a channel exceeds 0.985 desaturate toward luma (no hue shift on whites)
    mxc = o.max(2)
    knee = 0.88  # soft knee on the brightest channel (pink/white bows, white fur)
    mk = np.where(mxc > knee, knee + 0.075 * np.tanh((mxc - knee) / 0.075), mxc)
    o = o * (mk / (mxc + 1e-6))[..., None]
    # vibrance on low-sat colours
    mx = o.max(2)
    mn = o.min(2)
    S = (mx - mn) / (mx + 1e-6)
    vw = smoothstep(0.12, 0.30, S)  # vibrance never touches the whites
    S2 = np.clip(
        S * (1 + (SAT_GLOBAL - 1) * vw) * (1 + VIBRANCE * vw * (1 - S) ** 2), 0, 0.95
    )
    t = (o - mn[..., None]) / ((mx - mn)[..., None] + 1e-6)
    mn2 = mx * (1 - S2)
    o = mn2[..., None] + t * (mx - mn2)[..., None]
    if rep is not None:
        rep.update(gain=g, wb=wb, p95_in=p95, wr=wr)
    return np.clip(o, 0, 1)


def grade(crop, face):
    report = {}
    result = enhance(crop, face, report)
    # Settle the finished coat's p95 using the original white region (edit-all.py).
    region = report["wr"]
    if not region.any():
        raise ValueError("No white region found. Verify coat and crop.")
    for _ in range(3):
        value = float(np.percentile((result @ LUMA)[region], 95))
        if abs(value - COAT_P95) < 0.006:
            break
        gain = report["gain"] * (COAT_P95 / value) ** 0.9
        result = enhance(crop, face, report, gain=gain)
    return result
