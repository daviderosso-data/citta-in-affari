#!/usr/bin/env python3
"""Ritaglia il foglio delle icone creato con Gemini (griglia 4 x 4) in 16 file .webp.

Uso:  python3 scripts/ritaglia-icone.py /percorso/del/foglio.png

Per ogni cella: toglie il bianco attorno al disegno, rende trasparente lo sfondo esterno
(il bianco DENTRO i contorni resta), centra in un quadrato e salva in
public/illustrazioni/<id>.webp. L'ordine è quello chiesto a Gemini, riga per riga.
"""

import sys
from pathlib import Path

from PIL import Image, ImageDraw

ORDINE = [
    "edicola", "lavanderia", "food-truck", "panetteria",
    "gelateria", "barbiere", "pasticceria", "centro-unghie",
    "bar", "telefonia", "cocktail-bar", "profumeria",
    "salone", "pizzeria", "centro-estetico", "palestra",
]
LATO = 256      # lato del file finale, in pixel
MARGINE = 0.06  # aria attorno al disegno
SOGLIA = 238    # sopra questo valore (su 255) un pixel è "bianco di sfondo"


def ritaglia(cella: Image.Image) -> Image.Image:
    cella = cella.convert("RGBA")
    l, a = cella.size
    # Lo sfondo esterno diventa trasparente partendo dai bordi: il bianco chiuso dentro i contorni resta.
    segnale = (255, 0, 255, 0)
    for x, y in [(0, 0), (l - 1, 0), (0, a - 1), (l - 1, a - 1), (l // 2, 0), (l // 2, a - 1), (0, a // 2), (l - 1, a // 2)]:
        r, g, b, alfa = cella.getpixel((x, y))
        if alfa and min(r, g, b) >= SOGLIA:
            ImageDraw.floodfill(cella, (x, y), segnale, thresh=3 * (255 - SOGLIA))
    riquadro = cella.getchannel("A").getbbox()
    if not riquadro:
        raise SystemExit("Cella vuota: il foglio non è una griglia 4 x 4?")
    disegno = cella.crop(riquadro)
    spazio = int(LATO * (1 - 2 * MARGINE))
    disegno.thumbnail((spazio, spazio), Image.LANCZOS)
    quadro = Image.new("RGBA", (LATO, LATO), (255, 255, 255, 0))
    quadro.paste(disegno, ((LATO - disegno.width) // 2, (LATO - disegno.height) // 2), disegno)
    return quadro


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    foglio = Image.open(sys.argv[1])
    uscita = Path(__file__).resolve().parent.parent / "public" / "illustrazioni"
    uscita.mkdir(parents=True, exist_ok=True)
    passo_x, passo_y = foglio.width / 4, foglio.height / 4
    for i, nome in enumerate(ORDINE):
        riga, colonna = divmod(i, 4)
        cella = foglio.crop((round(colonna * passo_x), round(riga * passo_y), round((colonna + 1) * passo_x), round((riga + 1) * passo_y)))
        ritaglia(cella).save(uscita / f"{nome}.webp", "WEBP", quality=92, method=6)
        print(f"  {nome}.webp")
    print(f"16 illustrazioni in {uscita}")
    print("Ora aggiungi gli id in src/content/illustrazioni.ts")


if __name__ == "__main__":
    main()
