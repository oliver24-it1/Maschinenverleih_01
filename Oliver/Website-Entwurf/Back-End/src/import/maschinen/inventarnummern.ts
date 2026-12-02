import type { AnalyseZeile } from '../analyse.ts';
import { formatiereInventarnummer } from '../parser/geraet.ts';
import type { MaschineImportDaten } from './maschinen-zeile.ts';

type MaschinenZeile = AnalyseZeile<MaschineImportDaten>;

interface Luecke {
  zeilen: MaschinenZeile[];
  nummerDavor: number;
  nummerDanach: number | null;
}

const INVENTARNUMMER_PRAEFIX_LAENGE = 2;

function inventarnummerAlsZahl(zeile: MaschinenZeile): number {
  return Number(zeile.schluessel?.slice(INVENTARNUMMER_PRAEFIX_LAENGE) ?? 0);
}

function findeLuecken(zeilen: readonly MaschinenZeile[]): Luecke[] {
  const luecken: Luecke[] = [];
  let aktuelle: Luecke | null = null;
  let letzteNummer = 0;
  for (const zeile of zeilen) {
    if (!zeile.schluessel) {
      aktuelle ??= { zeilen: [], nummerDavor: letzteNummer, nummerDanach: null };
      aktuelle.zeilen.push(zeile);
      continue;
    }
    letzteNummer = inventarnummerAlsZahl(zeile);
    if (aktuelle) luecken.push({ ...aktuelle, nummerDanach: letzteNummer });
    aktuelle = null;
  }
  if (aktuelle) luecken.push(aktuelle);
  return luecken;
}

function isEindeutigAbleitbar(luecke: Luecke): boolean {
  return luecke.nummerDanach !== null && luecke.nummerDanach - luecke.nummerDavor - 1 === luecke.zeilen.length;
}

function grenzenText(luecke: Luecke): string {
  const davor = luecke.nummerDavor ? formatiereInventarnummer(luecke.nummerDavor) : 'Listenanfang';
  return `${davor} und ${formatiereInventarnummer(luecke.nummerDanach ?? 0)}`;
}

function setzeAbgeleiteteNummer(zeile: MaschinenZeile, inventarnummer: string, grenzen: string): void {
  zeile.schluessel = inventarnummer;
  zeile.anzeige['inventarnummer'] = inventarnummer;
  if (zeile.daten) zeile.daten.maschine.inventarnummer = inventarnummer;
  zeile.meldungen.unshift({
    schwere: 'warnung',
    feld: 'inventarnummer',
    text: `Inventarnummer fehlt im Altsystem – ${inventarnummer} aus der Reihenfolge abgeleitet (zwischen ${grenzen}). Bitte am Gerät prüfen.`,
  });
}

function markiereNichtAbleitbar(zeile: MaschinenZeile): void {
  zeile.status = 'fehler';
  zeile.meldungen.unshift({
    schwere: 'fehler',
    feld: 'inventarnummer',
    text: 'Inventarnummer fehlt und lässt sich nicht eindeutig ableiten – bitte in Excel ergänzen.',
  });
}

function gruppiereNachTyp(zeilen: readonly MaschinenZeile[]): MaschinenZeile[][] {
  const gruppen = new Map<string, MaschinenZeile[]>();
  for (const zeile of zeilen) {
    if (!zeile.schluessel || !zeile.daten) continue;
    const typ = zeile.daten.modell.bezeichnung.toLowerCase();
    gruppen.set(typ, [...(gruppen.get(typ) ?? []), zeile]);
  }
  return [...gruppen.values()].map((gruppe) => gruppe.sort((erste, zweite) => inventarnummerAlsZahl(erste) - inventarnummerAlsZahl(zweite)));
}

// Die Altliste ist nach Inventarnummer sortiert: Liegt zwischen M-004 und M-006 genau eine Zeile ohne Nummer, ist es M-005.
// Gegenprobe: „Nr. n“ im Gerätetext muss zur Position innerhalb des Maschinentyps passen.
export class InventarnummernAbleitung {
  private readonly zeilen: MaschinenZeile[];
  private readonly abgeleitet = new Set<MaschinenZeile>();

  constructor(zeilen: readonly MaschinenZeile[]) {
    this.zeilen = zeilen.filter((zeile) => zeile.status !== 'ignoriert' && zeile.daten);
  }

  leiteAb(): void {
    findeLuecken(this.zeilen).forEach((luecke) => this.fuelleLuecke(luecke));
    gruppiereNachTyp(this.zeilen).forEach((gruppe) => this.pruefeLaufendeNummern(gruppe));
  }

  private fuelleLuecke(luecke: Luecke): void {
    if (!isEindeutigAbleitbar(luecke)) {
      luecke.zeilen.forEach(markiereNichtAbleitbar);
      return;
    }
    const grenzen = grenzenText(luecke);
    luecke.zeilen.forEach((zeile, position) => {
      setzeAbgeleiteteNummer(zeile, formatiereInventarnummer(luecke.nummerDavor + position + 1), grenzen);
      this.abgeleitet.add(zeile);
    });
  }

  private pruefeLaufendeNummern(gruppe: readonly MaschinenZeile[]): void {
    gruppe.forEach((zeile, position) => {
      const laufendeNummer = zeile.daten?.laufendeNummer ?? null;
      if (laufendeNummer === null || laufendeNummer === position + 1) return;
      this.meldeAbweichung(zeile, `„Nr. ${laufendeNummer}“ passt nicht zur ${position + 1}. Maschine dieses Typs (${zeile.schluessel}).`);
    });
  }

  private meldeAbweichung(zeile: MaschinenZeile, text: string): void {
    if (!this.abgeleitet.has(zeile)) {
      zeile.meldungen.push({ schwere: 'warnung', feld: 'inventarnummer', text });
      return;
    }
    zeile.status = 'fehler';
    zeile.meldungen.unshift({
      schwere: 'fehler',
      feld: 'inventarnummer',
      text: `${text} Abgeleitete Inventarnummer ist unsicher – bitte in Excel ergänzen.`,
    });
  }
}
