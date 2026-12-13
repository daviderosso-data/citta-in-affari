# Città in Affari

Gioco da tavolo digitale in stile Monopoly, pensato per la classe: gli studenti comprano attività (bar, salone, pizzeria...), pagano tasse e interessi e rispondono a domande di calcolo. Si vince ragionando, non solo con la fortuna del dado.

- **Modalità Squadre:** fino a 4 squadre su un solo schermo (LIM).
- **Modalità Individuale:** fino a 9 giocatori, ognuno sul proprio telefono, con turni simultanei.
- **Durata:** 45 minuti al massimo.

Regolamento completo: [docs/REGOLE.md](docs/REGOLE.md).

## Stato del progetto

Il lavoro procede per tappe: vedi l'elenco in fondo a [CLAUDE.md](CLAUDE.md). Oggi sono pronti:

- il **motore di gioco** (regole, calcoli, simulazione) con i suoi test;
- la **modalità Squadre** sulla lavagna, avviata dal docente dall'area docente;
- il **database**: accesso del docente, classi e studenti, creazione della partita, ingresso degli studenti da link, QR o codice, sala d'attesa;
- la **modalità Individuale** fino a 9 giocatori: ognuno entra con il codice dal proprio PC (o telefono), la lavagna mostra tabellone e classifica;
- i **risultati**: classifica e commento finale salvati per ogni partita, risposte per argomento, classifica cumulativa della classe.

Tutto gira su **Railway**: un server Node (il sito e le funzioni per telefoni e docente) e un database PostgreSQL. Ogni partita nasce dall'area docente: senza database il sito mostra solo un avviso.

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

1. Nella prima schermata scegli quante squadre giocano (2, 3 o 4), scrivi i nomi e, se vuoi, i nickname dei componenti. A destra puoi cambiare durata, giri massimi, secondi per decidere, tempo per tirare i dadi, numero di dadi, come si comprano le attività (asta, domanda o prezzo pieno) e che cosa possono gestire i proprietari (prezzi e investimenti, solo prezzi, niente).
2. Tocca **Schermo intero** (consigliato sulla LIM) e poi **Avvia la partita**.
3. A ogni turno la squadra indicata tocca **Tira i dadi**. Se non lo fa entro il tempo scelto (un minuto, se non lo cambi) i dadi partono da soli. Le animazioni si saltano toccando lo schermo; i riepiloghi vanno avanti da soli dopo qualche secondo.
4. Il pulsante **Banca**, in alto, è sempre disponibile nel proprio turno: prima del lancio e durante le decisioni. Serve per chiedere o rimborsare un prestito, per esempio quando mancano i contanti per comprare.
5. Chi possiede almeno un'attività ha anche il pulsante **Gestione**, prima del lancio. Lì si sceglie il **prezzo** (da -20% a +20%: lo schermo mostra clienti e utile previsti) e si fa un **investimento** per turno: si paga, si risponde a una domanda e l'effetto è pieno con la risposta giusta, dimezzato con quella sbagliata. Tutto vale dal prossimo passaggio dal Via.
6. Negli angoli ci sono gli **Imprevisti**: domande difficili con premio (+500 €) o penale (-300 €). A metà dei lati lunghi i **Fornitori**: la risposta giusta abbassa i costi variabili di tutte le attività della squadra fino al prossimo passaggio dal Via.
7. Quando una squadra passa dal Via compare il **conto economico del giro**: incasso, costi variabili, costi fissi e utile di ogni attività, poi tasse a scaglioni e interessi. Non c'è timer: si prosegue con **Continua**. Toccando il nome di un'attività si apre il grafico del punto di pareggio.
8. **Menu del docente** (in basso a destra) mette la partita in pausa e permette di: saltare il turno, annullare l'ultima mossa, correggere i contanti di una squadra, terminare subito, abbandonare la partita.
9. Alla fine compaiono podio, classifica con il dettaglio del punteggio e grafico del patrimonio giro per giro.

La partita è salvata nel browser a ogni mossa: se la pagina si chiude o si ricarica, riaprendola si riprende dallo stesso punto (in pausa). Il salvataggio vale solo per quel browser su quel computer; "Abbandona la partita" lo cancella.

## Come provare il motore

```bash
npm test
```

Esegue tutti i test: movimento, acquisti, scontrini, passaggio dal Via, banca, imprevisti, fornitori, asta, quiz a raffica, prezzi, investimenti, tempo massimo del turno, eventi, conflitti nei turni simultanei, fine partita, più centinaia di partite simulate.

```bash
npm run simula
```

Simula 200 partite per ogni configurazione e stampa durata stimata, giri completati e attività vendute. Utile quando si cambiano i numeri in `src/content/`.

## Dove si cambiano i numeri

Tutti i contenuti stanno in `src/content/`:

