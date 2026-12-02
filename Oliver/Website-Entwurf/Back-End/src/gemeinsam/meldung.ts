export type Schwere = 'fehler' | 'warnung' | 'hinweis';

export interface Meldung {
  schwere: Schwere;
  feld?: string;
  text: string;
}

export class Meldungen {
  readonly liste: Meldung[] = [];

  fehler(feld: string, text: string): void {
    this.liste.push({ schwere: 'fehler', feld, text });
  }

  warnung(feld: string, text: string): void {
    this.liste.push({ schwere: 'warnung', feld, text });
  }

  hinweis(feld: string, text: string): void {
    this.liste.push({ schwere: 'hinweis', feld, text });
  }

  uebernimm(meldungen: readonly Meldung[]): void {
    this.liste.push(...meldungen);
  }

  get hasFehler(): boolean {
    return hatFehler(this.liste);
  }
}

export function hatFehler(meldungen: readonly Meldung[]): boolean {
  return meldungen.some((meldung) => meldung.schwere === 'fehler');
}

export function nurFehler(meldungen: readonly Meldung[]): Meldung[] {
  return meldungen.filter((meldung) => meldung.schwere === 'fehler');
}
