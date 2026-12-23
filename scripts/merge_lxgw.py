"""Rebuild the LXGW 1.007 source when updating the npm font package.

Run after npm ci with Python, fonttools and brotli. Normal Astro builds use
the checked-in WOFF2 and do not require Python.
"""
from pathlib import Path
from tempfile import TemporaryDirectory

from fontTools.merge import Merger
from fontTools.ttLib import TTFont


def main():
    root = Path(__file__).resolve().parents[1]
    source = root / "node_modules/cn-fontsource-lxgw-neo-xi-hei-regular"
    shards = sorted(source.glob("*.woff2"))
    if not shards:
        raise FileNotFoundError(f"No font shards in {source}. Run npm ci first.")
    with TemporaryDirectory() as folder:
        paths = []
        characters = set()
        for index, shard in enumerate(shards):
            path = Path(folder) / f"{index}.ttf"
            with TTFont(shard) as font:
                characters.update(font.getBestCmap())
                font.flavor = None
                font.save(path)
            paths.append(str(path))
        merged = Merger().merge(paths)
        if characters.difference(merged.getBestCmap()):
            raise ValueError("Merged font is missing characters")
        merged.flavor = "woff2"
        merged.save(root / "src/assets/fonts/lxgw-neo-xihei.woff2")


if __name__ == "__main__":
    main()
