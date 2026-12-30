import hashlib
import io
import json
import os
import shutil
import struct
import sys
from concurrent.futures import ProcessPoolExecutor
from importlib.metadata import version
from pathlib import Path

import numpy as np
import texture2ddecoder as decoder
from PIL import Image, features

LIMIT = 2048
DXGI = {71: "bc1", 72: "bc1", 74: "bc2", 75: "bc2", 77: "bc3", 78: "bc3", 80: "bc4", 81: "bc4", 83: "bc5", 84: "bc5", 98: "bc7", 99: "bc7"}
FOURCC = {b"DXT1": "bc1", b"DXT3": "bc2", b"DXT5": "bc3", b"ATI1": "bc4", b"BC4U": "bc4", b"ATI2": "bc5", b"BC5U": "bc5"}
BGRA_MASKS = (32, 0xFF0000, 0xFF00, 0xFF)
BGR_MASKS = (24, 0xFF0000, 0xFF00, 0xFF)
GREY_MASKS = (16, 0xFF, 0, 0)
FLOAT_RGBA = struct.pack("<I", 116)
DECODE = {"bc1": decoder.decode_bc1, "bc3": decoder.decode_bc3, "bc4": decoder.decode_bc4, "bc5": decoder.decode_bc5, "bc7": decoder.decode_bc7}


def header(data):
    return struct.unpack_from("<II", data, 12)


PNG = b"\x89PNG"


def decode(data):
    if data[:4] == PNG:
        rgba = np.asarray(Image.open(io.BytesIO(data)).convert("RGBA"))
        return "png", np.ascontiguousarray(rgba[:, :, [2, 1, 0, 3]])
    height, width = header(data)
    fourcc = data[84:88]
    if fourcc == b"\0\0\0\0" and struct.unpack_from("<IIII", data, 88) == BGRA_MASKS:
        bgra = np.frombuffer(data[128:128 + width * height * 4], dtype=np.uint8).reshape(height, width, 4).copy()
        if struct.unpack_from("<I", data, 104)[0] == 0:
            bgra[:, :, 3] = 255
        return "bgra", bgra
    if fourcc == b"\0\0\0\0" and struct.unpack_from("<IIII", data, 88) == BGR_MASKS:
        bgr = np.frombuffer(data[128:128 + width * height * 3], dtype=np.uint8).reshape(height, width, 3)
        return "bgra", np.dstack([bgr, np.full((height, width), 255, dtype=np.uint8)])
    if fourcc == b"\0\0\0\0" and struct.unpack_from("<IIII", data, 88) == GREY_MASKS:
        grey = np.frombuffer(data[128:128 + width * height * 2], dtype=np.uint8).reshape(height, width, 2)
        return "bgra", np.ascontiguousarray(grey[:, :, [0, 0, 0, 1]])
    if fourcc == FLOAT_RGBA:
        rgba = np.frombuffer(data[128:128 + width * height * 16], dtype="<f4").reshape(height, width, 4).copy()
        rgba[:, :, :3] /= max(1.0, float(rgba[:, :, :3].max()))
        return "bgra", np.ascontiguousarray((np.clip(rgba[:, :, [2, 1, 0, 3]], 0, 1) * 255 + 0.5).astype(np.uint8))
    if fourcc == b"DX10":
        kind, offset = DXGI[struct.unpack_from("<I", data, 128)[0]], 148
    else:
        kind, offset = FOURCC[fourcc], 128
    pixels = DECODE[kind](data[offset:], width, height)
    return kind, np.frombuffer(pixels, dtype=np.uint8).reshape(height, width, 4)


def resized(plane, size):
    return np.asarray(Image.fromarray(plane).resize(size, Image.LANCZOS))


def channel(path, default, size):
    if path is None:
        return np.full((size[1], size[0]), default, dtype=np.uint8)
    _, bgra = decode(Path(path).read_bytes())
    return resized(bgra[:, :, 2], size)


BEVEL_BLUR = 0.8
BEVEL_GAIN = 2.0


def softened(plane):
    reach = int(np.ceil(BEVEL_BLUR * 3))
    taps = np.exp(-np.arange(-reach, reach + 1) ** 2 / (2 * BEVEL_BLUR**2))
    taps /= taps.sum()
    tilt = plane.astype(np.float32) - 128
    for axis in (0, 1):
        padded = np.pad(tilt, [(reach, reach) if a == axis else (0, 0) for a in (0, 1)], mode="edge")
        tilt = sum(w * np.take(padded, np.arange(i, i + tilt.shape[axis]), axis=axis) for i, w in enumerate(taps))
    return np.clip(128 + tilt * BEVEL_GAIN, 0, 255).astype(np.uint8)


