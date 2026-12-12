# Città in Affari

Gioco da tavolo digitale in stile Monopoly, pensato per la classe: gli studenti comprano attività (bar, salone, pizzeria...), pagano tasse e interessi e rispondono a domande di calcolo. Si vince ragionando, non solo con la fortuna del dado.

- **Modalità Squadre:** fino a 4 squadre su un solo schermo (LIM).
- **Modalità Individuale:** fino a 9 giocatori, ognuno sul proprio telefono, con turni simultanei.
- **Durata:** 45 minuti al massimo.

Regolamento completo: [docs/REGOLE.md](docs/REGOLE.md).

## Stato del progetto

Il lavoro procede per tappe. Oggi sono pronti il **motore di gioco** (regole, calcoli, simulazione) con i suoi test e la **modalità Squadre** giocabile su un solo schermo, senza database. Login del docente, sala d'attesa e modalità Individuale arrivano con le tappe successive: vedi l'elenco in fondo a [CLAUDE.md](CLAUDE.md).

## Avvio in locale

Serve [Node.js](https://nodejs.org) versione 20 o successiva.

```bash
npm install
```

```bash
npm run dev
```

Poi apri http://localhost:5173 nel browser.

## Come giocare a Squadre (un solo schermo)

1. Nella prima schermata scegli quante squadre giocano (2, 3 o 4), scrivi i nomi e, se vuoi, i nickname dei componenti. A destra puoi cambiare durata, giri massimi, secondi per decidere, numero di dadi e domande all'acquisto.
2. Tocca **Schermo intero** (consigliato sulla LIM) e poi **Avvia la partita**.
3. A ogni turno la squadra indicata tocca **Tira i dadi**. Le animazioni si saltano toccando lo schermo; i riepiloghi vanno avanti da soli dopo qualche secondo.
4. Quando una squadra passa dal Via compare il **conto economico del giro**: incasso, costi variabili, costi fissi e utile di ogni attività, poi tasse a scaglioni e interessi. Non c'è timer: si prosegue con **Continua**. Toccando il nome di un'attività si apre il grafico del punto di pareggio.
5. **Menu del docente** (in basso a destra) mette la partita in pausa e permette di: saltare il turno, annullare l'ultima mossa, correggere i contanti di una squadra, terminare subito, abbandonare la partita.
6. Alla fine compaiono podio, classifica con il dettaglio del punteggio e grafico del patrimonio giro per giro.

La partita è salvata nel browser a ogni mossa: se la pagina si chiude o si ricarica, riaprendola si riprende dallo stesso punto (in pausa). Il salvataggio vale solo per quel browser su quel computer; "Abbandona la partita" lo cancella.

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
| `regole.ts` | capitale iniziale, stipendio, scaglioni delle tasse, prestiti, timer, numero di dadi |
| `tabellone.ts` | le 24 caselle e le 12 attività: prezzo d'acquisto, clienti, prezzo e costo per cliente, costi fissi |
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
