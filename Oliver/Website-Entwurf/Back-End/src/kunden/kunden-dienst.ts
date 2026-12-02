import type { Abfrager, Datenbank } from '../db/datenbank.ts';
import type { Seite } from '../gemeinsam/seiten.ts';
import { HttpFehler } from '../http/http-fehler.ts';
import type { AngemeldetesProfil } from '../http/router.ts';
import { dublettenMerkmale, findeDublettenGrund } from './dubletten.ts';
import { leseKundenEingabe } from './kunden-eingabe.ts';
import { KundenRepository } from './kunden-repository.ts';
import type { Kunde, KundenDaten, KundenListenEintrag, KundenSuche } from './kunden-typen.ts';

export interface DublettenTreffer {
  id: string;
  kundennummer: string;
  name: string;
  grund: string;
}

export class KundenDienst {
  private readonly datenbank: Datenbank;

  constructor(datenbank: Datenbank) {
    this.datenbank = datenbank;
  }

  async lade(id: string): Promise<Kunde> {
    const kunde = await new KundenRepository(this.datenbank).lade(id);
    if (!kunde) throw HttpFehler.nichtGefunden('Kunde');
    return kunde;
  }

  suche(suche: KundenSuche): Promise<Seite<KundenListenEintrag>> {
    return new KundenRepository(this.datenbank).suche(suche);
  }

  async erstelle(eingabe: unknown, profil: AngemeldetesProfil): Promise<Kunde> {
    const { daten, isDublettePruefungBestaetigt } = leseKundenEingabe(eingabe, false);
    const id = await this.datenbank.transaktion({ akteurId: profil.id, quelle: 'formular' }, async (transaktion) => {
      const repository = new KundenRepository(transaktion);
      if (!isDublettePruefungBestaetigt) await pruefeAufDubletten(transaktion, daten);
      return repository.legeAn(await repository.naechsteKundennummer(), daten);
    });
    return this.lade(id);
  }

  async aktualisiere(id: string, eingabe: unknown, profil: AngemeldetesProfil): Promise<Kunde> {
    const { daten, version } = leseKundenEingabe(eingabe, true);
    await this.datenbank.transaktion({ akteurId: profil.id, quelle: 'formular' }, async (transaktion) => {
      const repository = new KundenRepository(transaktion);
      if (!(await repository.lade(id))) throw HttpFehler.nichtGefunden('Kunde');
      const isGespeichert = await repository.aktualisiere(id, version ?? '', daten);
      if (!isGespeichert) {
        throw HttpFehler.konflikt(
          'VERALTET',
          'Der Kunde wurde inzwischen von jemand anderem geändert. Bitte neu laden und erneut speichern.',
        );
      }
    });
    return this.lade(id);
  }
}

async function pruefeAufDubletten(transaktion: Abfrager, daten: KundenDaten): Promise<void> {
  const merkmale = dublettenMerkmale(daten);
  const vergleichskunden = await new KundenRepository(transaktion).vergleichskunden();
  const treffer = vergleichskunden
    .map((kunde) => ({ kunde, grund: findeDublettenGrund(merkmale, kunde) }))
    .filter((kandidat): kandidat is { kunde: typeof kandidat.kunde; grund: string } => kandidat.grund !== null)
    .map<DublettenTreffer>(({ kunde, grund }) => ({ id: kunde.id, kundennummer: kunde.kundennummer, name: kunde.name, grund }));
  if (treffer.length === 0) return;
  throw HttpFehler.konflikt('MOEGLICHE_DUBLETTE', 'Dieser Kunde ist möglicherweise schon angelegt.', { treffer });
}
