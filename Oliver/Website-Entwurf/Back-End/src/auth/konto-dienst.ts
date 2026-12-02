import { randomUUID } from 'node:crypto';

import type { Datenbank } from '../db/datenbank.ts';
import type { Rolle } from '../http/router.ts';
import { AnmeldeRepository } from './anmelde-repository.ts';
import { findePasswortRegelverstoss, hashePasswort } from './passwort.ts';

const BENUTZERNAME_FORMAT = /^[a-z0-9._-]{3,50}$/i;

export class KontoDienst {
  private readonly datenbank: Datenbank;

  constructor(datenbank: Datenbank) {
    this.datenbank = datenbank;
  }

  async legeKontoAn(benutzername: string, anzeigename: string, rolle: Rolle, passwort: string): Promise<string> {
    if (!BENUTZERNAME_FORMAT.test(benutzername)) {
      throw new Error('Benutzername: 3–50 Zeichen, nur Buchstaben, Ziffern, Punkt, Unterstrich, Bindestrich.');
    }
    pruefePasswortRegeln(passwort, benutzername);
    const profilId = randomUUID();
    const passwortHash = await hashePasswort(passwort);
    await this.datenbank.transaktion({ akteurId: profilId, quelle: 'system' }, (transaktion) =>
      new AnmeldeRepository(transaktion).legeKontoAn({ profilId, benutzername, anzeigename, rolle, passwortHash }),
    );
    return profilId;
  }

  async setzePasswort(benutzername: string, passwort: string): Promise<void> {
    pruefePasswortRegeln(passwort, benutzername);
    const repository = new AnmeldeRepository(this.datenbank);
    const profilId = await repository.setzePasswortHash(benutzername, await hashePasswort(passwort));
    if (!profilId) throw new Error(`Benutzer „${benutzername}“ existiert nicht.`);
    await repository.loescheSitzungenVon(profilId);
  }

  listeKonten(): Promise<Record<string, unknown>[]> {
    return new AnmeldeRepository(this.datenbank).listeKonten();
  }
}

function pruefePasswortRegeln(passwort: string, benutzername: string): void {
  const regelverstoss = findePasswortRegelverstoss(passwort, benutzername);
  if (regelverstoss) throw new Error(regelverstoss);
}