def normal(path, size):
    kind, bgra = decode(Path(path).read_bytes())
    if kind != "bc5":
        return None
    flat = np.dstack([softened(bgra[:, :, 2]), softened(bgra[:, :, 1]), np.full(bgra.shape[:2], 128, dtype=np.uint8)])
    return np.asarray(Image.fromarray(flat, "RGB").resize(size, Image.LANCZOS))


def sizeof(path):
    data = Path(path).read_bytes()
    height, width = decode(data)[1].shape[:2] if data[:4] == PNG else header(data)
    scale = min(1, LIMIT / max(width, height))
    return (max(1, round(width * scale)), max(1, round(height * scale)))


SMALL_FOG = 256 * 64
CELL = 256
DECAL_COLUMN = 16
MID_GREY = 128


def albedo(path, size):
    return colour(path, size) if path else np.full((size[1], size[0], 3), MID_GREY, dtype=np.uint8)


def colour(path, size):
    kind, bgra = decode(Path(path).read_bytes())
    rgb = np.dstack([bgra[:, :, 2]] * 3) if kind == "bc4" else bgra[:, :, [2, 1, 0]]
    return np.asarray(Image.fromarray(rgb, "RGB").resize(size, Image.LANCZOS))


PLAIN_FRESNEL = 56


def decal_cell(item, size):
    paint = np.dstack([colour(item["albedo"], size), red_plane(item["mask"], size)])
    shine = colour(item["fresnel"], size) if item.get("fresnel") else np.full((size[1], size[0], 3), PLAIN_FRESNEL, dtype=np.uint8)
    return np.hstack([paint, np.dstack([shine, np.full((size[1], size[0]), 255, dtype=np.uint8)])])


FLAT_TILT = 128
PAINT_GLOSS = 102


def decal_surface_cell(item, size):
    flat = np.full((size[1], size[0]), FLAT_TILT, dtype=np.uint8)
    tilt = decode(Path(item["normal"]).read_bytes())[1] if item.get("normal") else None
    return np.dstack([
        flat if tilt is None else resized(tilt[:, :, 2], size),
        flat if tilt is None else resized(tilt[:, :, 1], size),
        channel(item.get("roughness"), PAINT_GLOSS, size),
    ])


def red_plane(path, size):
    _, bgra = decode(Path(path).read_bytes())
    return resized(bgra[:, :, 2], size)


HULL_NORMAL_LIMIT = 512
BC5_FOURCC = {b"ATI2", b"BC5U"}
BC5_DXGI = {83, 84}
FLAT_NORMAL = np.array([[[127, 127, 255]]], dtype=np.uint8)


def hull_normal(data):
    height, width = header(data)
    fourcc = data[84:88]
    if fourcc == b"DX10" and struct.unpack_from("<I", data, 128)[0] in BC5_DXGI:
        offset = 148
    elif fourcc in BC5_FOURCC:
        offset = 128
    else:
        return FLAT_NORMAL
    levels = struct.unpack_from("<I", data, 28)[0]
    while max(width, height) > HULL_NORMAL_LIMIT and levels > 1:
        offset += width * height
        width, height, levels = width // 2, height // 2, levels - 1
    bgra = np.frombuffer(decoder.decode_bc5(data[offset:offset + width * height], width, height), dtype=np.uint8).reshape(height, width, 4)
    return np.ascontiguousarray(np.dstack([bgra[:, :, 2], bgra[:, :, 1], np.full((height, width), 255, dtype=np.uint8)]))


def saved(image, out, suffix="", **options):
    image.save(out / f"out{suffix}.webp", "WEBP", **options)


def texture_set(entry, out):
    first = next((entry[key] for key in ("albedo", "material", "roughness", "glow", "paint", "dirt", "normal") if entry.get(key)), None)
    if first is None:
        return
    size = sizeof(first)
    paint = np.dstack([albedo(entry["albedo"], size), channel(entry["material"], 0, size)])
    saved(Image.fromarray(paint, "RGBA"), out, quality=82, method=6, exact=True)
    surface = np.dstack([
        channel(entry["roughness"], 200, size),
        channel(entry["paint"], 0, size),
        channel(entry["dirt"], 0, size),
        channel(entry["glow"], 0, size),
    ])
    saved(Image.fromarray(surface, "RGBA"), out, ".s", lossless=True, quality=80, method=4, exact=True)
    flat = normal(entry["normal"], size) if entry.get("normal") else None
    if flat is not None:
        saved(Image.fromarray(flat, "RGB"), out, ".n", lossless=True, quality=80, method=4)


