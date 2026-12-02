const UMLAUT_ERSATZ: [RegExp, string][] = [
  [/ä/g, 'ae'],
  [/ö/g, 'oe'],
  [/ü/g, 'ue'],
  [/ß/g, 'ss'],
];

export function vergleichsSchluessel(text: string): string {
  const ohneUmlaute = UMLAUT_ERSATZ.reduce((ergebnis, [umlaut, ersatz]) => ergebnis.replace(umlaut, ersatz), text.toLowerCase());
  return ohneUmlaute
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

export function saeubere(text: string | undefined | null): string {
  return (text ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t ]+/g, ' ')
    .split('\n')
    .map((zeile) => zeile.trim())
    .join('\n')
    .trim();
}

export function einzeilig(text: string | undefined | null): string {
  return saeubere(text).replace(/\s*\n\s*/g, ' ');
}

export function levenshtein(erster: string, zweiter: string): number {
  if (erster === zweiter) return 0;
  let vorherigeZeile = Array.from({ length: zweiter.length + 1 }, (_, index) => index);
  for (let i = 1; i <= erster.length; i++) {
    const aktuelleZeile = [i];
    for (let j = 1; j <= zweiter.length; j++) {
      const ersetzungskosten = erster[i - 1] === zweiter[j - 1] ? 0 : 1;
      aktuelleZeile[j] = Math.min(
        (vorherigeZeile[j] ?? 0) + 1,
        (aktuelleZeile[j - 1] ?? 0) + 1,
        (vorherigeZeile[j - 1] ?? 0) + ersetzungskosten,
      );
    }
    vorherigeZeile = aktuelleZeile;
  }
  return vorherigeZeile[zweiter.length] ?? 0;
}

export function grossschreibung(text: string): string {
  return text.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, trenner: string, buchstabe: string) => trenner + buchstabe.toUpperCase());
}

export function verbindeVorhandene(teile: readonly (string | null | undefined)[], trenner = ' '): string {
  return teile.filter(Boolean).join(trenner);
}
