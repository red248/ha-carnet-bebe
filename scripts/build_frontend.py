"""Assemble frontend-src/*.js en un seul module servi par l'intégration."""

from pathlib import Path

ROOT = Path(__file__).parent.parent
ORDER = [
    "core.js",
    "sheet.js",
    "charts.js",
    "forms.js",
    "views.js",
    "report.js",
    "barcode.js",
    "rappels.js",
    "panel.js",
]
OUT = ROOT / "custom_components/carnet_bebe/frontend/carnet-bebe.js"

parts = [
    "/* Carnet de bébé — fichier généré par scripts/build_frontend.py depuis frontend-src/. */\n"
]
for name in ORDER:
    parts.append(f"\n/* ===== {name} ===== */\n")
    parts.append((ROOT / "frontend-src" / name).read_text(encoding="utf-8"))
OUT.write_text("".join(parts), encoding="utf-8")
print(f"{OUT.relative_to(ROOT)} : {OUT.stat().st_size // 1024} Ko")