def decal_atlas(entry, out):
    cells = [decal_cell(item, (CELL, CELL)) for item in entry["items"]]
    saved(Image.fromarray(decal_grid(cells), "RGBA"), out, lossless=True, quality=80, method=4, exact=True)
    surfaces = [decal_surface_cell(item, (CELL, CELL)) for item in entry["items"]]
    saved(Image.fromarray(decal_grid(surfaces), "RGB"), out, ".s", lossless=True, quality=80, method=4)


def decal_grid(cells):
    columns = [np.vstack(cells[i:i + DECAL_COLUMN]) for i in range(0, len(cells), DECAL_COLUMN)]
    height = columns[0].shape[0]
    return np.hstack([np.pad(column, ((0, height - column.shape[0]), (0, 0), (0, 0))) for column in columns])


def cube_face(data, face):
    stride = (len(data) - 128) // 6
    height, width = header(data)
    pixels = data[128 + face * stride:128 + (face + 1) * stride]
    if data[84:88] == b"\0\0\0\0" and struct.unpack_from("<I", data, 88)[0] == 24:
        return np.frombuffer(pixels, dtype=np.uint8, count=width * height * 3).reshape(height, width, 3)[:, :, ::-1]
    return decode(data[:128] + pixels)[1][:, :, [2, 1, 0]]


VOLUME_ROWS = 8192
BLOCK_BYTES = {b"DXT5": 16}


def plain_volume(data):
    height, width = header(data)
    depth = struct.unpack_from("<I", data, 24)[0]
    bgr = np.frombuffer(data, dtype=np.uint8, count=width * height * depth * 3, offset=128)
    return np.ascontiguousarray(bgr.reshape(height * depth, width, 3)[:, :, ::-1])


