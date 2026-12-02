// npm run benutzer -- anlegen <benutzername> "<Anzeigename>" <mitarbeiter|admin>
// npm run benutzer -- passwort <benutzername>
// npm run benutzer -- liste
// Das Passwort wird zufällig erzeugt und einmal angezeigt, alternativ über NEUES_PASSWORT übergeben.
import { randomBytes } from 'node:crypto';

import { KontoDienst } from '../src/auth/konto-dienst.ts';
import { konfiguration } from '../src/config.ts';
import { Datenbank } from '../src/db/datenbank.ts';
import type { Rolle } from '../src/http/router.ts';

const ZUFALLSPASSWORT_BYTES = 15;
const ROLLEN: readonly string[] = ['mitarbeiter', 'admin'];
const AUFRUF = [
  'Aufruf:',
  '  npm run benutzer -- anlegen <benutzername> "<Anzeigename>" <mitarbeiter|admin>',
  '  npm run benutzer -- passwort <benutzername>',
  '  npm run benutzer -- liste',
].join('\n');

const [befehl, benutzername, anzeigename, rolle] = process.argv.slice(2);
const vorgegebenesPasswort = process.env['NEUES_PASSWORT'];

function erzeugePasswort(): string {
  return vorgegebenesPasswort || randomBytes(ZUFALLSPASSWORT_BYTES).toString('base64url');
}

function zeigePasswort(text: string, passwort: string): void {
  if (!vorgegebenesPasswort) console.log(`${text}: ${passwort}\nBitte sicher notieren – es wird nicht gespeichert.`);
}

function isRolle(wert: string | undefined): wert is Rolle {
  return wert !== undefined && ROLLEN.includes(wert);
}

async function legeKontoAn(kontoDienst: KontoDienst): Promise<void> {
  if (!benutzername || !anzeigename || !isRolle(rolle)) throw new Error(AUFRUF);
  const passwort = erzeugePasswort();
  await kontoDienst.legeKontoAn(benutzername, anzeigename, rolle, passwort);
  console.log(`Konto „${benutzername}“ (${rolle}) angelegt.`);
  zeigePasswort('Einmaliges Passwort', passwort);
}

async function setzePasswort(kontoDienst: KontoDienst): Promise<void> {
  if (!benutzername) throw new Error(AUFRUF);
  const passwort = erzeugePasswort();
  await kontoDienst.setzePasswort(benutzername, passwort);
  console.log(`Passwort für „${benutzername}“ neu gesetzt, alle Sitzungen beendet.`);
  zeigePasswort('Neues Passwort', passwort);
}

async function listeKonten(kontoDienst: KontoDienst): Promise<void> {
  console.table(await kontoDienst.listeKonten());
}

const BEFEHLE: Record<string, (kontoDienst: KontoDienst) => Promise<void>> = {
  anlegen: legeKontoAn,
  passwort: setzePasswort,
  liste: listeKonten,
};

const datenbank = await Datenbank.oeffne(konfiguration.datenverzeichnis, konfiguration.sqlVerzeichnis);
try {
  const ausfuehren = BEFEHLE[befehl ?? ''];
  if (!ausfuehren) throw new Error(AUFRUF);
  await ausfuehren(new KontoDienst(datenbank));
} catch (fehler) {
  console.error(fehler instanceof Error ? fehler.message : fehler);
  process.exitCode = 1;
} finally {
  await datenbank.schliesse();
}
