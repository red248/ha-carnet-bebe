"""Calculs de croissance (normes OMS 0-24 mois, méthode LMS)."""

from __future__ import annotations

import math

from .growth_data import LMS

DAYS_PER_MONTH = 30.4375
MAX_MONTH = 24
# Courbes tracées : P3, P15, P50, P85, P97
CURVE_Z = {"p3": -1.8808, "p15": -1.0364, "p50": 0.0, "p85": 1.0364, "p97": 1.8808}
MEASURES = ("weight", "length", "head")


def _lms_at(sex: str, measure: str, months: float) -> tuple[float, float, float] | None:
    """Paramètres L, M, S interpolés linéairement entre deux mois."""
    table = LMS.get(sex, {}).get(measure)
    if table is None or months < 0 or months > MAX_MONTH:
        return None
    low = math.floor(months)
    if low >= MAX_MONTH:
        return table[MAX_MONTH]
    frac = months - low
    a, b = table[low], table[low + 1]
    return tuple(x + (y - x) * frac for x, y in zip(a, b, strict=True))  # type: ignore[return-value]


def z_score(sex: str, measure: str, months: float, value: float) -> float | None:
    """Score z d'une mesure (None hors de 0-24 mois ou valeur invalide)."""
    lms = _lms_at(sex, measure, months)
    if lms is None or value is None or value <= 0:
        return None
    lam, mu, sigma = lms
    if abs(lam) < 1e-9:
        return math.log(value / mu) / sigma
    return ((value / mu) ** lam - 1) / (lam * sigma)


def percentile(z: float | None) -> float | None:
    """Percentile (0-100) correspondant à un score z."""
    if z is None:
        return None
    return round(50 * (1 + math.erf(z / math.sqrt(2))), 1)


def value_at(sex: str, measure: str, months: float, z: float) -> float | None:
    """Valeur de la mesure pour un score z donné."""
    lms = _lms_at(sex, measure, months)
    if lms is None:
        return None
    lam, mu, sigma = lms
    if abs(lam) < 1e-9:
        return mu * math.exp(sigma * z)
    return mu * (1 + lam * sigma * z) ** (1 / lam)


def curves(sex: str) -> dict[str, list[dict]]:
    """Courbes de référence par demi-mois, pour l'affichage."""
    out: dict[str, list[dict]] = {}
    for measure in MEASURES:
        points = []
        for half in range(MAX_MONTH * 2 + 1):
            months = half / 2
            point = {"m": months}
            for key, z in CURVE_Z.items():
                v = value_at(sex, measure, months, z)
                point[key] = round(v, 3) if v is not None else None
            points.append(point)
        out[measure] = points
    return out
