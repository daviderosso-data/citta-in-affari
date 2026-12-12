// Le attività che hanno un'illustrazione: per ogni id qui dentro deve esistere il file
// public/illustrazioni/<id>.webp (lo controlla un test). Un'attività senza illustrazione
// si vede come prima, senza disegno: l'elenco può restare incompleto, o anche vuoto.
//
// Le illustrazioni sono state create con Gemini e ritagliate con scripts/ritaglia-icone.py.

export const ILLUSTRAZIONI: ReadonlySet<string> = new Set<string>([]);
