"""Junta os quadros de video/mestre-vinte/render_app.py em WebP animado.

Uso: python scripts/mestre-webp.py <pasta_dos_quadros> [pose ...]
"""

import sys
from pathlib import Path

from PIL import Image

origem = Path(sys.argv[1])
destino = Path(__file__).resolve().parent.parent / "assets" / "mestre"
for pasta in sorted(origem.iterdir()):
    if sys.argv[2:] and pasta.name not in sys.argv[2:]:
        continue
    quadros = [Image.open(f).convert("RGBA") for f in sorted(pasta.glob("f_*.png"))]
    saida = destino / f"{pasta.name}.webp"
    quadros[0].save(saida, save_all=True, append_images=quadros[1:], duration=1000 / 24, loop=0, quality=78, method=4)
    print(saida.name, len(quadros), "quadros", saida.stat().st_size // 1024, "KB")
