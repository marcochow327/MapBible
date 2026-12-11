import json
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
MAP_PATH = ROOT / 'public' / 'assets' / 'maps' / 'exodus_hd_map.jpg'
MASK_PATH = ROOT / 'scratch' / 'exodus-water-mask.json'

with MASK_PATH.open('r', encoding='utf-8') as f:
    grid = json.load(f)

mask_small = np.array(grid['water'], dtype=np.float32)
img = Image.open(MAP_PATH).convert('RGB')
rgb = np.asarray(img, dtype=np.float32)
h, w, _ = rgb.shape
tile_h = h // grid['height']
tile_w = w // grid['width']

R, G, B = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
old_water = (B > R + 10.0) & (B > G - 5.0)
old_water = ndimage.binary_opening(old_water, structure=np.ones((3, 3), dtype=bool))

mask_up = np.repeat(np.repeat(mask_small, tile_h, axis=0), tile_w, axis=1)
if mask_up.shape != (h, w):
    mask_up = np.asarray(
        Image.fromarray((mask_small * 255).astype(np.uint8), mode='L').resize((w, h), Image.NEAREST),
        dtype=np.float32,
    ) / 255.0

new_water = ndimage.gaussian_filter(mask_up, sigma=16.0) >= 0.5

refill = old_water & (~new_water)
if np.any(refill):
    land_forbidden = old_water | new_water
    _, indices = ndimage.distance_transform_edt(land_forbidden, return_indices=True)
    filled = rgb[indices[0], indices[1]]
    blurred = np.stack([ndimage.gaussian_filter(filled[:, :, c], sigma=5.0) for c in range(3)], axis=-1)
    rng = np.random.default_rng(42)
    noise = rng.normal(0.0, 6.0, size=(h, w, 1)).astype(np.float32)
    grain = ndimage.gaussian_filter(noise[:, :, 0], sigma=1.0)[:, :, None]
    rgb[refill] = np.clip(blurred[refill] + grain[refill], 0.0, 255.0)

if np.any(new_water):
    rng = np.random.default_rng(137)
    n1 = ndimage.gaussian_filter(rng.random((h, w), dtype=np.float32), sigma=40.0)
    n2 = ndimage.gaussian_filter(rng.random((h, w), dtype=np.float32), sigma=8.0)
    field = 0.65 * n1 + 0.35 * n2
    field = (field - field.min()) / max(1e-6, (field.max() - field.min()))
    c_deep = np.array([0x1c, 0x43, 0x55], dtype=np.float32)
    c_mid = np.array([0x2c, 0x5b, 0x6d], dtype=np.float32)
    water_rgb = c_deep + field[:, :, None] * (c_mid - c_deep)

    dist = ndimage.distance_transform_edt(new_water)
    shallow_mask = new_water & (dist < 28.0)
    if np.any(shallow_mask):
        w_shallow = ((1.0 - dist[shallow_mask] / 28.0) ** 1.5) * 0.55
        c_shallow = np.array([0x3e, 0x74, 0x80], dtype=np.float32)
        water_rgb[shallow_mask] = (
            water_rgb[shallow_mask] * (1.0 - w_shallow[:, None]) + c_shallow * w_shallow[:, None]
        )

    coast_mask = new_water & (dist < 2.5)
    if np.any(coast_mask):
        c_coast = np.array([0xcf, 0xd8, 0xc4], dtype=np.float32)
        water_rgb[coast_mask] = water_rgb[coast_mask] * 0.65 + c_coast * 0.35

    rgb[new_water] = np.clip(water_rgb[new_water], 0.0, 255.0)

out = Image.fromarray(np.clip(rgb, 0.0, 255.0).astype(np.uint8), mode='RGB')
out.save(MAP_PATH, format='JPEG', quality=88, progressive=True)
print(f'Rebuilt {MAP_PATH} ({out.size[0]}x{out.size[1]}, {MAP_PATH.stat().st_size} bytes)')
