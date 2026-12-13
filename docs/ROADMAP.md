# Roadmap

L'MVP implementa il **livello 1**. Qui sono raccolti il piano di lavoro aggiornato, i livelli successivi e le idee rimandate. Nel codice i livelli sono interruttori in `rules.features`.

## Nuova grafica (richiesta del 13 dicembre 2026)

Il docente ha chiesto una grafica "più stimolante e colorata, con sprite, animazioni 3D e immagini", adatta a ragazzi delle superiori, e poi una lavagna **meno piena di informazioni**. Fra i bozzetti in `bozzetti/` ha scelto la versione **essenziale**; lo stile è "città arcade" (quello "insegne al neon" resta nei bozzetti come alternativa).

Cosa non cambia: regole, motore, durata della partita (ogni effetto dura al massimo 2 secondi e si salta con un tocco), leggibilità per i DSA (stesso carattere, numeri separati dal testo, forma e colore insieme), "grafica semplificata" che spegne tutto.

| Tappa | Contenuto | Stato |
|---|---|---|
| f2 | Stile essenziale sulla lavagna: tavolozza, sfondo, pulsanti con rilievo, caselle con disegno e nome, colonna laterale con i soli contanti, asta ridisegnata | fatta |
| f3 | Stessa tavolozza e stesso sfondo su telefono e area docente (`src/pagine.css`); disegno dell'attività nei lotti dell'asta sul telefono; domande della lavagna con premio e penale in due etichette e testo più grande quando la domanda è corta; saltello delle pedine a ogni casella. Conto del Via e Gestione hanno i colori nuovi ma la stessa disposizione: sono i due momenti in cui si fanno i conti, e togliere numeri lì va deciso con il docente | fatta |
| f4 | Effetti animati: contanti che scorrono con la variazione e una moneta accanto ("+500 €"), coriandoli sulla risposta giusta, timbro "Venduto" nel riepilogo dell'asta, balzo della casella comprata. Lavagna e telefono; si spengono con la grafica semplificata | fatta |
| f5 | Personaggi: ogni pedina è la sua forma colorata con una faccia e tre espressioni (sereno, felice, triste), disegnate nel codice e non con Gemini: così restano uguali forma e colore e vanno bene tutte e 9 le pedine. L'espressione segue il patrimonio | fatta |
| f6 | Carte illustrate per imprevisti, fornitori, eventi e investimenti: 22 disegni nuovi fatti con Gemini (due fogli, ritagliati con `scripts/ritaglia-icone.py`) | fatta |
| f7 | Città 3D sulla lavagna, nel pannello "Tira i dadi" della modalità Squadre: un lotto per attività, i negozi spuntano quando vengono comprati, con la tenda del colore della squadra e il suo personaggio sul tetto. Nella lavagna della modalità Individuale non c'è (il pannello è pieno delle schede dei giocatori) | fatta |

Suoni: restano fuori finché il docente non li chiede.

## Revisione delle regole (richieste del 12 dicembre 2026)

Dopo la prova della tappa b il docente ha chiesto un gioco con più domande e più gestione. Le novità si inseriscono **prima del database** (tappa c): il database salva regole, risposte e risultati, quindi conviene costruirlo sulle regole definitive; e la modalità Individuale (tappa d) nasce direttamente con le regole nuove, senza rifare il lavoro due volte.

Ogni sotto-tappa segue il metodo di sempre: prima motore e test, poi simulazione della durata, poi schermate, poi un commit.

| Tappa | Contenuto | Richieste |
|---|---|---|
| **b2** ✅ fatta. Nuovo modello economico e conto del Via | Ogni attività ha clienti per giro, prezzo del servizio, costo variabile per cliente e costi fissi. Conto del Via completo (incassi, costi variabili, costi fissi, investimenti, perdite, tasse) per tutte le attività. Tasse progressive a scaglioni fino al 43%. Al Via nessun timer e nessun avanzamento automatico. Grafico del punto di pareggio sulla scheda dell'attività. | 7, 4c |
| **b3** ✅ fatta. Nuovo tabellone e nuovo turno | Imprevisti nei 4 angoli, via banche e domande bonus, 4 attività nuove (16 in tutto). Imprevisto = domanda difficile con bonus o malus. Fornitore = risposta giusta abbassa i costi variabili di tutte le attività del 10, 20 o 30%. Banca sempre disponibile nel proprio turno. Durata massima del turno scelta dal docente: allo scadere i dadi partono da soli. | 2, 3, 4, 8 |
| **b4** ✅ fatta. Asta e quiz a raffica | Un'attività libera non si compra più direttamente: parte un'asta. Chi vince risponde a domande una dopo l'altra per un tempo scelto dal docente (30-60 secondi): ogni risposta giusta -5% sul prezzo, ogni sbagliata +5%. | 5, 6 |
| **b5** ✅ fatta. Investimenti e prezzi | Investimenti nelle proprie attività, presentati come quiz. Prezzo dei servizi scelto dal proprietario, con clienti che reagiscono a prezzo, qualità e quantità. | 4a, 4b |
| **c, d, e** | Come prima, ma sulle regole nuove: i preset del docente comprendono i nuovi parametri; in Individuale asta, quiz e gestione avvengono sui telefoni. | |
| **f** Grafica | **3D fatto** (dadi in Squadre, podio con la città, "grafica semplificata"). Illustrazioni delle 16 attività: create con Gemini in un foglio 4 × 4, da ritagliare con `scripts/ritaglia-icone.py`. In origine: illustrazioni create con Gemini (attività, carte, pedine) e poi 3D. Le illustrazioni delle attività si possono anticipare dopo la b3, quando il tabellone è definitivo: farle prima vorrebbe dire rifarle. | 1 |
| **g** | Deploy completo. Fatto: il sito è su Railway; su scelta del docente anche il database sta su Railway (PostgreSQL in EU West) e Supabase è stato tolto: il nostro server (`server/`) fa da porta al database con le stesse regole di sicurezza, gestisce l'accesso del docente e il campanello in tempo reale. Provato in locale con una partita individuale completa. Online (13 dicembre 2026): PostgreSQL su Railway, account docente creato, `CODICE_DOCENTE` tolta, `npm run verifica` senza avvisi, partita di prova fatta dal docente. Dopo: niente più partita veloce, archivio domande del docente con livello Normale/Difficile. | fatto |

