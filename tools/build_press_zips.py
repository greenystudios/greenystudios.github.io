"""Makes the "Download all" files of the press kits listed in assets/press/kits.json.

Run it with: python tools/build_press_zips.py   (no packages needed)
Run it again whenever you change kits.json, one of its files, or a game's screenshots.
"""
import io
import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
IMAGES = {".png", ".jpg", ".jpeg", ".webp", ".gif"}


def build(kit):
    files = [(asset["group"], ROOT / asset["file"]) for asset in kit["assets"]]
    shots = ROOT / kit["screenshots"] if "screenshots" in kit else None
    if shots and shots.is_dir():
        files += [("Screenshots", f) for f in sorted(shots.iterdir()) if f.suffix.lower() in IMAGES]

    data = io.BytesIO()
    with zipfile.ZipFile(data, "w") as archive:
        for group, file in files:
            # A fixed date, so the zip only changes when its contents do. Images are already compressed.
            info = zipfile.ZipInfo(f"{group}/{file.name}", (2026, 1, 1, 0, 0, 0))
            archive.writestr(info, file.read_bytes())
    return data.getvalue(), len(files)


for name, kit in json.loads((ROOT / "assets/press/kits.json").read_text(encoding="utf-8")).items():
    target = ROOT / kit["zip"]
    data, count = build(kit)
    changed = not target.exists() or target.read_bytes() != data
    if changed:
        target.write_bytes(data)
    print(f"{'written  ' if changed else 'unchanged'} {name}: {count} files, {len(data) / 1e6:.1f} MB")
