#!/usr/bin/env python3
"""Kontrastverhältnis nach WCAG 2.x zwischen zwei Farben berechnen.

Aufruf:  python3 kontrast.py VORDERGRUND HINTERGRUND
Farben:  #rgb, #rrggbb, rgb(r, g, b) oder die Namen white/black.
Ausgabe: Verhältnis und ob 4,5:1 (Text, 1.4.3) und 3:1 (Bedienelemente,
         Grafiken, Fokusrahmen, großer Text, 1.4.11) erreicht sind.
Halbtransparente Farben bitte vorher gegen den Hintergrund verrechnen.
"""
import re
import sys

NAMEN = {"white": "#ffffff", "black": "#000000"}


def parse(farbe: str) -> tuple[int, int, int]:
    f = NAMEN.get(farbe.strip().lower(), farbe.strip().lower())
    if f.startswith("#"):
        h = f[1:]
        if len(h) == 3:
            h = "".join(c * 2 for c in h)
        if len(h) != 6:
            raise ValueError(f"Unbekanntes Farbformat: {farbe}")
        return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
    m = re.fullmatch(r"rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+).*\)", f)
    if m:
        return tuple(int(x) for x in m.groups())
    raise ValueError(f"Unbekanntes Farbformat: {farbe}")


def luminanz(rgb: tuple[int, int, int]) -> float:
    def kanal(c: int) -> float:
        c = c / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (kanal(c) for c in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def main() -> int:
    if len(sys.argv) != 3:
        print(__doc__)
        return 1
    l1, l2 = sorted((luminanz(parse(a)) for a in sys.argv[1:3]), reverse=True)
    v = (l1 + 0.05) / (l2 + 0.05)
    text = "ja" if v >= 4.5 else "NEIN"
    ui = "ja" if v >= 3 else "NEIN"
    print(f"{v:.2f}:1  Text >= 4,5:1: {text}  Bedienelemente/Grafik >= 3:1: {ui}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
