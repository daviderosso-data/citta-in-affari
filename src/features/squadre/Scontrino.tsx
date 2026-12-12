import { useEffect, useState } from 'react';
import { TEMPI_UI } from '../../content';
import { businessById } from '../../game';
import type { Content, ViaBreakdown } from '../../game';
import { euro, euroConSegno, numero } from '../../lib/formato';
import { Avanza } from '../../ui/Avanza';

// Il conto del passaggio dal Via, stampato come uno scontrino: una riga alla volta,
// con il calcolo scritto in chiaro. È il momento didattico principale del gioco.

interface Riga {
  voce: string;
  calcolo: string;
  importo: number;
}

function righe(v: ViaBreakdown, content: Content): Riga[] {
  const out: Riga[] = [{ voce: 'Stipendio', calcolo: '', importo: v.salary }];
  for (const l of v.lines) {
    out.push({
      voce: `Utile ${businessById(content, l.businessId).name}`,
      calcolo: `${numero(l.revenue)} − ${numero(l.fixedCosts)}`,
      importo: l.profit,
    });
  }
  out.push({
    voce: `Tasse ${v.taxRatePct}%`,
    calcolo:
      v.lines.length === 0
        ? 'nessuna attività'
        : v.totalProfit > 0
          ? `${v.taxRatePct}% di ${numero(v.totalProfit)}`
          : 'nessun utile',
    importo: -v.taxes,
  });
  out.push({
    voce: `Interessi ${v.loanRatePct}%`,
    calcolo: v.debt > 0 ? `${v.loanRatePct}% di ${numero(v.debt)}` : 'nessun prestito',
    importo: -v.interest,
  });
  return out;
}

export function Scontrino({
  breakdown,
  content,
  giro,
  prestitoForzato,
  fermo,
  onFine,
}: {
  breakdown: ViaBreakdown;
  content: Content;
  giro: number;
  prestitoForzato: number;
  fermo: boolean;
  onFine: () => void;
}) {
  const lista = righe(breakdown, content);
  // Righe visibili: la lista, poi il totale.
  const totaleRighe = lista.length + 1;
  const [visibili, setVisibili] = useState(1);
  const completo = visibili >= totaleRighe;
  const evento = breakdown.eventId ? content.events.find((e) => e.id === breakdown.eventId) : null;

  // Più attività = più righe: il carattere si stringe per restare in una schermata.
  const classe =
    lista.length > 9 ? 'scontrino scontrino-fittissimo' : lista.length > 6 ? 'scontrino scontrino-fitto' : 'scontrino';

  useEffect(() => {
    if (fermo || completo) return;
    const t = setTimeout(() => setVisibili((n) => n + 1), TEMPI_UI.rigaScontrino);
    return () => clearTimeout(t);
  }, [visibili, fermo, completo]);

  return (
    <div className="via" onClick={() => !completo && setVisibili(totaleRighe)}>
      <div className={classe}>
        <div className="scontrino-testa">
          <strong>Agenzia delle Entrate</strong>
          <span>Conto del giro {giro}</span>
        </div>
        {evento && evento.effects.length > 0 && <div className="scontrino-evento">Evento in corso: {evento.title}</div>}
        <ul className="scontrino-righe">
          {lista.slice(0, visibili).map((r, i) => (
            <li key={i} className="scontrino-riga">
              <span className="scontrino-voce">{r.voce}</span>
              <span className="scontrino-calcolo">{r.calcolo}</span>
              <span className="scontrino-puntini" aria-hidden="true" />
              <span className={r.importo < 0 ? 'importo meno' : 'importo piu'}>{euroConSegno(r.importo)}</span>
            </li>
          ))}
        </ul>
        {completo && (
          <>
            <div className="scontrino-totale">
              <span>Totale del giro</span>
              <span className={breakdown.net < 0 ? 'importo meno' : 'importo piu'}>{euroConSegno(breakdown.net)}</span>
            </div>
            {prestitoForzato > 0 && (
              <div className="scontrino-avviso">
                Contanti insufficienti: prestito obbligatorio di {euro(prestitoForzato)}
              </div>
            )}
          </>
        )}
      </div>
      <div className="via-azioni">
        {completo ? (
          <Avanza ms={TEMPI_UI.via} fermo={fermo} onFine={onFine} />
        ) : (
          <p className="suggerimento">Tocca lo scontrino per vedere subito tutto il conto</p>
        )}
      </div>
    </div>
  );
}
