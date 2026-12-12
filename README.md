# Città in Affari

Gioco da tavolo digitale in stile Monopoly, pensato per la classe: gli studenti comprano attività (bar, salone, pizzeria...), pagano tasse e interessi e rispondono a domande di calcolo. Si vince ragionando, non solo con la fortuna del dado.

- **Modalità Squadre:** fino a 4 squadre su un solo schermo (LIM).
- **Modalità Individuale:** fino a 9 giocatori, ognuno sul proprio telefono, con turni simultanei.
- **Durata:** 45 minuti al massimo.

Regolamento completo: [docs/REGOLE.md](docs/REGOLE.md).

## Stato del progetto

Il lavoro procede per tappe. Oggi è pronto il **motore di gioco** (regole, calcoli, simulazione) con i suoi test. Le schermate di gioco arrivano con le tappe successive: vedi l'elenco in fondo a [CLAUDE.md](CLAUDE.md).

## Avvio in locale

Serve [Node.js](https://nodejs.org) versione 20 o successiva.

```bash
npm install
```

```bash
npm run dev
```

Poi apri http://localhost:5173 nel browser.

## Come provare il motore

```bash
npm test
```

Esegue tutti i test: movimento, acquisti, scontrini, passaggio dal Via, banca, eventi, conflitti nei turni simultanei, fine partita, più centinaia di partite simulate.

```bash
npm run simula
```

Simula 200 partite per ogni configurazione e stampa durata stimata, giri completati e attività vendute. Utile quando si cambiano i numeri in `src/content/`.

## Dove si cambiano i numeri

Tutti i contenuti stanno in `src/content/`:

| File | Contenuto |
|---|---|
| `regole.ts` | capitale iniziale, stipendio, tasse, prestiti, timer, numero di dadi |
| `tabellone.ts` | le 24 caselle e le 12 attività con prezzi, incassi e costi |
| `domandeBonus.ts` | le domande bonus |
| `domandeFornitore.ts` | i quesiti del fornitore |
| `domandeAcquisto.ts` | le domande di calcolo sulla scheda dell'attività |
| `imprevisti.ts` | le carte Imprevisto |
| `eventi.ts` | gli eventi di mercato |

Dopo ogni modifica lancia `npm test`: i test controllano anche che i contenuti siano coerenti (per esempio che ogni domanda abbia 4 risposte diverse).

## Configurazione di Supabase

Servirà dalla tappa c (database, login admin, sala d'attesa). I passaggi verranno aggiunti qui. In breve:

1. Creare un progetto Supabase in **regione europea**.
2. Copiare `.env.example` in `.env.local` e inserire URL e chiave `anon`.
3. Applicare le migrazioni SQL della cartella `supabase/migrations/`.

La chiave `service_role` non va mai messa nel codice né nei file del repository.

## Deploy su Railway

Il progetto è già predisposto: [railway.json](railway.json) dice a Railway di eseguire `npm run build` e poi `npm start`, che serve la cartella `dist/` sulla porta assegnata da Railway.

1. Pubblicare il codice su un repository GitHub (anche privato).
2. Su [railway.com](https://railway.com): **New Project → Deploy from GitHub repo** e scegliere il repository.
3. Nel servizio creato: **Settings → Networking → Generate Domain** per ottenere l'indirizzo pubblico.
4. Dalla tappa c: in **Variables** aggiungere `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` e rilanciare il deploy (le variabili `VITE_` vengono lette durante la build).

Da quel momento ogni `git push` sul ramo principale aggiorna il sito da solo.

Per provare in locale esattamente quello che gira su Railway:

```bash
npm run build
```

```bash
npm start
```

Poi apri http://localhost:3000.
