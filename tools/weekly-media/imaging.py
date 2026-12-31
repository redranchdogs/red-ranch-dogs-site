"""Weekly 4:5 crop, approved global red grade and website JPEG encoder."""

import io
import shutil
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageCms, ImageFilter, ImageOps

import cream
from group import HEIF

OUT_W, OUT_H = 1120, 1400
MAX_BYTES = 400 * 1024
TARGET_BYTES = 240 * 1024
Q_MAX, Q_MIN = 92, 74

GAMMA = 0.82
SAT = 1.12


def decode_heif(root, inputs, scratch):
    """Convert iPhone stills once to temporary sRGB PNGs on the local Mac."""
    decoded = {}
    for index, name in enumerate(inputs):
        src = root / name
        if src.suffix.lower() not in HEIF:
            continue
        png = scratch / f"{index}.png"
        try:
            subprocess.run(
                [
                    "/usr/bin/sips",
                    "--matchTo",
                    "/System/Library/ColorSync/Profiles/sRGB Profile.icc",
                    "--setProperty",
                    "format",
                    "png",
                    str(src),
                    "--out",
                    str(png),
                ],
                check=True,
                timeout=45,
                capture_output=True,
            )
            with Image.open(png, formats=["PNG"]) as image:
                image.verify()
            decoded[src] = png
        except (OSError, subprocess.SubprocessError, ValueError, SyntaxError):
            decoded[src] = None
    return decoded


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
    if sharpen is not None:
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
    elif coat == "other":
        result = np.asarray(crop, np.float32) / 255
        sharpen = None
    else:
        raise ValueError("Unknown coat")
    to_srgb_jpeg(result, dst, sharpen)


def private_photo(src, dst, *, thumbnail=False):
    """Keep ID thumbnails and full HEIF references separate from the edits."""
    with Image.open(src) as raw:
        if thumbnail:
            raw.draft("RGB", (400, 600))
        image = ImageOps.exif_transpose(raw).convert("RGB")
        if thumbnail:
            image.thumbnail((400, 600), Image.Resampling.LANCZOS)
        image.save(dst, "JPEG", quality=88 if thumbnail else 95, exif=b"")


def frame(src, dst):
    # Force a local movie demuxer. Never let a renamed playlist fetch media.
    # Finder may launch Terminal without Homebrew in the shell search path.
    ffmpeg = shutil.which("ffmpeg") or next(
        (
            p
            for p in ("/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg")
            if Path(p).is_file()
        ),
        "ffmpeg",
    )
    try:
        subprocess.run(
            [
                ffmpeg,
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


def ribbon(mask):
    """Count narrow runs across rows, allowing a hand to hide part of a ribbon."""
    widths = mask.sum(axis=1)
    rows = (widths >= 3) & (widths <= 24)
    # Scattered pixels, broad patches of fur and short bows are poor ID evidence.
    span = mask.shape[1] - mask.argmax(axis=1) - mask[:, ::-1].argmax(axis=1)
    rows &= span <= widths + 6
    if rows.sum() < 38:
        return None
    y = np.flatnonzero(rows)
    x = mask[rows].argmax(axis=1) + span[rows] / 2
    slope, intercept = np.polyfit(y, x, 1)
    aligned = abs(x - (slope * y + intercept)) < 11
    if (
        aligned.sum() >= 50
        and np.ptp(y[aligned]) >= 64
        and widths[y[aligned]].sum() >= 350
        and abs(slope) <= 1.1
        and 12 <= intercept + slope * 62 <= 58
    ):
        return "clear"
    return "weak"


def collar(src):
    """Only a single strong ribbon can suggest a color. Never infer from the roster."""
    with Image.open(src) as raw:
        raw.draft("RGB", (400, 600))
        small = ImageOps.exif_transpose(raw).convert("RGB").resize((120, 180))
    hue, sat, value = np.asarray(small.convert("HSV"))[12:136, 25:95].transpose(2, 0, 1)
    vivid = (sat >= 95) & (value >= 42)
    masks = {
        "blue": vivid & (hue >= 142) & (hue <= 171),
        "green": vivid & (hue >= 77) & (hue <= 110),
        "purple": vivid & (hue >= 177) & (hue <= 215),
        "pink": (hue >= 225) & (hue <= 245) & (sat >= 145) & (value >= 125),
        "orange": (hue >= 5) & (hue <= 28) & (sat >= 185) & (value >= 170),
        "black": (sat <= 80) & (value <= 45),
    }
    # A vivid but unsupported ribbon (including a gap between color bands)
    # must not silently become a portrait or lose to another ribbon in frame.
    unknown = (
        (sat >= 170) & (value >= 150) & ~np.logical_or.reduce(list(masks.values()))
    )
    if ribbon(unknown):
        return "ambiguous"
    candidates = [(name, ribbon(mask)) for name, mask in masks.items()]
    found = [(name, strength) for name, strength in candidates if strength]
    if not found:
        return None
    if len(found) == 1 and found[0][1] == "clear":
        return found[0][0]
    return "ambiguous"
