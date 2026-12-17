// "Host" della modalità Individuale: lo schermo del docente conduce la partita.
//   - legge le mosse che i giocatori lasciano nel database e le applica con il motore;
//   - muove da solo quando serve (dadi, tempo scaduto, round successivo): vedi src/game/regia.ts;
//   - a ogni cambiamento salva lo stato completo e pubblica la vista per i telefoni.
// Se la pagina viene ricaricata, la partita riparte dall'ultimo salvataggio, in pausa.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { contenutoPartita, TEMPI_REGIA } from '../../content';
import { attesaProssima, attesi, createGame, elapsedAt, muovi, nuovaRegia, publicState, resumeSaved, ripresa } from '../../game';
import type { Content, Mossa, Pronto, Regia, SeatId, Togli } from '../../game';
import { chiConduce, leggiAzioni, leggiSalvataggio, pedineDellaPartita, prendiConduzione, pubblica, pulisciAzioni, salvaStato } from '../../net/host';
import { salvaRisultati } from '../../net/risultati';
import { db } from '../../net/client';
import type { PartitaDb, PubblicoGioco } from '../../net/tipi';

/** Ogni quanto si controlla se sono arrivate mosse (oltre all'avviso in tempo reale). */
const CONTROLLO_MOSSE_MS = 1000;
/** Ogni quanto si controlla che la partita non sia stata aperta in un'altra scheda. */
const CONTROLLO_CONDUZIONE_MS = 3000;

/** Le mosse che un telefono può mandare: le stesse ammesse dal database. */
const DA_GIOCATORE = new Set([
  'PRONTO',
  'BUY_DECISION',
  'ANSWER',
  'BANK',
  'SET_PRICE',
  'INVEST',
  'INVEST_ANSWER',
  'BID',
  'AUCTION_PASS',
  'RAPID_ANSWER',
]);

export interface Conduzione {
  /** carico = sto aprendo; persa = la partita è aperta in un'altra scheda. */
  stato: 'carico' | 'attiva' | 'persa' | 'errore';
  regia: Regia | null;
  content: Content;
  /** Una mossa del docente (pausa, correzioni, fine). */
  dispatch: (mossa: Mossa) => void;
  /** Il docente toglie un giocatore: esce subito se si è prima del lancio, altrimenti al prossimo. */
  togli: (seatId: SeatId) => void;
  /** false quando l'ultimo salvataggio non è riuscito (si riprova da soli). */
  inRete: boolean;
  messaggio: string;
}

function vistaPubblica(r: Regia): PubblicoGioco {
  return {
    fase: 'gioco',
    modo: 'individuale',
    stato: publicState(r.gioco),
    trascorso: elapsedAt(r.gioco, Date.now()),
    pronti: r.pronti,
    attesi: attesi(r, TEMPI_REGIA),
  };
}

