"""Weekly 4:5 crop, approved global red grade and website JPEG encoder."""

import io
import subprocess

import cream
import numpy as np
from PIL import Image, ImageCms, ImageFilter, ImageOps

OUT_W, OUT_H = 1120, 1400
MAX_BYTES = 400 * 1024
TARGET_BYTES = 240 * 1024
Q_MAX, Q_MIN = 92, 74

GAMMA = 0.82
SAT = 1.12


def grade_red(c):
    """edit-red-global.py, applied to the entire crop. No segmentation."""
    a = np.asarray(c, np.float32) / 255
    L = cream.LUMA
    y = a @ L
    o = a * (np.clip(y, 1e-4, 1) ** GAMMA / np.maximum(y, 1e-4))[..., None]
    y3 = (o @ L)[..., None]
    o = y3 + (o - y3) * SAT
    m = o.max(2, keepdims=True)
    return np.clip(
        np.where(
            m > 1, y3 + (o - y3) * np.minimum(1, (1 - y3) / np.maximum(m - y3, 1e-4)), o
        ),
        0,
        1,
    )


def to_srgb_jpeg(pixels, path, sharpen):
    im = Image.fromarray((pixels * 255 + 0.5).astype(np.uint8))
    ycc = im.convert("YCbCr")
    y, cb, cr = ycc.split()  # luma-only sharpening
    y = y.filter(
        ImageFilter.UnsharpMask(
            radius=sharpen[0], percent=sharpen[1], threshold=sharpen[2]
        )
    )
    im = Image.merge("YCbCr", (y, cb, cr)).convert("RGB")
    icc = ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB")).tobytes()
    best = None
    for q in range(Q_MAX, Q_MIN - 1, -2):
        buf = io.BytesIO()
        im.save(buf, "JPEG", quality=q, subsampling=0, optimize=True, icc_profile=icc)
        best = (q, buf.getvalue())
        if len(best[1]) <= TARGET_BYTES:
            break
    if len(best[1]) >= MAX_BYTES:
        raise ValueError("JPEG exceeds 400 KiB")
    with open(path, "wb") as f:
        f.write(best[1])
    return best[0], len(best[1])


def edit(src, dst, coat, settings):
    """Crop coordinates are fractions of the upright original, including the face box."""
    with Image.open(src) as raw:
        im = ImageOps.exif_transpose(raw).convert("RGB")
    w, h = im.size
    width = settings.get("width", 1.0)
    cx = settings.get("cx", 0.5)
    y0 = settings.get("y0", max(0, (1 - width * w * 1.25 / h) / 2))
    if not (0 < width <= 1 and 0 <= cx <= 1 and 0 <= y0 <= 1):
        raise ValueError("Invalid crop")
    cw = min(width * w, h * 0.8)
    ch = cw * 1.25
    left = min(max(cx * w - cw / 2, 0), w - cw)
    top = min(y0 * h, h - ch)
    box = tuple(map(round, (left, top, left + cw, top + ch)))
    if box[0] >= box[2] or box[1] >= box[3]:
        raise ValueError("Empty crop")
    crop = im.crop(box).resize((OUT_W, OUT_H), Image.Resampling.LANCZOS)
    del im
    if coat == "red":
        result = grade_red(crop)
        sharpen = (1.2, 55, 2)
    elif coat in {"cream", "white"}:
        face = (0.30, 0.27, 0.70, 0.53)
        if "faceOriginal" in settings:
            a, b, d, e = settings["faceOriginal"]
            face = (
                max(0, (a * w - left) / cw),
                max(0, (b * h - top) / ch),
                min(1, (d * w - left) / cw),
                min(1, (e * h - top) / ch),
            )
            if not (
                0 <= a < d <= 1
                and 0 <= b < e <= 1
                and face[0] < face[2]
                and face[1] < face[3]
            ):
                raise ValueError("Invalid face box")
        result = cream.grade(crop, face)
        sharpen = cream.SHARPEN
    else:
        raise ValueError("Unknown coat")
    to_srgb_jpeg(result, dst, sharpen)


def frame(src, dst):
    # Force a local movie demuxer. Never let a renamed playlist fetch media.
    try:
        subprocess.run(
            [
                "ffmpeg",
                "-nostdin",
                "-loglevel",
                "error",
                "-protocol_whitelist",
                "file",
                "-f",
                "mov",
                "-i",
                str(src),
                "-map",
                "0:V:0",
                "-frames:v",
                "1",
                "-vf",
                "scale=480:480:force_original_aspect_ratio=decrease",
                "-map_metadata",
                "-1",
                str(dst),
            ],
            check=True,
            timeout=45,
            capture_output=True,
        )
        with Image.open(dst) as image:
            image.verify()
    except (OSError, subprocess.SubprocessError) as err:
        raise ValueError("Cannot preview movie. Check file and ffmpeg.") from err


def collar(src):
    """Conservative cue for a saturated ribbon held up in the center of an ID shot.
    Warm/neutral colors overlap fur, hands and shadows. Leave them to a person.
    """
    with Image.open(src) as raw:
        raw.draft("RGB", (400, 600))
        small = ImageOps.exif_transpose(raw).convert("RGB").resize((120, 180))
    hue, sat, value = np.asarray(small.convert("HSV"))[18:128, 32:88].transpose(2, 0, 1)
    vivid = (sat >= 95) & (value >= 50)
    found = []
    for name, lo, hi in [("blue", 142, 177), ("green", 77, 110), ("purple", 184, 210)]:
        mask = vivid & (hue >= lo) & (hue <= hi)
        if mask.mean() >= 0.06 and (mask.sum(axis=1) >= 3).mean() >= 0.45:
            found.append(name)
    if len(found) > 1:
        return "ambiguous"
    return found[0] if found else None
