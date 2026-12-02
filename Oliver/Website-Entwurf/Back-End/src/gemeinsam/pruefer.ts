import { type Feldfehler, HttpFehler } from '../http/http-fehler.ts';

interface FeldOptionen {
  name: string;
  isPflicht?: boolean;
}

export interface TextOptionen extends FeldOptionen {
  maxLaenge: number;
  muster?: RegExp;
  musterMeldung?: string;
  isMehrzeilig?: boolean;
}

export interface ZahlOptionen extends FeldOptionen {
  min: number;
  max: number;
  isGanzzahl?: boolean;
  nachkommastellen?: number;
}

export interface DatumOptionen extends FeldOptionen {
  isZukunftVerboten?: boolean;
}

const ISO_DATUM = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATUM_LAENGE = 10;
const MAX_ANGEZEIGTE_UNBEKANNTE_FELDER = 5;
const UNZULAESSIGE_STEUERZEICHEN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
export const DATENBANK_ID = /^[1-9]\d{0,17}$/;
export const VERSION_MAX_LAENGE = 40;

function isLeer(wert: unknown): boolean {
  return wert === undefined || wert === null || wert === '';
}

function isObjekt(wert: unknown): wert is Record<string, unknown> {
  return typeof wert === 'object' && wert !== null && !Array.isArray(wert);
}

function hatZuVieleNachkommastellen(wert: number, nachkommastellen: number): boolean {
  const faktor = 10 ** nachkommastellen;
  return Math.round(wert * faktor) !== wert * faktor;
}

export class Pruefer {
  readonly fehler: Feldfehler[] = [];
  private readonly eingabe: Record<string, unknown>;

  constructor(eingabe: unknown, erlaubteFelder: readonly string[]) {
    if (!isObjekt(eingabe)) throw HttpFehler.ungueltig([], 'Die Anfrage muss ein JSON-Objekt sein.');
    const unbekannteFelder = Object.keys(eingabe).filter((feld) => !erlaubteFelder.includes(feld));
    if (unbekannteFelder.length > 0) {
      const auszug = unbekannteFelder.slice(0, MAX_ANGEZEIGTE_UNBEKANNTE_FELDER).join(', ');
      throw HttpFehler.ungueltig([], `Unbekannte Felder: ${auszug}`);
    }
    this.eingabe = eingabe;
  }

  melde(feld: string, meldung: string): void {
    if (!this.fehler.some((fehler) => fehler.feld === feld)) this.fehler.push({ feld, meldung });
  }

  roh(feld: string): unknown {
    return this.eingabe[feld];
  }

  text(feld: string, optionen: TextOptionen): string | null {
    const wert = this.vorhandenerWert(feld, optionen);
    if (wert === null) return null;
    if (typeof wert !== 'string') return this.ablehnen(feld, `${optionen.name} muss Text sein.`);
    const bereinigt = bereinigeText(wert);
    if (bereinigt === null) return this.ablehnen(feld, `${optionen.name} enthält unzulässige Steuerzeichen.`);
    const text = optionen.isMehrzeilig ? bereinigt : bereinigt.replace(/\s+/g, ' ');
    return this.pruefeTextinhalt(feld, text, optionen);
  }

  zahl(feld: string, optionen: ZahlOptionen): number | null {
    const wert = this.vorhandenerWert(feld, optionen);
    if (wert === null) return null;
    if (typeof wert !== 'number' || !Number.isFinite(wert)) return this.ablehnen(feld, `${optionen.name} muss eine Zahl sein.`);
    if (optionen.isGanzzahl && !Number.isInteger(wert)) {
      return this.ablehnen(feld, `${optionen.name} muss eine ganze Zahl sein.`);
    }
    if (optionen.nachkommastellen !== undefined && hatZuVieleNachkommastellen(wert, optionen.nachkommastellen)) {
      return this.ablehnen(feld, `${optionen.name}: höchstens ${optionen.nachkommastellen} Nachkommastellen.`);
    }
    if (wert < optionen.min || wert > optionen.max) {
      const bereich = `${optionen.min.toLocaleString('de-DE')} und ${optionen.max.toLocaleString('de-DE')}`;
      return this.ablehnen(feld, `${optionen.name} muss zwischen ${bereich} liegen.`);
    }
    return wert;
  }