### Come sono state interpretate le richieste

Dove la richiesta lasciava più strade è stata scelta la più semplice. Sono proposte: vanno confermate prima di scrivere il codice.

1. **Tabellone.** I 4 angoli sono tutti Imprevisti, quindi il Via lascia l'angolo: va a metà del lato sinistro, con la Sosta libera di fronte, a metà del lato destro. I Fornitori restano a metà dei lati lunghi. Le altre 16 caselle sono attività. Attività nuove proposte: Pasticceria, Cocktail bar, Centro unghie, Profumeria. *(Cambiato il 13 dicembre 2026: Via nell'angolo e un Imprevisto al posto della Sosta libera, vedi REGOLE.md punto 83.)*
2. **Imprevisto.** Ogni carta ha una situazione e una domanda a più passaggi. Risposta giusta: bonus in euro. Sbagliata o tempo scaduto: malus in euro. Le domande facili del vecchio mazzo "bonus" passano al quiz a raffica.
3. **Fornitore.** Lo sconto sulle forniture vale fino al prossimo passaggio dal Via e non si somma: resta il migliore. La percentuale (10, 20, 30) dipende dalla difficoltà della domanda. Risposta sbagliata: nessun effetto.
4. **Banca.** Un pulsante "Banca" è sempre presente nel proprio turno, prima del lancio e durante le decisioni.
5. **Durata del turno.** Il turno comincia con una fase di gestione (banca, investimenti, prezzi). Se la squadra non tira entro il tempo scelto dal docente, i dadi partono da soli. *Nella tappa b3 è stata scelta la strada più semplice:* il tempo massimo vale solo per questa fase; le decisioni dopo il lancio tengono il loro timer e il conto del Via resta senza timer. Da rivedere con il docente.
6. **Asta.** In Squadre, sulla LIM: asta al rialzo, ogni squadra ha il suo pulsante di rilancio e un conto alla rovescia che riparte a ogni rilancio. In Individuale, sui telefoni: offerta in busta chiusa, una sola per giocatore, vince la più alta. Partecipano tutti, non solo chi è arrivato sulla casella. Base d'asta sotto il prezzo di listino, da tarare con la simulazione.
7. **Quiz a raffica.** Domande di calcolo veloce generate dal programma. Lo sconto o il sovrapprezzo si accumula fino a un massimo del 25% in più o in meno.
8. **Investimenti.** Si fanno nel proprio turno, uno per turno. Ogni investimento ha un costo e un effetto (clienti, costi fissi, costi variabili, qualità). Prima di confermare arriva una domanda di calcolo su quell'investimento: risposta giusta, effetto pieno; sbagliata, effetto dimezzato. Due famiglie: **qualità** (per esempio il super parrucchiere, la campagna social) e **quantità** (per esempio la nuova insegna).
9. **Prezzi.** Il proprietario sceglie tra 5 livelli (da -20% a +20% sul listino). Prezzo più alto, meno clienti. La qualità attenua la perdita di clienti; gli investimenti in quantità abbassano il valore percepito, e con lui il prezzo che i clienti accettano. Lo scontrino pagato da chi capita sull'attività segue il prezzo scelto.
10. **Tasse progressive.** A scaglioni, come l'IRPEF: la parte di utile che supera una soglia paga l'aliquota più alta, fino al 43%. Soglie e aliquote stanno in `src/content/regole.ts` e si possono cambiare.
11. **Interruttori.** Asta, quiz a raffica, investimenti, prezzi e tasse progressive sono interruttori nelle regole: il docente può spegnerli per una partita più semplice o più breve.

### Rischio principale: la durata

