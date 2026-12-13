#!/usr/bin/env python3
"""Ritaglia un foglio di icone creato con Gemini (una griglia regolare) in tanti file .webp.

Uso:  python3 scripts/ritaglia-icone.py /percorso/del/foglio.png
      python3 scripts/ritaglia-icone.py /percorso/del/foglio.png --griglia 3x2 --nomi a,b,c,d,e,f

Senza opzioni: griglia 4 x 4 con le 16 attività. "--griglia" è colonne x righe, "--nomi" sono
i nomi dei file riga per riga, separati da virgole ("-" salta una cella).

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
        raise SystemExit("Cella vuota: la griglia del foglio è quella indicata?")
    disegno = cella.crop(riquadro)
    spazio = int(LATO * (1 - 2 * MARGINE))
    disegno.thumbnail((spazio, spazio), Image.LANCZOS)
    quadro = Image.new("RGBA", (LATO, LATO), (255, 255, 255, 0))
    quadro.paste(disegno, ((LATO - disegno.width) // 2, (LATO - disegno.height) // 2), disegno)
    return quadro


def main() -> None:
    argomenti = sys.argv[1:]
    colonne, righe, nomi = 4, 4, ORDINE
    if "--griglia" in argomenti:
        i = argomenti.index("--griglia")
        colonne, righe = (int(n) for n in argomenti[i + 1].lower().split("x"))
        del argomenti[i : i + 2]
    if "--nomi" in argomenti:
        i = argomenti.index("--nomi")
        nomi = [n.strip() for n in argomenti[i + 1].split(",")]
        del argomenti[i : i + 2]
    if len(argomenti) != 1 or len(nomi) != colonne * righe:
        raise SystemExit(__doc__)
    foglio = Image.open(argomenti[0])
    uscita = Path(__file__).resolve().parent.parent / "public" / "illustrazioni"
    uscita.mkdir(parents=True, exist_ok=True)
    passo_x, passo_y = foglio.width / colonne, foglio.height / righe
    fatti = 0
    for i, nome in enumerate(nomi):
        if nome == "-":
            continue
        riga, colonna = divmod(i, colonne)
        cella = foglio.crop((round(colonna * passo_x), round(riga * passo_y), round((colonna + 1) * passo_x), round((riga + 1) * passo_y)))
        ritaglia(cella).save(uscita / f"{nome}.webp", "WEBP", quality=92, method=6)
        print(f"  {nome}.webp")
        fatti += 1
    print(f"{fatti} illustrazioni in {uscita}")
    print("Ora aggiungi gli id in src/content/illustrazioni.ts")


if __name__ == "__main__":
    main()