  datum(feld: string, optionen: DatumOptionen): string | null {
    const ungueltigMeldung = `${optionen.name} ist kein gültiges Datum.`;
    const wert = this.text(feld, {
      ...optionen, maxLaenge: ISO_DATUM_LAENGE, muster: ISO_DATUM, musterMeldung: ungueltigMeldung,
    });
    if (wert === null) return null;
    if (!isKalenderdatum(wert)) return this.ablehnen(feld, ungueltigMeldung);
    if (optionen.isZukunftVerboten && wert > heuteIso()) {
      return this.ablehnen(feld, `${optionen.name} darf nicht in der Zukunft liegen.`);
    }
    return wert;
  }

  auswahl<T extends string>(feld: string, erlaubteWerte: readonly T[], optionen: FeldOptionen): T | null {
    const wert = this.vorhandenerWert(feld, optionen);
    if (wert === null) return null;
    const isErlaubt = typeof wert === 'string' && (erlaubteWerte as readonly string[]).includes(wert);
    if (!isErlaubt) return this.ablehnen(feld, `${optionen.name} hat einen unzulässigen Wert.`);
    return wert as T;
  }

  wahrheitswert(feld: string): boolean {
    const wert = this.eingabe[feld];
    if (wert === undefined || wert === null) return false;
    if (typeof wert === 'boolean') return wert;
    this.melde(feld, 'Erwartet wird ja/nein.');
    return false;
  }

  pruefe(): void {
    if (this.fehler.length > 0) throw HttpFehler.ungueltig(this.fehler);
  }

  private vorhandenerWert(feld: string, optionen: FeldOptionen): unknown {
    const wert = this.eingabe[feld];
    if (!isLeer(wert)) return wert;
    if (optionen.isPflicht) this.melde(feld, `${optionen.name} ist ein Pflichtfeld.`);
    return null;
  }

  private pruefeTextinhalt(feld: string, text: string, optionen: TextOptionen): string | null {
    if (!text) return this.leererPflichttext(feld, optionen);
    if (text.length > optionen.maxLaenge) {
      return this.ablehnen(feld, `${optionen.name} ist zu lang (max. ${optionen.maxLaenge} Zeichen).`);
    }
    if (optionen.muster && !optionen.muster.test(text)) {
      return this.ablehnen(feld, optionen.musterMeldung ?? `${optionen.name} hat ein ungültiges Format.`);
    }
    return text;
  }

  private leererPflichttext(feld: string, optionen: TextOptionen): null {
    if (optionen.isPflicht) this.melde(feld, `${optionen.name} ist ein Pflichtfeld.`);
    return null;
  }

  private ablehnen(feld: string, meldung: string): null {
    this.melde(feld, meldung);
    return null;
  }
}

export function bereinigeText(wert: string): string | null {
  if (UNZULAESSIGE_STEUERZEICHEN.test(wert)) return null;
  return wert.replace(/[ \t]+/g, ' ').trim();
}

export function isKalenderdatum(isoDatum: string): boolean {
  const treffer = ISO_DATUM.exec(isoDatum);
  if (!treffer) return false;
  const [jahr, monat, tag] = treffer.slice(1, 4).map(Number) as [number, number, number];
  const datum = new Date(Date.UTC(jahr, monat - 1, tag));
  return datum.getUTCFullYear() === jahr && datum.getUTCMonth() === monat - 1 && datum.getUTCDate() === tag;
}

export function heuteIso(): string {
  const heute = new Date();
  const zweistellig = (zahl: number) => String(zahl).padStart(2, '0');
  return `${heute.getFullYear()}-${zweistellig(heute.getMonth() + 1)}-${zweistellig(heute.getDate())}`;
}

export function idAusPfad(wert: string | undefined): string {
  if (!wert || !DATENBANK_ID.test(wert)) throw HttpFehler.nichtGefunden();
  return wert;
}
