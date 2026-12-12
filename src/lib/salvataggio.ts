// Salvataggio nel browser (localStorage). Se il browser lo blocca (navigazione privata,
// spazio esaurito) il gioco continua a funzionare: semplicemente non sopravvive a un refresh.

export function carica<T>(chiave: string): T | null {
  try {
    const testo = window.localStorage.getItem(chiave);
    return testo ? (JSON.parse(testo) as T) : null;
  } catch {
    return null;
  }
}

export function salva(chiave: string, valore: unknown): void {
  try {
    window.localStorage.setItem(chiave, JSON.stringify(valore));
  } catch {
    // ignorato di proposito: vedi commento in cima
  }
}

export function cancella(chiave: string): void {
  try {
    window.localStorage.removeItem(chiave);
  } catch {
    // ignorato di proposito
  }
}
