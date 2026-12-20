#!/usr/bin/env python3
"""
Builds the Westeros campaign's map files from the map art and maps/westeros/design.json.

  maps/westeros/source-art.png                      the painted map (square)
  -> frontend/public/map-assets/westeros/map.png     4096 x 4096 base map
  -> frontend/public/map-assets/westeros/map.webp    the copy the game shows
  -> backend/src/main/resources/westeros-map.json    places, ports and the Wall, for the server

The art stays exactly as painted; only higher-resolution copies are made. With --hd, the base
map is downscaled from an AI upscale of the art (sharp); without it, the art is enlarged with
Lanczos (soft). The zoom tiles come from the same upscale. Both come
from scripts/westeros_detail_tiles.py (see docs/WESTEROS_MAP_V2.md):

  python scripts/build_westeros_map.py --hd level1.png
  python scripts/make_map_tiles.py --pyramid westeros level1.png level2.png

Then regenerate terrain from the art:  python scripts/generate_terrain.py --profile westeros

Needs: pip install pillow
"""
import argparse
import json
from pathlib import Path

from PIL import Image, ImageFilter

Image.MAX_IMAGE_PIXELS = None

ROOT = Path(__file__).resolve().parent.parent
ART = ROOT / 'maps/westeros/source-art.png'
DESIGN = ROOT / 'maps/westeros/design.json'
OUT = ROOT / 'frontend/public/map-assets/westeros'
MAP_DATA = ROOT / 'backend/src/main/resources/westeros-map.json'
SIZE = (4096, 4096)   # ThronesMap.HEIGHT_RATIO and .map-world in ThronesGameplay.vue expect this shape


def main():
    parser = argparse.ArgumentParser(description='Builds the Westeros map images and place data.')
    parser.add_argument('--hd', type=Path, help='an AI upscale of the art (square, at least 4096 wide) to downscale the base map from')
    args = parser.parse_args()
    art = Image.open(args.hd or ART).convert('RGB')
    if abs(art.width / art.height - SIZE[0] / SIZE[1]) > 0.01:
        raise SystemExit(f'the art must be square, got {art.width} x {art.height}')
    OUT.mkdir(parents=True, exist_ok=True)
    base = art if art.size == SIZE else art.resize(SIZE, Image.LANCZOS)
    if art.width < SIZE[0]:
        base = base.filter(ImageFilter.UnsharpMask(radius=2.2, percent=55, threshold=2))
    base.save(OUT / 'map.png', optimize=True)
    base.save(OUT / 'map.webp', quality=88, method=6)
    print(f'map.png {SIZE[0]} x {SIZE[1]}, map.webp {(OUT / "map.webp").stat().st_size / 1e6:.1f} MB')

    design = json.loads(DESIGN.read_text(encoding='utf-8'))
    places = [{'name': p['name'], 'kind': p['kind'], 'x': p['x'], 'y': p['y'], 'region': p['region'],
               'port': bool(p.get('port'))} for p in design['places']]
    MAP_DATA.write_text(json.dumps({'mapKey': 'westeros', 'width': SIZE[0], 'height': SIZE[1],
                                    'places': places, 'wall': design['wall']}, indent=1), encoding='utf-8')
    print(f'{len(places)} places written to {MAP_DATA.relative_to(ROOT)}')


if __name__ == '__main__':
    main()
