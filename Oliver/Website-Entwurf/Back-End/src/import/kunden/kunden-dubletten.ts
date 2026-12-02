import { type DublettenMerkmale, findeDublettenGrund } from '../../kunden/dubletten.ts';
import type { Vergleichskunde } from '../../kunden/kunden-repository.ts';
import type { AnalyseZeile } from '../analyse.ts';
import type { KundeImportDaten } from './kunden-zeile.ts';

type KundenZeile = AnalyseZeile<KundeImportDaten>;

interface Referenz {
  kundennummer: string;
  zeilennummer: number | null;
  merkmale: DublettenMerkmale;
}

const UEBERNAHME_HINWEIS = 'Wird nur übernommen, wenn ausdrücklich ausgewählt.';

function referenzAusBestand(kunde: Vergleichskunde): Referenz {
  return { kundennummer: kunde.kundennummer, zeilennummer: null, merkmale: kunde };
}

function referenzAusZeile(zeile: KundenZeile, daten: KundeImportDaten): Referenz {
  return { kundennummer: zeile.schluessel ?? daten.kundennummer, zeilennummer: zeile.zeilennummer, merkmale: daten.merkmale };
}

function markiereAlsDublette(zeile: KundenZeile, kundennummer: string, text: string): void {
  zeile.status = 'dublette';
  zeile.dubletteVon = kundennummer;
  zeile.meldungen.unshift({ schwere: 'warnung', text: `${text} ${UEBERNAHME_HINWEIS}` });
}

// Der erste Datensatz gewinnt; spätere mit gleichen Merkmalen werden als Dublette markiert.
export class KundenDublettenPruefung {
  private readonly zeilen: readonly KundenZeile[];
  private readonly referenzen: Referenz[];

  constructor(zeilen: readonly KundenZeile[], bestand: readonly Vergleichskunde[]) {
    this.zeilen = zeilen;
    this.referenzen = bestand.map(referenzAusBestand);
  }

  markiere(): void {
    for (const zeile of this.zeilen) {
      if (zeile.daten) this.pruefeZeile(zeile, zeile.daten);
    }
  }

  private pruefeZeile(zeile: KundenZeile, daten: KundeImportDaten): void {
    if (zeile.status === 'fehler') {
      this.weiseAufGleichenKundenHin(zeile, daten);
      return;
    }
    if (zeile.status === 'neu') this.pruefeNeueZeile(zeile, daten);
    if (zeile.status !== 'ignoriert') this.referenzen.push(referenzAusZeile(zeile, daten));
  }

  private weiseAufGleichenKundenHin(zeile: KundenZeile, daten: KundeImportDaten): void {
    const andere = this.zeilen.find(
      (kandidat) => kandidat !== zeile && kandidat.daten && kandidat.status !== 'fehler'
        && findeDublettenGrund(daten.merkmale, kandidat.daten.merkmale),
    );
    if (!andere) return;
    zeile.meldungen.push({
      schwere: 'hinweis',
      text: `Vermutlich derselbe Kunde wie ${andere.schluessel} (Zeile ${andere.zeilennummer}) – dann nicht neu anlegen.`,
    });
  }

  private pruefeNeueZeile(zeile: KundenZeile, daten: KundeImportDaten): void {
    const treffer = this.referenzen.find((referenz) => findeDublettenGrund(daten.merkmale, referenz.merkmale));
    if (treffer) {
      const herkunft = treffer.zeilennummer === null ? 'bereits im System' : `Zeile ${treffer.zeilennummer}`;
      const grund = findeDublettenGrund(daten.merkmale, treffer.merkmale);
      markiereAlsDublette(zeile, treffer.kundennummer, `Vermutlich Dublette von ${treffer.kundennummer} (${herkunft}): ${grund}.`);
      return;
    }
    const verweis = daten.anmerkungDubletteZu;
    if (verweis && this.referenzen.some((referenz) => referenz.kundennummer === verweis)) {
      markiereAlsDublette(zeile, verweis, `Laut Anmerkung im Altsystem Dublette von ${verweis}.`);
      return;
    }
    if (daten.hasAnmerkungDublette) this.meldeUnbestaetigteDublette(zeile, daten);
  }

  private meldeUnbestaetigteDublette(zeile: KundenZeile, daten: KundeImportDaten): void {
    const fehlerZeile = this.zeilen.find(
      (kandidat) => kandidat.status === 'fehler' && kandidat.daten && findeDublettenGrund(daten.merkmale, kandidat.daten.merkmale),
    );
    const text = fehlerZeile
      ? `Altsystem vermutet eine Dublette zu Zeile ${fehlerZeile.zeilennummer} (dort fehlt die Kundennummer, sie wird nicht importiert) – dieser Datensatz wird übernommen.`
      : 'Altsystem vermutet eine Dublette, es wurde aber kein passender Datensatz gefunden – bitte prüfen.';
    zeile.meldungen.push({ schwere: 'warnung', text });
  }
}
