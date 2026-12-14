// Il conto economico del passaggio dal Via: è il momento didattico principale del gioco.
// A sinistra una riga per ogni attività (incasso, costi variabili, costi fissi, utile),
// a destra lo scontrino del giro (stipendio, utile, tasse a scaglioni, interessi).
// Non c'è timer: la squadra lo legge con calma e prosegue quando vuole.

import { useEffect, useState } from 'react';
import { TEMPI_UI } from '../../content';
import { businessById } from '../../game';
import type { Content, MarketEvent, SeatState, ViaBreakdown, ViaLine } from '../../game';
import { euro, euroConSegno, euroPreciso, numero } from '../../lib/formato';
import { GraficoPareggio } from '../../ui/GraficoPareggio';
import { Personaggio } from '../../ui/identita';

interface RigaScontrino {
  voce: string;
  calcolo: string;
  importo: number;
}

function righeScontrino(v: ViaBreakdown): RigaScontrino[] {
  const out: RigaScontrino[] = [{ voce: 'Stipendio', calcolo: '', importo: v.salary }];
  if (v.lines.length > 0) {
    out.push({
      voce: v.totalProfit < 0 ? 'Perdita delle attività' : 'Utile delle attività',
      calcolo: '',
      importo: v.totalProfit,
    });
  }
  if (v.taxLines.length === 0) {
    out.push({ voce: 'Tasse', calcolo: v.lines.length === 0 ? 'nessuna attività' : 'nessun utile', importo: 0 });
  }
  for (const t of v.taxLines) {
    out.push({
      voce: `Tasse ${t.ratePct}%`,
      // Ogni scaglione paga la sua aliquota solo sulla parte di utile che gli cade dentro.
      calcolo: t.from === 0 ? `sui primi ${euro(t.base)} di utile` : `sui ${euro(t.base)} oltre ${euro(t.from)}`,
      importo: -t.tax,
    });
  }
  out.push({
    voce: `Interessi ${v.loanRatePct}%`,
    calcolo: v.debt > 0 ? `su ${euro(v.debt)} di prestiti` : 'nessun prestito',
    importo: -v.interest,
  });
  return out;
}

function Importo({ valore }: { valore: number }) {
  return <span className={valore < 0 ? 'importo meno' : 'importo piu'}>{euroConSegno(valore)}</span>;
}

/** Dati per il grafico del pareggio, con gli effetti dell'evento già dentro. */
/**
 * Di quanto i costi variabili si scostano da "clienti × costo per cliente", in percentuale:
 * sconto del fornitore, investimenti ed eventi di mercato messi insieme.
 */
function variazioneVariabili(l: ViaLine): number {
  const pieni = l.customers * l.variableCost;
  return pieni > 0 ? Math.round((l.variableCosts / pieni - 1) * 100) : 0;
}

function datiPareggio(l: ViaLine) {
  return {
    customers: l.customers,
    servicePrice: l.servicePrice,
    unitCost: l.customers > 0 ? l.variableCosts / l.customers : l.variableCost,
    fixedCosts: l.fixedCosts,
  };
}

