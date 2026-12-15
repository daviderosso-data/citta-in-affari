# Database

Database PostgreSQL su **Railway**, in **regione europea** (EU West, Amsterdam). Lo schema è scritto nelle migrazioni SQL della cartella `db/migrazioni/` (una per tappa), che il server applica da solo all'avvio, in ordine, una volta sola (`meta.migrazioni`): questo documento le riassume.

Fino alla tappa f il database era su Supabase; con la tappa g il docente ha scelto di tenere tutto su Railway. Le tabelle, le regole e le funzioni sono rimaste le stesse: al posto dei servizi di Supabase ora c'è il nostro server (`server/`), che fa tre cose:

- **fa da porta al database** (`/api/tabella`, `/api/rpc/<funzione>`): per ogni richiesta apre una transazione, si presenta come `anon` (chi non ha fatto l'accesso) o `authenticated` con l'identificativo del docente, e lascia decidere alle regole RLS del database. Le tabelle e le colonne si scrivono solo da un elenco fisso e i valori passano sempre come parametri (`server/tabella.ts`, con i suoi test);
- **fa entrare il docente** (`/api/accesso`, `/api/esci`, `/api/registrazione`): password cifrate con bcrypt nel database (`auth.users`), sessione con un token casuale di cui il database conserva solo l'impronta (`interno.sessioni`, 30 giorni), al massimo 10 tentativi in 10 minuti per indirizzo;
- **suona il campanello** (`/api/eventi`): vedi "Aggiornamenti in tempo reale".

> **Stato:** tutte le tabelle (tappe c, d, e) sono fatte e provate su un PostgreSQL 16 locale (`npm run db -- avvia`).

## Chi accede

| Ruolo | Come entra | Cosa può fare |
|---|---|---|
| Docente (admin) | Email e password. L'account si crea dall'area docente **solo** se sul server c'è la variabile `CODICE_DOCENTE` e si conosce quel codice; senza la variabile nessuno può registrarsi | Tutto, ma solo sui propri dati |
| Giocatore | Nessun account: link, QR o codice della partita | Non legge e non scrive nessuna tabella: usa solo le funzioni elencate sotto |

## Tabelle

| Tabella | Contenuto | Chi la legge |
|---|---|---|
| `admins` | Una riga per ogni account docente di `auth.users` (creata da sola) | il docente, la propria |
| `classes` | Classi create dal docente | il docente |
| `students` | Nickname, nome, cognome, classe | **solo il docente** |
| `rule_presets` | Regole salvate con un nome ("Partita corta") | il docente |
| `games` | Codice partita, modalità, classe, regole usate, stato (`attesa`, `in_corso`, `finita`), date; in `domande` la copia delle domande scelte alla creazione (null = quelle già pronte) | il docente |
| `game_seats` | Le pedine di una partita: giocatore, coppia o squadra. `position` decide l'ordine; `pedina` (0-35) personaggio e colore: personaggio = `pedina % 9`, unico nella partita (alla creazione il primo libero) | il docente |
| `game_members` | Le persone dietro ogni pedina; impronta del token di riconnessione | il docente |
| `game_public` | Quello che tutti possono vedere di una partita: **solo nickname e numeri**. Ha un numero di versione che cresce a ogni pubblicazione | il docente; i giocatori con la funzione `vista_pubblica` |
| `blocked_words` | Parole non ammesse nei nickname | nessuno (solo la funzione di controllo) |
| `game_state` | Partita individuale: stato completo (JSON del motore, con le risposte giuste), salvato a ogni mossa; `host_id` dice quale scheda del browser la sta conducendo | **solo il docente** |
| `game_actions` | Partita individuale: le mosse lasciate dai giocatori, in ordine di arrivo | il docente; si scrivono solo con la funzione `invia_azione` |
| `seat_results` | Una riga per pedina di una partita finita: posizione, punteggio, patrimonio, risposte corrette, commento finale, e in `details` i numeri di contorno (contanti, prestiti, tasse, interessi, attività, patrimonio giro per giro, risposte per argomento). Nessun nome | il docente; il giocatore solo la propria riga, con `mio_risultato` |
| `answers` | Una riga per ogni domanda ricevuta: round, tipo di domanda, argomento, corretta o no, tempo di risposta | il docente |
| `domande` | Archivio delle domande del docente: tipo (`imprevisto`, `fornitore`, `raffica`), difficoltà (`facile`, `normale`, `difficile`), argomento, testo, da 2 a 4 risposte, la giusta, spiegazione. `n` dà l'ordine di inserimento. Limiti controllati dal database (testo 80 caratteri per la raffica e 210 per gli altri, risposte di 24, spiegazione di 200, al massimo 3.000 domande per docente) | **solo il docente** |

## Relazioni

```
auth.users ── admins ──< classes ──< students
                 │           │           │
                 │           └──< games ─┼──< game_seats ──< game_members >── students
                 └──< rule_presets  │
                                    ├── game_public (1 a 1)
                                    ├── game_state (1 a 1, solo Individuale)
                                    ├──< game_actions
                                    ├──< seat_results  (una per pedina, a partita finita)
                                    └──< answers       (una per domanda)
```

- Una **pedina** (`game_seats`) può avere una persona (giocatore singolo), due (coppia) o più (squadra). Così i risultati arriveranno sempre ai singoli studenti.
- La cancellazione di una classe elimina **a cascata** studenti, partite, pedine, partecipazioni e risultati.
- La cancellazione di uno studente elimina le sue partecipazioni. Se dietro una pedina di una partita finita non resta nessuno, spariscono anche i risultati e le risposte di quella pedina; lo stato salvato e la vista pubblica di quelle partite (che contenevano il nickname) vengono tolti.
- Uno studente può essere messo solo in partite della propria classe (lo controlla il database).

## Regole di sicurezza (RLS)

Tutte le tabelle hanno la Row Level Security attiva.

1. **Il docente** vede e modifica solo le righe che gli appartengono (le sue classi, i loro studenti, le sue partite). Un secondo docente non vede niente del primo.
2. **Il giocatore non ha nessun permesso sulle tabelle.** Usa queste funzioni, che controllano tutto dentro il database:
   - `trova_partita(codice)`: dice se il codice esiste e restituisce l'identificativo casuale della partita;
   - `stato_pubblico(partita)`: la vista pubblica (pedine, nickname, numeri). Serve l'identificativo casuale: senza codice non si può curiosare fra le partite degli altri;
   - `elenco_nickname(codice)`: per "scegli il tuo nome", **solo i nickname** della classe non ancora entrati, e solo finché la sala d'attesa è aperta;
   - `entra_in_partita(codice, nickname, nome, cognome, token, pedina)`: controlla il codice, valida il nickname (2-16 caratteri: lettere, numeri, spazio, punto, trattino) e rifiuta quelli offensivi, ritrova lo studente o lo crea (in questo caso servono nome e cognome), assegna la pedina. In Squadre si entra nella squadra scelta; in Individuale si riceve una pedina e, quando sono finite, si va in coppia;
   - `riprendi_partita(codice, token)`: chi era già entrato da quel telefono ritrova la sua pedina, anche a partita iniziata;
   - `esci_dalla_partita(codice, token)`: esce dalla sala d'attesa;
   - `scegli_pedina(codice, token, pedina)`: in Individuale, finché la sala d'attesa è aperta, cambia personaggio e colore della propria pedina (ricavata dal token); un personaggio già preso da un altro è rifiutato (`pedina_occupata`);
   - `vista_pubblica(partita, dopo)`: come `stato_pubblico`, con il numero di versione e da quanti millisecondi è stata pubblicata (serve ai conti alla rovescia). Se la versione è ancora `dopo`, risponde solo con il numero;
   - `invia_azione(codice, token, mossa)`: lascia una mossa per l'host, solo a partita in corso. La pedina la ricava il database dal token: quello che il giocatore scrive nella mossa su chi è, o sull'orario, viene buttato. Passano solo le mosse da giocatore (pronto, risposta, banca, prezzo, investimento, offerta, rinuncia): mai i comandi del docente. Al massimo 12 mosse in 3 secondi per pedina;
   - `mio_risultato(codice, token)`: a partita finita, posizione, punteggio, commento e risposte per argomento **della propria pedina**. Quello degli altri non si può chiedere.
3. Del token di riconnessione il database conserva solo l'**impronta** (SHA-256): chi leggesse la tabella non potrebbe usarlo. Il token vero resta nel browser del giocatore.
4. `game_public` in sala d'attesa è scritta **dal database** (a ogni ingresso, uscita, spostamento o cambio di nickname). Contiene identificativi casuali, nickname e nomi delle squadre: mai nome e cognome, mai il token.
5. **A partita individuale in corso** `game_public` la scrive lo schermo del docente (l'host), che ci mette lo stato di gioco *senza* quello che permetterebbe di barare: le risposte giuste e le spiegazioni delle domande ancora aperte, le offerte in busta chiusa prima dell'apertura, il generatore dei dadi e l'ordine dei mazzi (`src/game/public.ts`, con i suoi test). Lo stato vero sta in `game_state`, che i giocatori non possono leggere.
6. **I risultati li scrive solo il docente**, con la funzione `salva_risultati(partita, pedine, risposte)`: in un colpo solo riscrive risultati e risposte e segna la partita come finita. Si può richiamare (l'ultima chiamata vince) e scarta le pedine che non sono di quella partita. Gira con i permessi di chi la chiama: per un altro docente la partita "non esiste".
7. **Classifiche:** `classifica_classe(classe, modalità)` e `argomenti_classe(classe, partita)` sono solo per il docente e restituiscono **nickname e numeri**, mai nome e cognome.
8. Nessuno può registrarsi da solo: il modulo "Crea l'account o cambia password" funziona solo con il codice della variabile `CODICE_DOCENTE` (almeno 8 caratteri), da togliere dopo aver creato l'account. Con un'email già presente la password cambia e le sessioni aperte si chiudono.
9. Le tabelle del server (`auth.users`, `interno.sessioni`, `meta.migrazioni`) non sono raggiungibili da `/api/tabella`, che conosce solo le 14 tabelle dell'app.

Limiti noti, accettati per semplicità:

- chi conosce il codice della partita può scegliere il nickname di un compagno. Il docente lo vede in sala d'attesa e può toglierlo;
- il codice ha 6 caratteri (887 milioni di combinazioni): è una protezione sufficiente per dati che contengono solo nickname;
- l'elenco delle domande già pronte (con le soluzioni) fa parte del programma che arriva sul telefono, come in qualsiasi quiz che funziona nel browser: uno studente molto esperto potrebbe cercarle nel codice. Le domande scritte dal docente invece restano nel database (`domande` e `games.domande`) e arrivano ai giocatori una alla volta, senza la risposta finché la domanda è aperta. I *dati* della partita invece non contengono mai la risposta di una domanda aperta, e l'ordine delle risposte cambia ogni volta.

## Aggiornamenti in tempo reale

- I telefoni e la lavagna rileggono `vista_pubblica` ogni 3 secondi; se non è cambiato niente la risposta è di pochi byte.
- In più c'è un "campanello" che dice a tutti di rileggere subito. Quando cambia `game_public` o arriva una mossa in `game_actions`, un trigger del database manda un avviso (`pg_notify`, canale `citta_eventi`, testo `partita:<id>` o `mosse:<id>`); il server lo gira a chi sta ascoltando quel canale con `/api/eventi` (Server-Sent Events). Il campanello non porta dati: il contenuto arriva sempre e solo dalle funzioni del database.
- Se il campanello si interrompe (rete, riavvio del server) il gioco va avanti lo stesso con le riletture ogni 3 secondi (ogni secondo per l'host).

### Partita individuale: chi fa che cosa

```
telefono ── invia_azione ──> game_actions ──(avviso in tempo reale + controllo ogni secondo)──> schermo del docente
                                                                                                    │ applica la mossa con il motore
telefono <── vista_pubblica <── game_public <── pubblica la vista senza risposte ───────────────────┤
                                                game_state  <── salva lo stato completo ────────────┘
```

- **Comanda lo schermo del docente** (host): è l'unico che applica le regole. Un telefono non può cambiare niente da solo: può solo lasciare una mossa, che l'host accetta o scarta.
- L'host va avanti da solo quando serve (dadi quando tutti sono pronti, tempo scaduto, round successivo): la logica è in `src/game/regia.ts`.
- **Se la pagina del docente si ricarica** la partita riprende dall'ultimo salvataggio, in pausa. Se viene aperta in una seconda scheda, la conduce l'ultima aperta e la prima si ferma da sola.
- A partita finita lo stato diventa `finita`, le mosse vengono cancellate e sui telefoni resta la classifica.

## Privacy

- Dati raccolti: solo **nickname, nome e cognome**. Niente email, data di nascita, indirizzo IP salvato o identificativi del dispositivo, a parte l'impronta del token casuale.
- **Esportare:** dalla pagina della classe, "Esporta l'elenco (CSV)"; dalla pagina dei risultati di una partita, "Esporta i risultati (CSV)". Sono gli unici due posti, con la pagina della classe, in cui compaiono nome e cognome.
- **Risultati e commenti** non contengono nomi: sono legati alla pedina, e chi c'era dietro lo dice solo `game_members`.
- **Cancellare definitivamente:** dalla pagina della classe, "Elimina" su uno studente oppure "Elimina la classe"; dall'area docente, "Elimina" su una partita. La cancellazione è vera (non un "nascondi") e si porta via tutto quello che è collegato, risultati compresi.

## Database locale per lo sviluppo

Serve Docker Desktop acceso. Il database è un PostgreSQL 16 in un contenitore (`citta-in-affari-db`, porta 55432, solo su questo computer).

| Comando | Cosa fa |
|---|---|
| `npm run db -- avvia` | Accende il database locale (la prima volta lo crea e scrive `DATABASE_URL` in `.env.local`), applica le migrazioni e, se non ci sono docenti, carica `db/seed.sql` |
| `npm run db -- azzera` | Cancella tutto, riapplica le migrazioni e ricarica `db/seed.sql` |
| `npm run db -- ferma` | Lo spegne (i dati restano) |
| `npm run finti -- CODICE 12` | Fa entrare 12 giocatori finti in una sala d'attesa (solo in locale, con `npm run dev` acceso) |
| `npm run finti -- CODICE 8 gioca` | Come sopra, e poi i finti giocano da soli la partita individuale |

`db/seed.sql` (ignorato da git; la prima volta lo crea lo script da `seed.example.sql`, con password casuali) crea due docenti di prova e una classe di fantasia. `src/net/database.test.ts` avvia il server su una porta libera e verifica le regole di sicurezza su questo database; se è spento i test si saltano. Lo script rifiuta qualsiasi `DATABASE_URL` che non sia sul computer stesso.