| File | Contenuto |
|---|---|
| `regole.ts` | capitale iniziale, stipendio, scaglioni delle tasse, prestiti, timer, numero di dadi, premio e penale degli imprevisti, base e rilanci dell'asta, durata e percentuali del quiz a raffica, scalini di prezzo e clienti persi a ogni scalino |
| `tabellone.ts` | le 24 caselle e le 16 attività: prezzo d'acquisto, clienti, prezzo e costo per cliente, costi fissi |
| `domandeImprevisto.ts` | le domande difficili degli Imprevisti |
| `domandeFornitore.ts` | i quesiti del fornitore, ognuno con il suo sconto (10, 20 o 30%) |
| `domandeAcquisto.ts` | le domande di calcolo sulla scheda dell'attività |
| `domandeRaffica.ts` | le domande veloci del quiz a raffica (generate da tabelle di numeri) |
| `domandeBonus.ts` | domande facili del vecchio mazzo: le più brevi entrano nel quiz a raffica |
| `eventi.ts` | gli eventi di mercato |
| `investimenti.ts` | i 6 investimenti (costo ed effetti) e le loro domande |

Dopo ogni modifica lancia `npm test`: i test controllano anche che i contenuti siano coerenti (per esempio che ogni domanda abbia 4 risposte diverse).

## Area docente e sala d'attesa in locale