export function useHost(partita: PartitaDb): Conduzione {
  const content = useMemo(() => contenutoPartita(partita.rules.deckId, partita.domande), [partita.rules.deckId, partita.domande]);
  const [stato, setStato] = useState<Conduzione['stato']>('carico');
  const [regia, setRegia] = useState<Regia | null>(null);
  const [inRete, setInRete] = useState(true);
  const [messaggio, setMessaggio] = useState('');

  // La verità sta qui (non nello stato di React): le mosse arrivano anche fuori dai render.
  const rif = useRef({
    hostId: crypto.randomUUID(),
    regia: null as Regia | null,
    ultimaAzione: 0,
    pubblicata: null as Regia | null,
    salvata: null as { regia: Regia; ultimaAzione: number } | null,
    chiusa: partita.status === 'finita',
    ferma: false,
  });

  const applica = useCallback(
    (mossa: Mossa | Pronto | Togli, daGiocatore: boolean) => {
      const prima = rif.current.regia;
      if (!prima || rif.current.ferma) return;
      const dopo = muovi(prima, mossa, Date.now(), content, daGiocatore);
      if (dopo === prima) return;
      rif.current.regia = dopo;
      setRegia(dopo);
    },
    [content],
  );

  // ── Apertura: riprende il salvataggio oppure crea la partita con le pedine della sala d'attesa.
  useEffect(() => {
    let vivo = true;
    const r = rif.current;
    (async () => {
      const salvato = await leggiSalvataggio(partita.id);
      let regiaIniziale: Regia;
      let ultima = 0;
      if (salvato) {
        // Il tempo passato a pagina chiusa non consuma la partita: si riparte in pausa.
        regiaIniziale = ripresa({ ...salvato.regia, gioco: resumeSaved(salvato.regia.gioco, Date.now()) });
        ultima = salvato.ultimaAzione;
      } else {
        const pedine = await pedineDellaPartita(partita.id);
        if (pedine.length < 2) throw new Error('Servono almeno due giocatori per iniziare.');
        const seme = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
        const gioco = createGame(
          partita.rules,
          pedine.map((p) => ({ id: p.id, name: p.nome, color: p.pedina })),
          content,
          seme,
          Date.now(),
        );
        regiaIniziale = nuovaRegia(
          gioco,
          TEMPI_REGIA,
          pedine.filter((p) => !p.conTelefono).map((p) => p.id),
        );
      }
      if (!vivo) return;
      await prendiConduzione(partita.id, r.hostId, { v: 1, regia: regiaIniziale, ultimaAzione: ultima });
      if (!vivo) return;
      r.regia = regiaIniziale;
      r.ultimaAzione = ultima;
      r.salvata = { regia: regiaIniziale, ultimaAzione: ultima };
      setRegia(regiaIniziale);
      setStato('attiva');
    })().catch((e: unknown) => {
      if (!vivo) return;
      setMessaggio(e instanceof Error ? e.message : 'Non riesco ad aprire la partita.');
      setStato('errore');
    });
    return () => {
      vivo = false;
    };
  }, [partita.id, partita.rules, content]);

  // ── Salvataggio e pubblicazione: uno alla volta, sempre con lo stato più recente.
  const lavoro = useRef({ inCorso: false, ancora: false });
  const sincronizza = useCallback(async () => {
    const r = rif.current;
    if (lavoro.current.inCorso) {
      lavoro.current.ancora = true;
      return;
    }
    lavoro.current.inCorso = true;
    try {
      do {
        lavoro.current.ancora = false;
        const corrente = r.regia;
        if (!corrente || r.ferma) return;
        const ultima = r.ultimaAzione;
        let daPubblicare = !r.pubblicata || r.pubblicata.gioco !== corrente.gioco || r.pubblicata.pronti !== corrente.pronti;
        if (corrente.gioco.phase === 'finita' && !r.chiusa) {
          // Risultati e commenti nel database: la stessa funzione segna la partita come finita.
          // Se non riesce (rete assente) tutto il giro si riprova fra due secondi.
          await salvaRisultati(partita.id, corrente.gioco, content);
          r.chiusa = true;
          daPubblicare = true;
          void pulisciAzioni(partita.id).catch(() => undefined);
        }
        if (!r.salvata || r.salvata.regia !== corrente || r.salvata.ultimaAzione !== ultima) {
          const nostra = await salvaStato(partita.id, r.hostId, { v: 1, regia: corrente, ultimaAzione: ultima });
          if (!nostra) {
            r.ferma = true;
            setStato('persa');
            return;
          }
          r.salvata = { regia: corrente, ultimaAzione: ultima };
        }
        if (daPubblicare) {
          // Il campanello per i telefoni lo suona il database appena la vista cambia.
          await pubblica(partita.id, vistaPubblica(corrente));
          r.pubblicata = corrente;
        }
        setInRete(true);
      } while (lavoro.current.ancora);
    } catch {
      setInRete(false);
      setTimeout(() => void sincronizza(), 2000);
    } finally {
      lavoro.current.inCorso = false;
    }
  }, [partita.id, content]);

  useEffect(() => {
    if (stato === 'attiva' && regia) void sincronizza();
  }, [stato, regia, sincronizza]);

  // ── Le mosse dei giocatori: avviso in tempo reale più un controllo ogni secondo.
  useEffect(() => {
    if (stato !== 'attiva') return;
    const r = rif.current;
    let vivo = true;
    let inCorso = false;
    let ancora = false;
    const leggi = async () => {
      if (inCorso) {
        ancora = true;
        return;
      }
      inCorso = true;
      try {
        const righe = await leggiAzioni(partita.id, r.ultimaAzione);
        if (!vivo) return;
        for (const riga of righe) {
          const tipo = riga.action?.type;
          if (typeof tipo === 'string' && DA_GIOCATORE.has(tipo)) {
            // La pedina è quella che ha ricavato il database dal token, non quella scritta nella mossa.
            applica({ ...riga.action, seatId: riga.seat_id } as Mossa | Pronto, true);
          }
          r.ultimaAzione = riga.id;
        }
        // Anche una mossa rifiutata va segnata come vista (altrimenti si rilegge all'infinito).
        if (righe.length > 0) void sincronizza();
      } catch {
        // rete assente: si riprova al prossimo controllo
      } finally {
        inCorso = false;
        if (ancora && vivo) {
          ancora = false;
          void leggi();
        }
      }
    };
    void leggi();
    const timer = setInterval(() => void leggi(), CONTROLLO_MOSSE_MS);
    // Se un'altra scheda ha preso la partita questa si ferma subito, senza aspettare il prossimo
    // salvataggio: due schermi che vanno avanti ognuno per conto suo confonderebbero la classe.
    const guardia = setInterval(() => {
      void chiConduce(partita.id)
        .then((chi) => {
          if (!vivo || chi === '' || chi === r.hostId) return;
          r.ferma = true;
          setStato('persa');
        })
        .catch(() => undefined);
    }, CONTROLLO_CONDUZIONE_MS);
    // Il database suona il campanello "mosse:…" appena un giocatore manda una mossa.
    const smetti = db().ascolta(`mosse:${partita.id}`, () => void leggi());
    return () => {
      vivo = false;
      clearInterval(timer);
      clearInterval(guardia);
      smetti();
    };
  }, [stato, partita.id, applica, sincronizza]);

  // ── Le mosse automatiche della regia.
  useEffect(() => {
    if (stato !== 'attiva' || !regia) return;
    const prossima = attesaProssima(regia, TEMPI_REGIA, Date.now());
    if (!prossima) return;
    let t: ReturnType<typeof setTimeout>;
    const scatta = () => {
      const adesso = rif.current.regia ? attesaProssima(rif.current.regia, TEMPI_REGIA, Date.now()) : null;
      if (adesso && adesso.tra <= 0) applica(adesso.mossa, false);
      // Se il motore non l'ha ancora accettata (questione di millisecondi) si riprova.
      t = setTimeout(scatta, 300);
    };
    t = setTimeout(scatta, prossima.tra + 30);
    return () => clearTimeout(t);
  }, [stato, regia, applica]);

  const dispatch = useCallback((mossa: Mossa) => applica(mossa, false), [applica]);
  const togli = useCallback((seatId: SeatId) => applica({ type: 'TOGLI', seatId }, false), [applica]);

  return { stato, regia, content, dispatch, togli, inRete, messaggio };
}
