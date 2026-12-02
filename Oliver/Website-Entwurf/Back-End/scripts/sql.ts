// npm run sql                                  interaktiv, Anweisungen mit ; abschließen
// npm run sql -- "SELECT * FROM kunde LIMIT 5" einzelne Abfrage
// \dt Tabellen · \d <tabelle> Spalten · \q beenden
// Jede Anweisung läuft READ ONLY und wird zurückgerollt; Änderungen gehören in die Oberfläche (Audit-Trail).
import net from 'node:net';
import readline from 'node:readline';

import { konfiguration } from '../src/config.ts';
import { Datenbank } from '../src/db/datenbank.ts';

const MAX_ANGEZEIGTE_ZEILEN = 200;
const MAX_ZELLENBREITE = 60;
const LEERER_WERT = '∅';
const PROMPT = 'kettenhof> ';
const FORTSETZUNGS_PROMPT = '   ...> ';
const BEENDEN = '\\q';
const META_BEFEHL_PRAEFIX = '\\';
const TABELLEN_BEFEHL = '\\dt';
const SPALTEN_BEFEHL = /^\\d\s+"?([A-Za-z_][A-Za-z0-9_]*)"?$/;
const TRANSAKTIONSBEFEHL = /^\s*(BEGIN|START|COMMIT|END|ROLLBACK|ABORT|SAVEPOINT|RELEASE|PREPARE|SET\s+(SESSION|default_transaction))/i;

const TABELLEN_ABFRAGE = `
  SELECT c.relname AS tabelle,
         (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) AS n FROM public.%I', c.relname), false, true, '')))[1]::text::bigint AS zeilen
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND c.relkind = 'r' ORDER BY 1`;

const SPALTEN_ABFRAGE = `
  SELECT column_name AS spalte, data_type AS typ, is_nullable AS null_erlaubt, column_default AS standard
    FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = $1 ORDER BY ordinal_position`;

function isPortBelegt(host: string, port: number): Promise<boolean> {
  return new Promise((erfuellt) => {
    const verbindung = net.connect({ host, port });
    verbindung.once('connect', () => {
      verbindung.destroy();
      erfuellt(true);
    });
    verbindung.once('error', () => erfuellt(false));
  });
}

function kuerzeZelle(wert: unknown): unknown {
  if (wert === null || wert === undefined) return LEERER_WERT;
  if (wert instanceof Date) return wert.toISOString();
  const text = typeof wert === 'object' ? JSON.stringify(wert) : String(wert);
  return text.length > MAX_ZELLENBREITE ? `${text.slice(0, MAX_ZELLENBREITE - 1)}…` : wert;
}

function zeigeErgebnis(zeilen: Record<string, unknown>[]): void {
  if (zeilen.length === 0) {
    console.log('(keine Zeilen)');
    return;
  }
  const sichtbareZeilen = zeilen
    .slice(0, MAX_ANGEZEIGTE_ZEILEN)
    .map((zeile) => Object.fromEntries(Object.entries(zeile).map(([spalte, wert]) => [spalte, kuerzeZelle(wert)])));
  console.table(sichtbareZeilen);
  const isGekuerzt = zeilen.length > MAX_ANGEZEIGTE_ZEILEN;
  console.log(isGekuerzt ? `${zeilen.length} Zeilen, die ersten ${MAX_ANGEZEIGTE_ZEILEN} angezeigt.` : `${zeilen.length} Zeile(n).`);
}

async function fuehreNurLesendAus(datenbank: Datenbank, sql: string): Promise<Record<string, unknown>[]> {
  await datenbank.abfrage('BEGIN TRANSACTION READ ONLY');
  try {
    return await datenbank.abfrage(sql);
  } finally {
    await datenbank.abfrage('ROLLBACK');
  }
}

async function fuehreAus(datenbank: Datenbank, eingabe: string): Promise<void> {
  const sql = eingabe.trim().replace(/;\s*$/, '');
  if (!sql) return;
  const spaltenBefehl = SPALTEN_BEFEHL.exec(sql);
  if (sql === TABELLEN_BEFEHL) return zeigeErgebnis(await datenbank.abfrage(TABELLEN_ABFRAGE));
  if (spaltenBefehl) return zeigeErgebnis(await datenbank.abfrage(SPALTEN_ABFRAGE, [spaltenBefehl[1]]));
  if (TRANSAKTIONSBEFEHL.test(sql)) {
    console.log('Transaktions- und Sitzungsbefehle sind hier nicht erlaubt (Konsole ist nur lesend).');
    return;
  }
  zeigeErgebnis(await fuehreNurLesendAus(datenbank, sql));
}

function meldeFehler(fehler: unknown): void {
  console.error('Fehler:', fehler instanceof Error ? fehler.message : fehler);
}

async function starteKonsole(datenbank: Datenbank): Promise<void> {
  console.log('SQL-Konsole (nur lesend). Anweisung mit ; abschließen. \\dt Tabellen, \\d <tabelle> Spalten, \\q beenden.');
  const konsole = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
  let puffer = '';
  konsole.setPrompt(PROMPT);
  konsole.prompt();
  for await (const zeile of konsole) {
    const eingabe = zeile.trim();
    const isMetaBefehl = !puffer && eingabe.startsWith(META_BEFEHL_PRAEFIX);
    if (isMetaBefehl && eingabe === BEENDEN) break;
    if (isMetaBefehl) await fuehreAus(datenbank, eingabe).catch(meldeFehler);
    else if (eingabe) puffer += `${zeile}\n`;
    if (!isMetaBefehl && eingabe.endsWith(';')) {
      await fuehreAus(datenbank, puffer).catch(meldeFehler);
      puffer = '';
    }
    konsole.setPrompt(puffer ? FORTSETZUNGS_PROMPT : PROMPT);
    konsole.prompt();
  }
  konsole.close();
}

if (await isPortBelegt(konfiguration.host, konfiguration.port)) {
  console.error(`Auf ${konfiguration.host}:${konfiguration.port} läuft noch der API-Server. Bitte erst beenden (Strg+C), dann erneut starten.`);
  process.exit(1);
}

const datenbank = await Datenbank.oeffne(konfiguration.datenverzeichnis, konfiguration.sqlVerzeichnis);
try {
  const einzelneAbfrage = process.argv.slice(2).join(' ').trim();
  if (einzelneAbfrage) await fuehreAus(datenbank, einzelneAbfrage);
  else await starteKonsole(datenbank);
} catch (fehler) {
  meldeFehler(fehler);
  process.exitCode = 1;
} finally {
  await datenbank.schliesse();
}