Serve [Docker Desktop](https://www.docker.com/products/docker-desktop/) acceso: il database gira sul tuo computer, non tocca niente online.

1. Accendi il database locale. La prima volta crea il database, sceglie una password a caso (la scrive in `.env.local`, che non finisce su GitHub), crea le tabelle e due docenti di prova con password casuali, scritte in `db/seed.sql` (anche questo resta solo sul tuo computer):

```bash
npm run db -- avvia
```

2. Avvia l'app con `npm run dev` e apri http://localhost:5173. In locale il server gira dentro `npm run dev`: non serve altro.

Come provare:

- **Docente:** "Area docente" → entra con `docente@citta.test` e la password che trovi in `db/seed.sql` → "Nuova partita" → "Apri la sala d'attesa".
- **Studente:** apri in un'altra finestra (meglio stretta, come un telefono) l'indirizzo `http://localhost:5173/g/CODICE` con il codice che vedi nella sala d'attesa, scegli un nickname e una squadra.
- **Tanti studenti insieme:** `npm run finti -- CODICE 12` fa entrare 12 giocatori finti.
- Tocca un nickname nella sala d'attesa per rinominarlo, spostarlo o toglierlo. In Squadre, "Inizia la partita" apre la partita sulla lavagna.

### Provare una partita individuale

1. Dall'area docente crea una partita scegliendo **Individuale** e apri la sala d'attesa.
2. In una finestra stretta apri `http://localhost:5173/g/CODICE` ed entra con un nickname: è il tuo "telefono".
3. Fai entrare degli avversari che giocano da soli:

```bash
npm run finti -- CODICE 6 gioca
```

4. Tocca "Inizia la partita" sulla lavagna. Sul telefono: "Tira il dado", rispondi alle domande, fai un'offerta in busta chiusa, prova "Banca" e "Le mie attività".
5. "Menu del docente" mette in pausa (anche i telefoni), salta il round, corregge i contanti o termina la partita. Se ricarichi la pagina della lavagna, la partita riprende in pausa da dove era.

In classe la pagina della lavagna deve restare **aperta e in primo piano** per tutta la partita: è lei che fa andare avanti il gioco.

### Provare risultati e classifiche

1. Gioca una partita come qui sopra e chiudila con "Menu del docente" → "Termina ora" (oppure aspetta la fine).
2. Sul telefono compaiono posizione, punteggio, **commento finale** e risposte per argomento.
3. Sulla lavagna tocca "Torna all'area docente": la partita è nell'elenco con il pulsante **Risultati** (classifica, "Dettagli" per ogni giocatore, risposte per argomento, esportazione CSV).
4. Dall'area docente, **Classifica** accanto alla classe: punti totali o media, tutte le partite o una sola modalità. Mostra solo i nickname, quindi si può proiettare.
5. Una partita **a squadre** creata dall'area docente salva i risultati quando finisce: sulla schermata finale compare "Risultati salvati" e il pulsante "Commenti delle squadre". Chi era entrato dal telefono vede lì il risultato della sua squadra.

### Provare le domande del docente

1. Area docente → **Domande**. La prima volta l'archivio è vuoto: **Copia le domande già pronte** (sono 207). Se le avevi già copiate, un riquadro propone di aggiungere quelle nuove.
2. Scegli il tipo (Imprevisto, Fornitore, Raffica): le domande sono divise in Facile, Normale, Difficile. I filtri **Argomento** e **Difficoltà** (con il numero di domande accanto) e la ricerca nel testo restringono l'elenco. Prova **Modifica**, **Elimina** e **Nuova domanda**.
3. Più domande insieme: **Copia le istruzioni per l'LLM**, incollale in ChatGPT/Claude/Gemini cambiando la prima riga ("20 domande di tipo raffica, difficoltà facile…"), incolla la risposta nel riquadro, **Controlla** e poi **Aggiungi**. Le domande con errori vengono elencate e non entrano; quelle già presenti si saltano. Un esempio di file è in `docs/domande-esempio.json`.
4. In **Nuova partita** scegli il livello delle domande: **Normale** (soprattutto normali, qualche facile, poche difficili) o **Difficile** (soprattutto difficili, qualche normale, pochissime facili). Escono le domande del tuo archivio.

### Provare la grafica 3D

1. Area docente → "Nuova partita" → "Squadre" → "Apri la sala d'attesa" → "Inizia la partita" → "Tira i dadi": i dadi rotolano in 3D e si fermano sul numero uscito.
2. "Menu del docente" → "Termina ora": nella classifica finale il podio è in 3D, con le pedine che ci cadono sopra.
3. Per tornare al 2D: "Menu del docente" → "Grafica semplificata", oppure la spunta in fondo alla pagina iniziale. Se il computer non ha WebGL succede da solo.

Il 3D si scarica solo quando serve (la prima volta i dadi compaiono un attimo in 2D).

Per ripartire da zero (cancella tutto il database locale): `npm run db -- azzera`. Per spegnerlo: `npm run db -- ferma`.

Se 5173 è occupata Vite usa 5174: in quel caso i giocatori finti si lanciano con `SITO=http://127.0.0.1:5174 npm run finti -- CODICE 6 gioca`.

## Mettere online (Railway)

Sul progetto Railway servono due servizi: il **sito** (c'è già, collegato al repository GitHub) e un database **PostgreSQL**. Questi passaggi li fai tu dal tuo account, una volta sola.

1. Nel progetto: **+ Create → Database → PostgreSQL**. Nelle impostazioni del database scegli la regione **EU West (Amsterdam)**: i dati degli studenti restano in Europa. Metti nella stessa regione anche il servizio del sito (Settings → Deploy → Region).
2. Nel servizio del **sito**, in **Variables**, aggiungi:
   - `DATABASE_URL` con valore `${{Postgres.DATABASE_URL}}` (Railway lo sostituisce con l'indirizzo vero del database; se il database ha un altro nome, usa quello al posto di `Postgres`);
   - `CODICE_DOCENTE` con un codice inventato da te, lungo almeno 8 caratteri. Serve solo per creare il tuo account.
3. Railway rilancia il sito. All'avvio il server crea da solo tabelle e regole di sicurezza (le "migrazioni" in `db/migrazioni/`).
4. Apri il sito → **Area docente** → **Crea l'account o cambia password**: scrivi il codice, la tua email e una password di almeno 10 caratteri.
5. Torna su Railway e **cancella la variabile `CODICE_DOCENTE`**: così nessun altro può creare account. Se un giorno dimentichi la password, la rimetti per qualche minuto e usi lo stesso modulo: con la stessa email la password cambia.
6. Controlla che sia tutto a posto. Il comando non fa l'accesso e non scrive niente:

```bash
npm run verifica -- https://citta-in-affari-production.up.railway.app
```

Deve finire con "0 da correggere". Controlla che il sito abbia il database, che le migrazioni ci siano, che nessuna tabella si legga senza accesso, che nessuno possa creare account, che il tempo reale funzioni e che nel codice del sito non ci sia l'indirizzo del database. I test di sicurezza veri girano sul database locale con `npm test`.

L'indirizzo del database (`DATABASE_URL`) contiene la sua password: sta solo nelle variabili di Railway e nel tuo `.env.local`, mai nel codice. Il server lo usa, il browser non lo vede mai.

### Prima di ogni lezione

- Apri il sito ed entra nell'area docente: se si apre, il database risponde. Oppure lancia `npm run verifica` come sopra.
- Costi: il piano Hobby di Railway costa 5 $ al mese e comprende 5 $ di consumo. Sito e database, con una classe, stanno di solito in quella cifra; il consumo si vede in **Usage**.
- La scheda del docente che fa da host deve restare in primo piano per tutta la partita.

Schema, regole di sicurezza e limiti noti: [docs/DATABASE.md](docs/DATABASE.md).

## Deploy su Railway

Il progetto è già predisposto: [railway.json](railway.json) dice a Railway di eseguire `npm run build` e poi `npm start`, che avvia il server (`server/index.ts`): serve la cartella `dist/` e, se c'è `DATABASE_URL`, le funzioni del database.

1. Pubblicare il codice su un repository GitHub (anche privato).
2. Su [railway.com](https://railway.com): **New Project → Deploy from GitHub repo** e scegliere il repository.
3. Nel servizio creato: **Settings → Networking → Generate Domain** per ottenere l'indirizzo pubblico.
4. Per il database: i passi di "Mettere online" qui sopra.

Da quel momento ogni `git push` sul ramo principale aggiorna il sito da solo.

Per provare in locale esattamente quello che gira su Railway:

```bash
npm run build
```

```bash
npm start
```

Poi apri http://localhost:3000. Così parte senza database (si vede solo un avviso); per provarlo con il database locale: `npx tsx --env-file=.env.local server/index.ts`.
