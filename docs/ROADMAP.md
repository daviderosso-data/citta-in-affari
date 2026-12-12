# Roadmap

L'MVP implementa il **livello 1**. Qui sono raccolti i livelli successivi e le idee rimandate. Nel codice i livelli sono interruttori in `rules.features`: oggi sono tutti spenti.

## Livello 2: gestire l'attività

| Idea | Interruttore | In breve |
|---|---|---|
| Prezzi decisi dai proprietari | `ownerPricing` | Il proprietario sceglie lo scontrino: più alto rende di più ma allontana i clienti (meno incasso per giro) |
| Dipendenti | `employees` | Assumere aumenta incasso e costi fissi: quando conviene? |
| Miglioramenti | `upgrades` | Investire in un'attività (arredo, macchinari) per aumentarne l'incasso |

## Livello 3: fisco e contratti

| Idea | Interruttore | In breve |
|---|---|---|
| IVA | `vat` | Scontrini con IVA esposta: prezzo lordo, netto, IVA da versare |
| Lavoro in nero con rischio controllo | `undeclaredWork` | Dichiarare meno fa risparmiare tasse, ma un controllo porta una multa pesante |
| Cassa comune delle tasse | `taxPool` | Le tasse pagate finanziano servizi che aiutano tutti (o un premio sulla Sosta libera) |
| Contratti tra giocatori | `contracts` | Accordi di fornitura o affitto tra giocatori |

## Livello 4: lungo periodo

| Idea | Interruttore | In breve |
|---|---|---|
| Ammortamento | `depreciation` | Il valore delle attività cala nel tempo e incide sull'utile |
| Sostenibilità | `sustainability` | Scelte "verdi" che costano oggi e rendono domani |

## Idee rimandate (fuori dall'MVP)

- **Mazzi tematici** "bar" e "salone", oltre a quello generico. La struttura c'è già (`src/content/index.ts`).
- **Acquisto con finanziamento:** comprare un'attività chiedendo il prestito direttamente sulla scheda.
- **Trattative tra giocatori** gestite dal software (scambi e vendite di attività).
- **Più admin** con classi separate.
- **Editor grafico dei contenuti** (domande, carte, attività) con salvataggio nel database.
- **Suoni.**
- **Commenti finali generati da AI** (oggi sono generati da regole).
- **App native.**
- **Motore lato server:** con Railway è possibile far girare il motore su un server sempre acceso, così la partita non dipende dal PC del docente. Il motore è già puro, quindi lo spostamento è fattibile.

## Da verificare in classe dopo le prime partite

- I tempi stimati (`STIMA_TEMPI` in `src/content/regole.ts`) sono ipotesi: vanno confrontati con le partite vere.
- Equilibrio delle attività: la pizzeria si ripaga in 3 giri, palestra e telefonia in 6.
- Peso delle risposte corrette nel punteggio (oggi 10 punti l'una). Nelle partite simulate i punti ragionamento valgono solo il 13% del totale in Squadre e il 19% in Individuale, perché il patrimonio a fine partita raddoppia o triplica. Con 20 punti a risposta si arriverebbe a circa un quarto e un terzo. Il valore è `pointsPerCorrect` in `src/content/regole.ts`.
