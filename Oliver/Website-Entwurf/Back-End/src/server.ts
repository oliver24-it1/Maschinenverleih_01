import http from 'node:http';

import { App } from './app.ts';
import { AnmeldeRepository } from './auth/anmelde-repository.ts';
import { konfiguration } from './config.ts';
import { Datenbank } from './db/datenbank.ts';

const ANFRAGE_TIMEOUT_MS = 60_000;
const HEADER_TIMEOUT_MS = 15_000;

const datenbank = await Datenbank.oeffne(konfiguration.datenverzeichnis, konfiguration.sqlVerzeichnis);
const app = new App(datenbank, konfiguration);
const hasKonten = (await new AnmeldeRepository(datenbank).zaehleKonten()) > 0;

const server = http.createServer({ requestTimeout: ANFRAGE_TIMEOUT_MS, headersTimeout: HEADER_TIMEOUT_MS }, app.verarbeite);

server.listen(konfiguration.port, konfiguration.host, () => {
  console.log(`Kettenhof-API läuft auf http://${konfiguration.host}:${konfiguration.port} (Daten: ${konfiguration.datenverzeichnis})`);
  if (!hasKonten) console.log('Noch kein Benutzerkonto. Anlegen mit: npm run benutzer -- anlegen <benutzername> "<Anzeigename>" admin');
});

async function beenden(): Promise<void> {
  server.close();
  await datenbank.schliesse();
  process.exit(0);
}

process.on('SIGINT', beenden);
process.on('SIGTERM', beenden);
