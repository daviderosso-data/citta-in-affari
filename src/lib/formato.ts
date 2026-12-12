// Formati italiani per importi e numeri. Uso un formato scritto a mano (e non Intl)
// perché in italiano Intl scrive "1000" senza punto sotto 10.000: noi vogliamo sempre "1.000 €".

const SPAZIO_FISSO = ' '; // impedisce di andare a capo tra numero e simbolo

/** 1000 -> "1.000", -2500 -> "-2.500" */
export function numero(n: number): string {
  const intero = Math.round(Math.abs(n)).toString();
  const conPunti = intero.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (n < 0 ? '-' : '') + conPunti;
}

/** 1000 -> "1.000 €" */
export function euro(n: number): string {
  return `${numero(n)}${SPAZIO_FISSO}€`;
}

/** Come euro(), ma tiene i centesimi quando ci sono: 4.5 -> "4,50 €", 44 -> "44 €" */
export function euroPreciso(n: number): string {
  const centesimi = Math.round(Math.abs(n) * 100);
  if (centesimi % 100 === 0) return euro(n);
  const decimali = String(centesimi % 100).padStart(2, '0');
  return `${n < 0 ? '-' : ''}${numero(Math.floor(centesimi / 100))},${decimali}${SPAZIO_FISSO}€`;
}

/** Con il segno sempre visibile: 300 -> "+300 €", -300 -> "-300 €" */
export function euroConSegno(n: number): string {
  return (n > 0 ? '+' : '') + euro(n);
}