export function ContoVia({
  breakdown,
  content,
  seat,
  evento,
  prestitoForzato,
  onFine,
}: {
  breakdown: ViaBreakdown;
  content: Content;
  seat: SeatState;
  evento: MarketEvent | null;
  prestitoForzato: number;
  onFine: () => void;
}) {
  const v = breakdown;
  const scontrino = righeScontrino(v);
  // Prima compaiono le attività, una alla volta; poi lo scontrino. Un tocco mostra tutto subito.
  const [visibili, setVisibili] = useState(v.lines.length > 0 ? 1 : 0);
  const completo = visibili >= v.lines.length;
  const [aperta, setAperta] = useState<ViaLine | null>(null);

  useEffect(() => {
    if (completo) return;
    const t = setTimeout(() => setVisibili((n) => n + 1), TEMPI_UI.rigaScontrino);
    return () => clearTimeout(t);
  }, [visibili, completo]);

  // Più attività ci sono, più le righe si stringono: tutto deve stare in una schermata senza scroll.
  const classeTabella =
    v.lines.length > 10
      ? 'conto-tabella conto-fitto conto-fittissimo'
      : v.lines.length > 7
        ? 'conto-tabella conto-fitto'
        : 'conto-tabella';

  const aliquotaMedia = v.taxableProfit > 0 ? Math.round((v.taxes * 100) / v.taxableProfit) : 0;

  return (
    <div className="conto-via" onClick={() => !completo && setVisibili(v.lines.length)}>
      <header className="conto-testa">
        <Personaggio indice={seat.color} size={52} />
        <div>
          <span className="etichetta">Passaggio dal Via: conto economico del giro {seat.laps}</span>
          <h2>{seat.name}</h2>
        </div>
        {evento && evento.effects.length > 0 && (
          <p className="conto-evento">
            <span className="etichetta">Evento in corso</span>
            {evento.title}
          </p>
        )}
      </header>

      <div className="conto-corpo">
        <section className="conto-attivita">
          {v.lines.length === 0 ? (
            <div className="conto-vuoto">
              <p className="testo-grande">Nessuna attività, per ora.</p>
              <p className="testo-medio">Un'attività porta un incasso a ogni giro, ma anche costi da coprire.</p>
            </div>
          ) : (
            <>
              <table className={classeTabella}>
                <thead>
                  <tr>
                    <th className="sinistra">Attività</th>
                    <th>Incasso</th>
                    <th>Costi variabili</th>
                    <th>Costi fissi</th>
                    <th>Utile</th>
                  </tr>
                </thead>
                <tbody>
                  {v.lines.slice(0, visibili).map((l) => (
                    <tr key={l.businessId} className="conto-riga">
                      <td className="sinistra">
                        <button
                          type="button"
                          className="conto-nome"
                          onClick={(e) => {
                            e.stopPropagation();
                            setAperta(l);
                          }}
                        >
                          {businessById(content, l.businessId).name}
                          <span className="conto-nome-azione">Punto di pareggio ›</span>
                        </button>
                      </td>
                      <td>
                        <span className="etichetta">
                          {numero(l.customers)} clienti × {euroPreciso(l.servicePrice)}
                        </span>
                        {euro(l.revenue)}
                      </td>
                      <td>
                        <span className="etichetta">
                          {variazioneVariabili(l) !== 0
                            ? `${numero(l.customers)} × ${euro(l.variableCost)} ${variazioneVariabili(l) > 0 ? '+' : '-'} ${Math.abs(variazioneVariabili(l))}%`
                            : `${numero(l.customers)} clienti × ${euro(l.variableCost)}`}
                        </span>
                        {euro(l.variableCosts)}
                      </td>
                      <td>
                        <span className="etichetta">a ogni giro</span>
                        {euro(l.fixedCosts)}
                      </td>
                      <td>
                        <span className="etichetta">{l.profit < 0 ? 'perdita' : 'utile'}</span>
                        <Importo valore={l.profit} />
                      </td>
                    </tr>
                  ))}
                </tbody>
                {completo && v.lines.length > 1 && (
                  <tfoot>
                    <tr>
                      <td className="sinistra">Totale</td>
                      <td>{euro(v.totalRevenue)}</td>
                      <td>{euro(v.totalVariableCosts)}</td>
                      <td>{euro(v.totalFixedCosts)}</td>
                      <td>
                        <Importo valore={v.totalProfit} />
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
              {completo && v.supplierDiscountPct > 0 && (
                <p className="conto-fornitore">
                  Sconto del fornitore: costi variabili -{v.supplierDiscountPct}% in questo giro. Da adesso si torna al
                  prezzo pieno.
                </p>
              )}
              <p className="conto-formula">Utile = incasso − costi variabili − costi fissi</p>
            </>
          )}
        </section>

        <aside className="conto-lato">
          {completo ? (
            <>
              <div className="scontrino">
                <div className="scontrino-testa">
                  <strong>Agenzia delle Entrate</strong>
                  <span>Giro {seat.laps}</span>
                </div>
                <ul className="scontrino-righe">
                  {scontrino.map((r, i) => (
                    <li key={i} className="scontrino-riga">
                      <span className="scontrino-voce">{r.voce}</span>
                      <span className="scontrino-puntini" aria-hidden="true" />
                      <Importo valore={r.importo} />
                      {r.calcolo && <span className="scontrino-calcolo">{r.calcolo}</span>}
                    </li>
                  ))}
                </ul>
                {v.taxLines.length > 1 && (
                  <p className="scontrino-nota">
                    Tasse in tutto: {euro(v.taxes)}, cioè il {aliquotaMedia}% dell'utile.
                  </p>
                )}
                <div className="scontrino-totale">
                  <span>Totale del giro</span>
                  <Importo valore={v.net} />
                </div>
                {prestitoForzato > 0 && (
                  <div className="scontrino-avviso">
                    Contanti insufficienti: prestito obbligatorio di {euro(prestitoForzato)}
                  </div>
                )}
              </div>
              <button type="button" className="pulsante primario grande" onClick={onFine}>
                Continua
              </button>
            </>
          ) : (
            <p className="suggerimento">Tocca lo schermo per vedere subito tutto il conto</p>
          )}
        </aside>
      </div>

      {aperta && (
        <div className="velo" onClick={(e) => e.stopPropagation()}>
          <div className="dialogo dialogo-grafico">
            <h2>{businessById(content, aperta.businessId).name}: punto di pareggio</h2>
            <p className="testo-medio">
              Dove le due linee si incontrano l'incasso copre tutti i costi. Con meno clienti si lavora in perdita.
            </p>
            <GraficoPareggio dati={datiPareggio(aperta)} larghezza={720} altezza={320} />
            <div className="dialogo-azioni">
              <button type="button" className="pulsante primario" onClick={() => setAperta(null)}>
                Chiudi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
