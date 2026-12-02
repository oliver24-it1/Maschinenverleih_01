import type { Abfrager, Datenbank } from '../../db/datenbank.ts';
import type { AngemeldetesProfil } from '../../http/router.ts';
import { KundenRepository } from '../../kunden/kunden-repository.ts';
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
import { SpaltenZuordnung } from '../spalten-zuordnung.ts';
import { KundenDublettenPruefung } from './kunden-dubletten.ts';
import { KUNDEN_SPALTEN } from './kunden-spalten.ts';
import { type KundeImportDaten, leseKundenZeile } from './kunden-zeile.ts';

type KundenAnalyse = Analyse<KundeImportDaten>;

const ALTNUMMER = /^K-(\d{4,10})$/;
const ANREDE_HINWEIS = 'Anrede (Herr/Frau) des Ansprechpartners sieht das Datenmodell nicht vor; sie wird nicht gespeichert.';

function isZurUebernahmeGewaehlt(zeile: AnalyseZeile<KundeImportDaten>, dublettenEinbeziehen: ReadonlySet<number>): boolean {
  if (zeile.status === 'neu') return true;
  return zeile.status === 'dublette' && dublettenEinbeziehen.has(zeile.zeilennummer);
}

function hoechsteAltnummer(analyse: KundenAnalyse): number {
  const altnummern = analyse.zeilen
    .map((zeile) => ALTNUMMER.exec(zeile.schluessel ?? '')?.[1])
    .filter((nummer): nummer is string => nummer !== undefined)
    .map(Number);
  return Math.max(0, ...altnummern);
}

export class KundenImport {
  private readonly datenbank: Datenbank;

  constructor(datenbank: Datenbank) {
    this.datenbank = datenbank;
  }

  async analysiere(tabelle: ImportTabelle, abfrager: Abfrager = this.datenbank): Promise<KundenAnalyse> {
    const repository = new KundenRepository(abfrager);
    const zuordnung = new SpaltenZuordnung(tabelle.kopfzeile, KUNDEN_SPALTEN);
    const zeilen = leseAlleZeilen(tabelle, zuordnung, 'Notiz-/Zuordnungszeile ohne Kundendaten – übersprungen.', leseKundenZeile);

    markiereDoppelteSchluessel(zeilen, 'kundennummer', 'Kundennummer');
    markiereVorhandene(zeilen, await repository.vorhandeneNummern(schluesselAller(zeilen)));
    new KundenDublettenPruefung(zeilen, await repository.vergleichskunden()).markiere();

    const hinweise = pflichtspaltenHinweis(zuordnung);
    if (zeilen.some((zeile) => zeile.status === 'neu' || zeile.status === 'dublette')) hinweise.push(ANREDE_HINWEIS);
    return baueAnalyse('kunden', tabelle, zuordnung, hinweise, zeilen);
  }

  async uebernehme(tabelle: ImportTabelle, dublettenEinbeziehen: ReadonlySet<number>, profil: AngemeldetesProfil): Promise<UebernahmeErgebnis> {
    return this.datenbank.transaktion({ akteurId: profil.id, quelle: 'import' }, async (transaktion) => {
      // Erneut analysieren: Der Datenbestand kann sich seit der Vorschau geändert haben.
      const analyse = await this.analysiere(tabelle, transaktion);
      const laufRepository = new ImportLaufRepository(transaktion);
      const laufId = await laufRepository.starte({
        art: 'kunden', tabelle, inhaltSha256: analyse.inhaltSha256, gestartetVon: profil.id, anzahlZeilen: analyse.zeilen.length,
      });
      const uebernommeneZeilen = await this.speichereGewaehlteZeilen(transaktion, analyse, dublettenEinbeziehen);
      await new KundenRepository(transaktion).hebeNummernkreisAn(hoechsteAltnummer(analyse));

      const { zusammenfassung } = analyse;
      await laufRepository.schliesseAb(laufId, {
        anzahlNeu: uebernommeneZeilen.size,
        anzahlVorhanden: zusammenfassung.vorhanden,
        anzahlDubletten: zusammenfassung.dublette,
        anzahlFehler: zusammenfassung.fehler,
        protokoll: protokollAus(analyse, uebernommeneZeilen),
      });
      return { laufId, uebernommen: uebernommeneZeilen.size, zusammenfassung };
    });
  }

  private async speichereGewaehlteZeilen(transaktion: Abfrager, analyse: KundenAnalyse, dublettenEinbeziehen: ReadonlySet<number>): Promise<Set<number>> {
    const repository = new KundenRepository(transaktion);
    const uebernommeneZeilen = new Set<number>();
    for (const zeile of analyse.zeilen) {
      if (!zeile.daten || !isZurUebernahmeGewaehlt(zeile, dublettenEinbeziehen)) continue;
      await repository.legeAn(zeile.daten.kundennummer, zeile.daten.daten);
      uebernommeneZeilen.add(zeile.zeilennummer);
    }
    return uebernommeneZeilen;
  }
}