def volume_slices(data, channels=(0, 1, 2)):
    if struct.unpack_from("<IIII", data, 88) == BGR_MASKS:
        return plain_volume(data)[:, :, list(channels)]
    height, width = header(data)
    depth = struct.unpack_from("<I", data, 24)[0]
    block = BLOCK_BYTES[data[84:88]]
    offset = 128
    while height * depth > VOLUME_ROWS:
        offset += max(1, width // 4) * max(1, height // 4) * block * depth
        width, height, depth = width // 2, height // 2, depth // 2
    if not width == height == depth:
        raise ValueError("a volume that is not a cube")
    step = width // 4 * height // 4 * block
    slices = [decoder.decode_bc3(data[offset + i * step:offset + (i + 1) * step], width, height) for i in range(depth)]
    return np.vstack([np.frombuffer(one, dtype=np.uint8).reshape(height, width, 4)[:, :, [(2, 1, 0, 3)[i] for i in channels]] for one in slices])


def plane(entry, out):
    if "face" in entry:
        face = cube_face(Path(entry["file"]).read_bytes(), entry["face"])
        saved(Image.fromarray(np.ascontiguousarray(face), "RGB"), out, lossless=True, quality=80, method=4)
        return
    if entry.get("volume"):
        saved(Image.fromarray(volume_slices(Path(entry["file"]).read_bytes(), entry.get("channels", (0, 1, 2))), "RGB"), out, lossless=True, quality=80, method=4)
        return
    size = sizeof(entry["file"])
    layer = colour(entry["file"], size)
    if entry.get("alpha"):
        _, bgra = decode(Path(entry["file"]).read_bytes())
        layer = np.dstack([layer, resized(bgra[:, :, 3], size)])
    saved(Image.fromarray(layer, "RGBA" if entry.get("alpha") else "RGB"), out, lossless=True, quality=80, method=4, exact=True)


def fog_texture(entry, out):
    _, bgra = decode(Path(entry["file"]).read_bytes())
    rgba = np.ascontiguousarray(bgra[:, :, [2, 1, 0, 3]])
    image = Image.fromarray(rgba, "RGBA").resize(sizeof(entry["file"]), Image.LANCZOS)
    if image.width * image.height <= SMALL_FOG:
        saved(image, out, lossless=True, quality=80, method=4, exact=True)
    else:
        saved(image, out, quality=85, alpha_quality=90, method=6, exact=True)


def volume(entry, out):
    data = Path(entry["file"]).read_bytes()
    if struct.unpack_from("<I", data, 88)[0] != 24:
        raise ValueError("a volume that is not 24 bit")
    saved(Image.fromarray(plain_volume(data), "RGB"), out, lossless=True, quality=80, method=4)


def occlusion(entry, out):
    rows = np.frombuffer(Path(entry["file"]).read_bytes(), dtype=np.uint8).reshape(entry["high"], entry["wide"])
    saved(Image.fromarray(np.dstack([rows] * 3), "RGB"), out, lossless=True, quality=80, method=4)


def hull_normal_map(entry, out):
    saved(Image.fromarray(hull_normal(Path(entry["file"]).read_bytes()), "RGB"), out, quality=75, method=6)


def backdrop(entry, out):
    mode = "RGB" if entry["channels"] == 3 else "L"
    size = (entry["size"], entry["size"])
    image = Image.frombytes(mode, size, Path(entry["file"]).read_bytes()).convert("RGB")
    if entry["resize"]:
        saved(image.resize((entry["resize"], entry["resize"]), Image.LANCZOS), out, lossless=True, quality=80, method=4)
    else:
        saved(image, out, lossless=True)


def pattern_mask(entry, out):
    cover = red_plane(entry["file"], sizeof(entry["file"]))
    saved(Image.fromarray(np.dstack([cover] * 3), "RGB"), out, quality=60, method=6)


KINDS = (
    (texture_set, None),
    (decal_atlas, "decals"),
    (plane, "plane"),
    (plane, "effect texture"),
    (occlusion, "occlusion"),
    (hull_normal_map, "hull normal map"),
    (backdrop, None),
    (fog_texture, "fog texture"),
    (volume, "volume texture"),
    (pattern_mask, "pattern mask"),
)


def signature():
    libraries = [version(name) for name in ("pillow", "numpy", "texture2ddecoder")]
    return json.dumps([hashlib.sha256(Path(__file__).read_bytes()).hexdigest(), libraries, features.version("webp")])


def fingerprint(value):
    if isinstance(value, str):
        return hashlib.sha256(Path(value).read_bytes()).hexdigest()
    if isinstance(value, list):
        return [fingerprint(item) for item in value]
    if isinstance(value, dict):
        return {key: fingerprint(item) for key, item in value.items() if key not in ("name", "resPath")}
    return value


def run(job):
    convert, label, entry, out, cache, signed = job
    try:
        content = json.dumps([signed, convert.__name__, fingerprint(entry)], sort_keys=True)
        stored = cache / hashlib.sha256(content.encode()).hexdigest()
        reused = stored.is_dir()
        if not reused:
            fresh = cache / f".{stored.name}.{os.getpid()}"
            shutil.rmtree(fresh, ignore_errors=True)
            fresh.mkdir(parents=True)
            try:
                convert(entry, fresh)
                try:
                    fresh.rename(stored)
                except OSError:
                    if not stored.is_dir():
                        raise
            finally:
                shutil.rmtree(fresh, ignore_errors=True)
        for made in stored.iterdir():
            target = out / (entry["name"] + made.name.removeprefix("out"))
            part = target.with_name(f".{target.name}.{os.getpid()}")
            try:
                shutil.copyfile(made, part)
                part.replace(target)
            finally:
                part.unlink(missing_ok=True)
        return reused, None
    except Exception as error:
        if label is None:
            raise
        return False, f"{label} {entry['name']}: {error}"


def main(cache_dir, workers, *paths):
    cache = Path(cache_dir)
    cache.mkdir(parents=True, exist_ok=True)
    signed = signature()
    jobs = []
    for (convert, label), manifest_path, out_dir in zip(KINDS, paths[::2], paths[1::2]):
        out = Path(out_dir)
        out.mkdir(parents=True, exist_ok=True)
        for entry in json.loads(Path(manifest_path).read_text()):
            jobs.append((convert, label, entry, out, cache, signed))
    converted = reused = 0
    with ProcessPoolExecutor(min(int(workers), 61)) as pool:
        for was_reused, problem in pool.map(run, jobs):
            if problem:
                print(problem, file=sys.stderr, flush=True)
                continue
            reused += was_reused
            converted += not was_reused
    print(f"textures: {converted} converted, {reused} already converted", flush=True)


if __name__ == "__main__":
    main(*sys.argv[1:])
