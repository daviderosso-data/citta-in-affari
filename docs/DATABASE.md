# Database

Database Postgres su Supabase, progetto in **regione europea**. Lo schema è scritto nelle migrazioni SQL della cartella `supabase/migrations/` (una per tappa): questo documento le riassume.

> **Stato:** le tabelle delle tappe c sono fatte e provate su un Supabase locale. Quelle segnate "tappa d" e "tappa e" sono ancora da scrivere.

## Chi accede

| Ruolo | Come entra | Cosa può fare |
|---|---|---|
| Docente (admin) | Email e password (Supabase Auth). L'account si crea dal pannello di Supabase: dall'app **non ci si può registrare** | Tutto, ma solo sui propri dati |
| Giocatore | Nessun account: link, QR o codice della partita | Non legge e non scrive nessuna tabella: usa solo le funzioni elencate sotto |

## Tabelle

| Tabella | Contenuto | Chi la legge |
|---|---|---|
| `admins` | Una riga per ogni utente di Supabase Auth (creata da sola) | il docente, la propria |
| `classes` | Classi create dal docente | il docente |
| `students` | Nickname, nome, cognome, classe | **solo il docente** |
| `rule_presets` | Regole salvate con un nome ("Partita corta") | il docente |
| `games` | Codice partita, modalità, classe, regole usate, stato (`attesa`, `in_corso`, `finita`), date | il docente |
| `game_seats` | Le pedine di una partita: giocatore, coppia o squadra. `position` decide ordine, colore e forma | il docente |
| `game_members` | Le persone dietro ogni pedina; impronta del token di riconnessione | il docente |
| `game_public` | Quello che tutti possono vedere di una partita: **solo nickname e numeri** | il docente; i giocatori con la funzione `stato_pubblico` |
| `blocked_words` | Parole non ammesse nei nickname | nessuno (solo la funzione di controllo) |
| `game_state` (tappa d) | Stato completo della partita (JSON del motore), salvato a ogni turno | solo il docente |
| `game_actions` (tappa d) | Azioni inviate dai giocatori | il docente; scrittura solo via funzione |
| `seat_results` (tappa e) | Per pedina: patrimonio giro per giro, attività, prestiti, tasse, posizione, punteggio, commento finale | il docente |
| `answers` (tappa e) | Per risposta: domanda, argomento, corretta o no, tempo di risposta | il docente |

## Relazioni

```
auth.users ── admins ──< classes ──< students
                 │           │           │
                 │           └──< games ─┼──< game_seats ──< game_members >── students
                 └──< rule_presets  │
                                    └── game_public (1 a 1)
```

- Una **pedina** (`game_seats`) può avere una persona (giocatore singolo), due (coppia) o più (squadra). Così i risultati arriveranno sempre ai singoli studenti.
- La cancellazione di una classe elimina **a cascata** studenti, partite, pedine e partecipazioni; quella di uno studente elimina le sue partecipazioni (e, dalla tappa e, i suoi risultati).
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
   - `esci_dalla_partita(codice, token)`: esce dalla sala d'attesa.
3. Del token di riconnessione il database conserva solo l'**impronta** (SHA-256): chi leggesse la tabella non potrebbe usarlo. Il token vero resta nel browser del giocatore.
4. `game_public` in sala d'attesa è scritta **dal database** (a ogni ingresso, uscita, spostamento o cambio di nickname). Contiene identificativi casuali, nickname e nomi delle squadre: mai nome e cognome, mai il token.
5. La registrazione libera è spenta (`enable_signup = false` in locale; online va spenta dal pannello: vedi README).

Limiti noti, accettati per semplicità:

- chi conosce il codice della partita può scegliere il nickname di un compagno. Il docente lo vede in sala d'attesa e può toglierlo;
- il codice ha 6 caratteri (887 milioni di combinazioni): è una protezione sufficiente per dati che contengono solo nickname.

## Aggiornamenti in tempo reale

- I telefoni e la lavagna rileggono `stato_pubblico` ogni 3 secondi.
- In più c'è un "campanello" (canale Realtime `partita:<id>`, evento `rileggi`) che dice a tutti di rileggere subito. Il campanello non porta dati: il contenuto arriva sempre e solo dal database.
- Lo schermo del docente ascolta i cambiamenti di `game_public` (ne ha il permesso) e suona il campanello.

## Privacy

- Dati raccolti: solo **nickname, nome e cognome**. Niente email, data di nascita, indirizzo IP salvato o identificativi del dispositivo, a parte l'impronta del token casuale.
- **Esportare:** dalla pagina della classe, "Esporta l'elenco (CSV)".
- **Cancellare definitivamente:** dalla pagina della classe, "Elimina" su uno studente oppure "Elimina la classe". La cancellazione è vera (non un "nascondi") e si porta via tutto quello che è collegato.

## Database locale per lo sviluppo

Serve Docker Desktop acceso. Le porte sono spostate a 55321-55329 (vedi `supabase/config.toml`).

| Comando | Cosa fa |
|---|---|
| `npx supabase start` | Accende il database locale e applica le migrazioni |
| `npx supabase db reset` | Lo svuota, riapplica le migrazioni e carica `supabase/seed.sql` |
| `npx supabase stop` | Lo spegne |
| `npm run finti -- CODICE 12` | Fa entrare 12 giocatori finti in una sala d'attesa (solo in locale) |

`supabase/seed.sql` (ignorato da git, parti da `seed.example.sql`) crea due docenti di prova e una classe di fantasia. `src/net/database.test.ts` verifica le regole di sicurezza su questo database; se è spento i test si saltano.