Oggi un turno a Squadre dura in media circa 30 secondi e in 45 minuti si fanno 5 giri. Con asta, quiz a raffica e gestione, un turno su un'attività libera può superare il minuto e mezzo. Stima a mano, non ancora misurata: **2 o 3 giri in 45 minuti**. Con così pochi passaggi dal Via gli investimenti e i prezzi avrebbero poco tempo per mostrare i loro effetti.

**Misura dopo la tappa b2** (200 partite simulate, 4 squadre, 2 dadi). Il solo conto del Via senza timer, stimato in 40 secondi di lettura, porta la partita da 34,7 a 43,0 minuti di media (massimo 49,1): il margine sui 45 minuti è già finito, prima ancora di asta, quiz a raffica e investimenti. Circa una partita su 15 finisce per tempo invece che per giri. In Individuale, con 25 secondi a round, si passa da 32,7 a 43,4 minuti.

**Misura dopo la tappa b3** (200 partite simulate). Con imprevisti a domanda, banca e gestione prima del lancio, una partita da 5 giri a Squadre arrivava a 46,4 minuti di media, con 4 partite su 5 chiuse dal tempo invece che dai giri. Per questo i giri massimi di default sono scesi a **4 in Squadre** (41,5 minuti di media, massimo 48,5; 10 attività vendute su 16; 7 domande a squadra) e a **7 in Individuale** (44,1 minuti, massimo 46,2). Il margine per asta e quiz a raffica (b4) resta molto stretto: probabilmente serviranno 3 giri, oppure la partita su due lezioni.

**Misura dopo la tappa b4** (200 partite simulate). Ogni asta con quiz a raffica da 30 secondi costa circa un minuto. A Squadre, con 4 giri, la partita arriva a 45,8 minuti di media (massimo 49,9) e finisce quasi sempre per tempo: i giri massimi di default sono scesi a **3 in Squadre** (37,4 minuti di media, massimo 45,1; 13 attività vendute su 16, pagate in media il 73% del listino; a squadra 2-3 domande "lunghe" e 14 risposte nel quiz a raffica) e a **6 in Individuale** (42,3 minuti, massimo 46,2; tutte le 16 attività vendute). Con il quiz da 60 secondi a Squadre si sale a 41,3 minuti. Con 3 giri l'ultima squadra passa dal Via solo 2 volte: per la tappa b5 (investimenti e prezzi, che mostrano i loro effetti al Via) resta aperta la scelta fra partita breve e partita su due lezioni.

**Misura dopo la tappa b5** (200 partite simulate). A Squadre la gestione si fa alla LIM prima del lancio e costa tempo: un cambio di prezzo 10-20 secondi, un investimento con la sua domanda 30-60 secondi. Se una squadra su quattro fa gestione nel suo turno, la partita da 3 giri passa da 37,4 a **41,3 minuti di media (massimo 47,4)**, con circa un investimento e 3 prezzi cambiati a partita per squadra. Il timer di default è sceso a **43 minuti** perché, chiudendo a fine round, con 45 qualche partita superava i 50; se quasi tutte le squadre fanno gestione a ogni turno la media sale a 45 minuti (massimo 49,5) e la partita finisce per tempo più che per giri. In Individuale la gestione si fa dal telefono mentre il round va avanti e non allunga la partita: **42,1 minuti** (massimo 46,0), 5 investimenti a testa. Resta vero che con 3 giri un investimento fatto tardi non fa in tempo a ripagarsi: da verificare in classe se serve la partita su due lezioni.

Ogni sotto-tappa aggiorna la simulazione (`npm run simula`) con i nuovi tempi, prima di disegnare le schermate. Se i giri restano pochi, le leve sono:

- asta e quiz corti (20-30 secondi), tetto al turno di 2 minuti;
- conto economico a fine di ogni round per tutti, invece che solo al passaggio dal Via;
- partita su due lezioni, riprendendo dal salvataggio;
- in Individuale il problema è minore, perché tutti giocano insieme.

### Contenuti da scrivere e da far rivedere al docente

- Domande difficili per gli Imprevisti (a più passaggi): **scritte 18, da rivedere** (`src/content/domandeImprevisto.ts`).
- Domande per i Fornitori su tre livelli di difficoltà: **scritte 18, da rivedere** (`src/content/domandeFornitore.ts`).
- Schede delle 16 attività con clienti, prezzo, costo variabile e costi fissi: **fatte, da rivedere** le 4 nuove (Pasticceria, Centro unghie, Cocktail bar, Profumeria).
- Catalogo degli investimenti: **scritti 6, da rivedere** (`src/content/investimenti.ts`), uguali per tutte le attività; le varianti per tipo di attività (per esempio "super parrucchiere" solo per il Salone) sono rimandate. Le domande sono generate dai numeri dell'attività (5 tipi).

## Livello 2: gestire l'attività

| Idea | Interruttore | In breve |
|---|---|---|
| Prezzi decisi dai proprietari | `ownerPricing` | **Anticipato alla tappa b5** (vedi sopra) |
| Dipendenti | `employees` | Assumere aumenta incasso e costi fissi: quando conviene? In parte anticipato come investimento ("super parrucchiere") |
| Miglioramenti | `investments` | **Anticipato alla tappa b5** come investimenti |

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
