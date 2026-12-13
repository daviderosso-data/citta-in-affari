// Pagina di prova (non fa parte dell'app): tutte le pedine-personaggio con le tre espressioni.
// Si apre con `npm run dev` su http://localhost:5173/bozzetti/personaggi.html
import { createRoot } from 'react-dom/client';
import { Forma, IDENTITA, Personaggio, type Umore } from '../src/ui/identita';

const UMORI: Umore[] = ['sereno', 'felice', 'triste'];

function Galleria() {
  return (
    <table>
      <thead>
        <tr>
          <th>Forma</th>
          {UMORI.map((u) => (
            <th key={u}>{u}</th>
          ))}
          <th>Sul tabellone</th>
          <th>Su fondo scuro e giallo</th>
        </tr>
      </thead>
      <tbody>
        {IDENTITA.map((id, i) => (
          <tr key={i}>
            <td>
              <Forma indice={i} size={72} />
            </td>
            {UMORI.map((u) => (
              <td key={u}>
                <Personaggio indice={i} size={96} umore={u} />
              </td>
            ))}
            <td>
              <div className="fila">
                {UMORI.map((u) => (
                  <Personaggio key={u} indice={i} size={30} umore={u} />
                ))}
              </div>
            </td>
            <td className={i % 2 ? 'giallo' : 'scuro'}>
              <div className="fila">
                {UMORI.map((u) => (
                  <Personaggio key={u} indice={i} size={40} umore={u} />
                ))}
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

createRoot(document.getElementById('qui')!).render(<Galleria />);
