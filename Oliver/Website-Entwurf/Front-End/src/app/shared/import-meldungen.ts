import { ImportMeldung, Schwere } from '../core/api/api.typen';

const SCHWEREGRADE: readonly Schwere[] = ['fehler', 'warnung', 'hinweis'];
const MELDUNGSTRENNER = ' | ';

export function meldungenJeSchwere(meldungen: readonly ImportMeldung[]): string[] {
  return SCHWEREGRADE.map((schwere) =>
    meldungen
      .filter((meldung) => meldung.schwere === schwere)
      .map((meldung) => meldung.text)
      .join(MELDUNGSTRENNER),
  );
}
