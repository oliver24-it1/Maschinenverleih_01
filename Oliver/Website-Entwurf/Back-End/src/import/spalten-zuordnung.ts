import { vergleichsSchluessel } from './parser/text.ts';

export interface SpaltenDefinition<F extends string> {
  feld: F;
  bezeichnung: string;
  aliase: string[];
  isPflicht?: boolean;
}

export interface ErkannteSpalte {
  spalte: string;
  feld: string;
}

export interface SpaltenUebersicht {
  erkannt: ErkannteSpalte[];
  ignoriert: string[];
  fehlendePflicht: string[];
}

export const PRAEFIX_ALIAS = 'präfix:';

function passtZuAlias(ueberschrift: string, alias: string): boolean {
  if (alias.startsWith(PRAEFIX_ALIAS)) return ueberschrift.startsWith(alias.slice(PRAEFIX_ALIAS.length));
  return ueberschrift === alias;
}

export class SpaltenZuordnung<F extends string> {
  readonly uebersicht: SpaltenUebersicht;
  private readonly spaltenIndex = new Map<F, number>();

  constructor(kopfzeile: readonly string[], definitionen: readonly SpaltenDefinition<F>[]) {
    const erkannt: ErkannteSpalte[] = [];
    const ignoriert: string[] = [];
    kopfzeile.forEach((spalte, index) => {
      const ueberschrift = vergleichsSchluessel(spalte);
      if (!ueberschrift) return;
      const definition = this.findeDefinition(ueberschrift, definitionen);
      if (!definition) {
        ignoriert.push(spalte.trim());
        return;
      }
      this.spaltenIndex.set(definition.feld, index);
      erkannt.push({ spalte: spalte.trim(), feld: definition.bezeichnung });
    });
    const fehlendePflicht = definitionen
      .filter((definition) => definition.isPflicht && !this.spaltenIndex.has(definition.feld))
      .map((definition) => definition.bezeichnung);
    this.uebersicht = { erkannt, ignoriert, fehlendePflicht };
  }

  get hasFehlendePflichtspalten(): boolean {
    return this.uebersicht.fehlendePflicht.length > 0;
  }

  zelle(zellen: readonly string[], feld: F): string {
    const index = this.spaltenIndex.get(feld);
    return index === undefined ? '' : (zellen[index] ?? '').trim();
  }

  private findeDefinition(ueberschrift: string, definitionen: readonly SpaltenDefinition<F>[]): SpaltenDefinition<F> | undefined {
    return definitionen.find(
      (definition) => !this.spaltenIndex.has(definition.feld) && definition.aliase.some((alias) => passtZuAlias(ueberschrift, alias)),
    );
  }
}

const ZUORDNUNGSBEZEICHNER = /\b[a-z]+(?:_[a-z]+)*\.[a-z]+_[a-z_]+\b/;
const MIN_ZUORDNUNGSBEZEICHNER = 2;

// Notizzeilen des Altsystems enthalten Bezeichner wie „wartung.machine_id“ statt Daten.
export function isZuordnungsZeile(zellen: readonly string[]): boolean {
  return zellen.filter((zelle) => ZUORDNUNGSBEZEICHNER.test(zelle)).length >= MIN_ZUORDNUNGSBEZEICHNER;
}
