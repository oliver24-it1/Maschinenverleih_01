import { modellSchluessel, type ModellRepository } from '../../maschinen/modell-repository.ts';
import type { ModellDaten } from '../../maschinen/maschinen-typen.ts';
import type { AnalyseZeile } from '../analyse.ts';
import type { MaschineImportDaten } from './maschinen-zeile.ts';

type MaschinenZeile = AnalyseZeile<MaschineImportDaten>;

function gleicheAn(zeile: MaschinenZeile, modell: ModellDaten, referenz: MaschinenZeile, referenzModell: ModellDaten): void {
  if (referenzModell.wartungsintervallMonate !== modell.wartungsintervallMonate) {
    zeile.meldungen.push({
      schwere: 'warnung',
      feld: 'intervall',
      text: `Gleiches Modell wie Zeile ${referenz.zeilennummer}, aber anderes Intervall (${modell.wartungsintervallMonate} statt ${referenzModell.wartungsintervallMonate} Monate) – es gilt ${referenzModell.wartungsintervallMonate} Monate.`,
    });
    modell.wartungsintervallMonate = referenzModell.wartungsintervallMonate;
  }
  if (referenzModell.bezeichnung !== modell.bezeichnung) {
    zeile.meldungen.push({
      schwere: 'hinweis',
      feld: 'geraet',
      text: `Typ „${modell.bezeichnung}“ weicht von Zeile ${referenz.zeilennummer} ab („${referenzModell.bezeichnung}“) – Modell heißt „${referenzModell.bezeichnung}“.`,
    });
    modell.bezeichnung = referenzModell.bezeichnung;
  }
}

// Gleiches Modell in der Datei: Die erste Zeile legt Intervall und Typbezeichnung fest.
export function gleicheModelleInDateiAn(zeilen: readonly MaschinenZeile[]): void {
  const ersteZeileJeModell = new Map<string, MaschinenZeile>();
  for (const zeile of zeilen) {
    if (zeile.status === 'fehler' || zeile.status === 'ignoriert' || !zeile.daten) continue;
    const schluessel = modellSchluessel(zeile.daten.modell);
    const referenz = ersteZeileJeModell.get(schluessel);
    if (!referenz?.daten) ersteZeileJeModell.set(schluessel, zeile);
    else gleicheAn(zeile, zeile.daten.modell, referenz, referenz.daten.modell);
  }
}

export async function vergleicheMitGespeichertenModellen(zeilen: readonly MaschinenZeile[], repository: ModellRepository): Promise<void> {
  for (const zeile of zeilen) {
    if (zeile.status !== 'neu' || !zeile.daten) continue;
    const { hersteller, herstellermodellnummer, wartungsintervallMonate } = zeile.daten.modell;
    const gespeichert = await repository.finde(hersteller, herstellermodellnummer);
    if (!gespeichert || gespeichert.wartungsintervallMonate === wartungsintervallMonate) continue;
    zeile.meldungen.push({
      schwere: 'warnung',
      feld: 'intervall',
      text: `Modell ${hersteller} ${herstellermodellnummer} ist schon mit ${gespeichert.wartungsintervallMonate} Monaten gespeichert – Intervall wird nicht geändert.`,
    });
  }
}
