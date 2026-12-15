// La scelta della pedina: prima il personaggio (9), poi il colore (4).
// Un personaggio già preso da un altro giocatore della stessa partita è spento e porta scritto
// "preso" (mai solo un colore diverso). Le misure sono in em: va bene sia sulla lavagna
// (sala d'attesa del docente) sia sul PC o telefono dell'alunno.

import { COLORI_PER_PEDINA, coloreDi, descriviPedina, NOMI_PERSONAGGIO, Personaggio, PERSONAGGI, personaggioDi, pedinaDi, identita } from './identita';

export function SceltaPedina({
  valore,
  presi,
  occupato = false,
  onScegli,
}: {
  /** La pedina di adesso (personaggio + 9 × colore). */
  valore: number;
  /** I personaggi (0-8) già presi dagli altri giocatori. */
  presi: ReadonlySet<number>;
  occupato?: boolean;
  onScegli: (pedina: number) => void;
}) {
  const personaggio = personaggioDi(valore);
  const colore = coloreDi(valore);
  return (
    <div className="scelta-pedina">
      <p className="scelta-pedina-titolo">Personaggio</p>
      <ul className="scelta-personaggi">
        {Array.from({ length: PERSONAGGI }, (_, p) => {
          const preso = presi.has(p) && p !== personaggio;
          const indice = pedinaDi(p, colore);
          return (
            <li key={p}>
              <button
                type="button"
                className="scelta-tasto"
                aria-pressed={p === personaggio}
                aria-label={preso ? `${NOMI_PERSONAGGIO[identita(indice).forma]}: già preso` : descriviPedina(indice)}
                disabled={occupato || preso}
                onClick={() => onScegli(indice)}
              >
                <Personaggio indice={indice} size={52} umore={p === personaggio ? 'felice' : 'sereno'} />
                {preso && <span className="scelta-preso">preso</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="scelta-pedina-titolo">Colore</p>
      <ul className="scelta-colori">
        {Array.from({ length: COLORI_PER_PEDINA }, (_, c) => {
          const indice = pedinaDi(personaggio, c);
          return (
            <li key={c}>
              <button
                type="button"
                className="scelta-tasto"
                aria-pressed={c === colore}
                aria-label={descriviPedina(indice)}
                disabled={occupato}
                onClick={() => onScegli(indice)}
              >
                <Personaggio indice={indice} size={52} umore={c === colore ? 'felice' : 'sereno'} />
              </button>
            </li>
          );
        })}
      </ul>
      <p className="scelta-pedina-nome">{descriviPedina(valore)}</p>
    </div>
  );
}
