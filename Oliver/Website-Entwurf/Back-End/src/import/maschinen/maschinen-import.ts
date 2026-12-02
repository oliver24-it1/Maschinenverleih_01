import type { Abfrager, Datenbank } from '../../db/datenbank.ts';
import type { AngemeldetesProfil } from '../../http/router.ts';
import { MaschinenRepository } from '../../maschinen/maschinen-repository.ts';
import { modellSchluessel, ModellRepository } from '../../maschinen/modell-repository.ts';
import { WartungRepository } from '../../maschinen/wartung-repository.ts';
import {
  type Analyse,
  type AnalyseZeile,
  baueAnalyse,
  leseAlleZeilen,
  markiereDoppelteSchluessel,
  markiereVorhandene,
  pflichtspaltenHinweis,
  schluesselAller,
  type UebernahmeErgebnis,
} from '../analyse.ts';
import { ImportLaufRepository, protokollAus } from '../import-lauf-repository.ts';
import type { ImportTabelle } from '../import-tabelle.ts';
import { deutschesDatum } from '../parser/datum.ts';
import { SpaltenZuordnung } from '../spalten-zuordnung.ts';
import { InventarnummernAbleitung } from './inventarnummern.ts';
import { MASCHINEN_SPALTEN } from './maschinen-spalten.ts';
import { leseMaschinenZeile, type MaschineImportDaten } from './maschinen-zeile.ts';
import { gleicheModelleInDateiAn, vergleicheMitGespeichertenModellen } from './modell-abgleich.ts';

type MaschinenAnalyse = Analyse<MaschineImportDaten>;
type MaschinenZeile = AnalyseZeile<MaschineImportDaten>;

const UEBERNAHME_HINWEISE = [
  'Das Baujahr ist im Altsystem nicht erfasst und bleibt leer – bitte in den Maschinenstammdaten nachpflegen.',
  'Wartungskosten stehen im Altsystem netto; gespeichert wird wartung.kosten_brutto (netto + 19 % USt). Der Nettobetrag steht zusätzlich in der Wartungsbeschreibung.',
  'Externe Dienstleister (z. B. Baumaschinen Schmitz) stehen in der Wartungsbeschreibung, weil wartung.durchgefuehrt_von nur auf eigene Mitarbeiterprofile verweisen kann.',
];

export class MaschinenImport {
  private readonly datenbank: Datenbank;

  constructor(datenbank: Datenbank) {
    this.datenbank = datenbank;
  }

  async analysiere(tabelle: ImportTabelle, abfrager: Abfrager = this.datenbank): Promise<MaschinenAnalyse> {
    const zuordnung = new SpaltenZuordnung(tabelle.kopfzeile, MASCHINEN_SPALTEN);
    const zeilen = leseAlleZeilen(tabelle, zuordnung, 'Notiz-/Zuordnungszeile ohne Maschinendaten – übersprungen.', leseMaschinenZeile);

    new InventarnummernAbleitung(zeilen).leiteAb();
    gleicheModelleInDateiAn(zeilen);
    markiereDoppelteSchluessel(zeilen, 'inventarnummer', 'Inventarnummer');
    const vorhandene = await new MaschinenRepository(abfrager).vorhandeneInventarnummern(schluesselAller(zeilen));
    markiereVorhandene(zeilen, vorhandene);
    await vergleicheMitGespeichertenModellen(zeilen, new ModellRepository(abfrager));

    const hinweise = pflichtspaltenHinweis(zuordnung);
    if (zeilen.some((zeile) => zeile.status === 'neu')) hinweise.push(...UEBERNAHME_HINWEISE);
    return baueAnalyse('maschinen', tabelle, zuordnung, hinweise, zeilen);
  }

  async uebernehme(tabelle: ImportTabelle, profil: AngemeldetesProfil): Promise<UebernahmeErgebnis> {
    return this.datenbank.transaktion({ akteurId: profil.id, quelle: 'import' }, async (transaktion) => {
      const analyse = await this.analysiere(tabelle, transaktion);
      const laufRepository = new ImportLaufRepository(transaktion);
      const laufId = await laufRepository.starte({
        art: 'maschinen', tabelle, inhaltSha256: analyse.inhaltSha256, gestartetVon: profil.id, anzahlZeilen: analyse.zeilen.length,
      });
      const uebernommeneZeilen = await new MaschinenSpeicherung(transaktion).speichereNeueZeilen(analyse.zeilen);
      await new MaschinenRepository(transaktion).hebeNummernkreisAn();

      const { zusammenfassung } = analyse;
      await laufRepository.schliesseAb(laufId, {
        anzahlNeu: uebernommeneZeilen.size,
        anzahlVorhanden: zusammenfassung.vorhanden,
        anzahlDubletten: 0,
        anzahlFehler: zusammenfassung.fehler,
        protokoll: protokollAus(analyse, uebernommeneZeilen),
      });
      return { laufId, uebernommen: uebernommeneZeilen.size, zusammenfassung };
    });
  }
}

class MaschinenSpeicherung {
  private readonly maschinen: MaschinenRepository;
  private readonly modelle: ModellRepository;
  private readonly wartungen: WartungRepository;
  private readonly modellIds = new Map<string, string>();

  constructor(transaktion: Abfrager) {
    this.maschinen = new MaschinenRepository(transaktion);
    this.modelle = new ModellRepository(transaktion);
    this.wartungen = new WartungRepository(transaktion);
  }

  async speichereNeueZeilen(zeilen: readonly MaschinenZeile[]): Promise<Set<number>> {
    const uebernommeneZeilen = new Set<number>();
    for (const zeile of zeilen) {
      if (zeile.status !== 'neu' || !zeile.daten) continue;
      await this.speichereZeile(zeile, zeile.daten);
      uebernommeneZeilen.add(zeile.zeilennummer);
    }
    return uebernommeneZeilen;
  }

  private async speichereZeile(zeile: MaschinenZeile, daten: MaschineImportDaten): Promise<void> {
    const maschineId = await this.maschinen.legeAn(await this.modellId(daten), daten.maschine);
    for (const wartung of daten.wartungen) {
      if (await this.wartungen.legeWartungAn(maschineId, wartung)) continue;
      const datum = deutschesDatum(wartung.durchgefuehrtAm ?? wartung.geplantFuer ?? '');
      zeile.meldungen.push({ schwere: 'warnung', text: `Wartung vom ${datum} doppelt – nur einmal gespeichert.` });
    }
    if (daten.garantie) await this.wartungen.legeGarantieAn(maschineId, daten.garantie);
  }

  private async modellId(daten: MaschineImportDaten): Promise<string> {
    const schluessel = modellSchluessel(daten.modell);
    const bekannteId = this.modellIds.get(schluessel);
    if (bekannteId) return bekannteId;
    const id = await this.modelle.findeOderLegeAn(daten.modell);
    this.modellIds.set(schluessel, id);
    return id;
  }
}
