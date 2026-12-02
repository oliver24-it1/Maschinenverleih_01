import type { Abfrager, Datenbank } from '../db/datenbank.ts';
import type { Seite } from '../gemeinsam/seiten.ts';
import { type Feldfehler, HttpFehler } from '../http/http-fehler.ts';
import type { AngemeldetesProfil } from '../http/router.ts';
import { leseMaschinenEingabe, leseModellEingabe, type MaschinenEingabe } from './maschinen-eingabe.ts';
import { MaschinenRepository } from './maschinen-repository.ts';
import type { Maschine, MaschinenDaten, MaschinenListenEintrag, MaschinenSuche, Modell, ModellDaten } from './maschinen-typen.ts';
import { ModellRepository } from './modell-repository.ts';

export class MaschinenDienst {
  private readonly datenbank: Datenbank;

  constructor(datenbank: Datenbank) {
    this.datenbank = datenbank;
  }

  async lade(id: string): Promise<Maschine> {
    const maschine = await new MaschinenRepository(this.datenbank).lade(id);
    if (!maschine) throw HttpFehler.nichtGefunden('Maschine');
    return maschine;
  }

  suche(suche: MaschinenSuche): Promise<Seite<MaschinenListenEintrag>> {
    return new MaschinenRepository(this.datenbank).suche(suche);
  }

  modelle(): Promise<Modell[]> {
    return new ModellRepository(this.datenbank).aktiveModelle();
  }

  async erstelle(eingabe: unknown, profil: AngemeldetesProfil): Promise<Maschine> {
    const maschinenEingabe = leseMaschinenEingabe(eingabe, false);
    const id = await this.datenbank.transaktion({ akteurId: profil.id, quelle: 'formular' }, async (transaktion) => {
      const repository = new MaschinenRepository(transaktion);
      const modellId = await loeseModellAuf(transaktion, maschinenEingabe);
      const inventarnummer = maschinenEingabe.daten.inventarnummer || (await repository.naechsteInventarnummer());
      const daten = { ...maschinenEingabe.daten, inventarnummer };
      await pruefeEindeutigkeit(repository, null, modellId, daten);
      return repository.legeAn(modellId, daten);
    });
    return this.lade(id);
  }

  async aktualisiere(id: string, eingabe: unknown, profil: AngemeldetesProfil): Promise<Maschine> {
    const maschinenEingabe = leseMaschinenEingabe(eingabe, true);
    await this.datenbank.transaktion({ akteurId: profil.id, quelle: 'formular' }, async (transaktion) => {
      const repository = new MaschinenRepository(transaktion);
      const bisher = await repository.lade(id);
      if (!bisher) throw HttpFehler.nichtGefunden('Maschine');
      pruefeBetriebsstundenVerlauf(bisher, maschinenEingabe);
      const modellId = await loeseModellAuf(transaktion, maschinenEingabe);
      const daten = { ...maschinenEingabe.daten, inventarnummer: maschinenEingabe.daten.inventarnummer || bisher.inventarnummer };
      await pruefeEindeutigkeit(repository, id, modellId, daten);
      const isGespeichert = await repository.aktualisiere(id, maschinenEingabe.version ?? '', modellId, daten);
      if (!isGespeichert) {
        throw HttpFehler.konflikt('VERALTET', 'Die Maschine wurde inzwischen geändert. Bitte neu laden und erneut speichern.');
      }
    });
    return this.lade(id);
  }

  async aktualisiereModell(id: string, eingabe: unknown, profil: AngemeldetesProfil): Promise<Modell> {
    const { version, ...aenderung } = leseModellEingabe(eingabe);
    await this.datenbank.transaktion({ akteurId: profil.id, quelle: 'formular' }, async (transaktion) => {
      const repository = new ModellRepository(transaktion);
      if (!(await repository.lade(id))) throw HttpFehler.nichtGefunden('Modell');
      const isGespeichert = await repository.aktualisiere(id, version, aenderung);
      if (!isGespeichert) throw HttpFehler.konflikt('VERALTET', 'Das Modell wurde inzwischen geändert. Bitte neu laden.');
    });
    const modell = await new ModellRepository(this.datenbank).lade(id);
    if (!modell) throw HttpFehler.nichtGefunden('Modell');
    return modell;
  }
}

// Betriebsstunden laufen nur vorwärts; ein Rückgang ist nur als ausdrücklich bestätigte Korrektur erlaubt.
function pruefeBetriebsstundenVerlauf(bisher: Maschine, eingabe: MaschinenEingabe): void {
  if (eingabe.daten.betriebsstunden >= bisher.betriebsstunden || eingabe.isBetriebsstundenKorrektur) return;
  const bisherigeStunden = bisher.betriebsstunden.toLocaleString('de-DE');
  throw HttpFehler.ungueltig([{
    feld: 'betriebsstunden',
    meldung: `Betriebsstunden dürfen nicht sinken (bisher ${bisherigeStunden} h). Für eine Korrektur bitte „Korrektur“ anhaken.`,
  }]);
}

async function loeseModellAuf(transaktion: Abfrager, eingabe: MaschinenEingabe): Promise<string> {
  const repository = new ModellRepository(transaktion);
  if (eingabe.modellId) {
    if (await repository.lade(eingabe.modellId)) return eingabe.modellId;
    throw HttpFehler.ungueltig([{ feld: 'modellId', meldung: 'Das gewählte Modell existiert nicht.' }]);
  }
  const neuesModell = eingabe.neuesModell as ModellDaten;
  if (await repository.finde(neuesModell.hersteller, neuesModell.herstellermodellnummer)) {
    throw HttpFehler.ungueltig([{
      feld: 'neuesModell.herstellermodellnummer',
      meldung: `Das Modell ${neuesModell.hersteller} ${neuesModell.herstellermodellnummer} gibt es schon – bitte aus der Liste wählen.`,
    }]);
  }
  return repository.legeAn(neuesModell);
}

async function pruefeEindeutigkeit(repository: MaschinenRepository, eigeneId: string | null, modellId: string, maschine: MaschinenDaten): Promise<void> {
  const fehler: Feldfehler[] = [];
  const idMitInventarnummer = await repository.findeIdZuInventarnummer(maschine.inventarnummer);
  if (idMitInventarnummer && idMitInventarnummer !== eigeneId) {
    fehler.push({ feld: 'inventarnummer', meldung: `Inventarnummer ${maschine.inventarnummer} ist bereits vergeben.` });
  }
  const mitSeriennummer = maschine.seriennummer ? await repository.findeMitSeriennummer(modellId, maschine.seriennummer) : undefined;
  if (mitSeriennummer && mitSeriennummer.id !== eigeneId) {
    fehler.push({ feld: 'seriennummer', meldung: `Diese Seriennummer ist bei ${mitSeriennummer.inventarnummer} (gleiches Modell) schon eingetragen.` });
  }
  if (fehler.length > 0) throw HttpFehler.ungueltig(fehler, 'Doppelter Eintrag.');
}
