"""Génère custom_components/carnet_bebe/growth_data.py depuis les CSV OMS (fichiers publiés par le CDC)."""

import csv
from pathlib import Path

SRC = Path(__file__).parent / "who-source"
OUT = Path(__file__).parent.parent / "custom_components/carnet_bebe/growth_data.py"
FILES = {
    "weight": "Weight-for-age",
    "length": "Length-for-age",
    "head": "Head-Circumference-for-age",
}

lines = [
    '"""Normes de croissance OMS 0-24 mois (paramètres LMS par mois).',
    "",
    "Source : WHO Child Growth Standards, fichiers publiés par le CDC",
    "(https://www.cdc.gov/growthcharts/who-data-files.htm). Généré par scripts/gen_growth_data.py.",
    '"""',
    "",
    "# sexe -> mesure -> liste indexée par mois (0..24) de (L, M, S)",
    "LMS: dict[str, dict[str, tuple[tuple[float, float, float], ...]]] = {",
]
for sex, label in (("boy", "Boys"), ("girl", "Girls")):
    lines.append(f'    "{sex}": {{')
    for key, name in FILES.items():
        rows = []
        with open(SRC / f"WHO-{label}-{name}-Percentiles.csv", encoding="utf-8-sig") as f:
            for row in csv.DictReader(f):
                rows.append((int(row["Month"]), float(row["L"]), float(row["M"]), float(row["S"])))
        rows.sort()
        assert [r[0] for r in rows] == list(range(25)), (sex, key)
        lines.append(f'        "{key}": (')
        for _m, l_, m_, s_ in rows:
            lines.append(f"            ({l_!r}, {m_!r}, {s_!r}),")
        lines.append("        ),")
    lines.append("    },")
lines.append("}")
OUT.write_text("\n".join(lines) + "\n", encoding="utf-8")
print("écrit", OUT)
