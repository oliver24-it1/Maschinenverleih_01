import { AENDERUNGSQUELLEN, AuditRepository, PROTOKOLLIERTE_TABELLEN } from '../audit/audit-repository.ts';
import type { Datenbank } from '../db/datenbank.ts';
import { idAusPfad } from '../gemeinsam/pruefer.ts';
import { HttpFehler } from '../http/http-fehler.ts';
import { HTTP_STATUS } from '../http/http-status.ts';
import type { Anfrage, Router } from '../http/router.ts';
import { type Analyse, type ImportArt, ohneInterneDaten } from '../import/analyse.ts';
import { type ImportTabelle, MAX_ZEILEN, pruefeImportTabelle } from '../import/import-tabelle.ts';
import { KundenImport } from '../import/kunden/kunden-import.ts';
import { MaschinenImport } from '../import/maschinen/maschinen-import.ts';
import { angemeldetesProfil, leseAuswahl, leseSuchparameter } from './anfrage-parameter.ts';

const IMPORT_MAX_BYTES = 8 * 1024 * 1024;
const AUDIT_STANDARD_PRO_SEITE = 50;
const IMPORTARTEN: readonly ImportArt[] = ['kunden', 'maschinen'];

interface ImportAnfrage {
  tabelle: ImportTabelle;
  dublettenEinbeziehen: Set<number>;
}

function leseImportAnfrage(anfrage: Anfrage): ImportAnfrage {
  const { einbeziehen, ...tabelle } = (anfrage.koerper ?? {}) as Record<string, unknown>;
  const zeilennummern = Array.isArray(einbeziehen)
    ? einbeziehen.filter((nummer): nummer is number => Number.isInteger(nummer)).slice(0, MAX_ZEILEN)
    : [];
  return { tabelle: pruefeImportTabelle(tabelle), dublettenEinbeziehen: new Set(zeilennummern) };
}

function leseImportArt(anfrage: Anfrage): ImportArt {
  const art = leseAuswahl(anfrage.pfadParameter['art'] ?? null, IMPORTARTEN);
  if (!art) throw HttpFehler.nichtGefunden('Importart');
  return art;
}

export function registriereImportRouten(router: Router, datenbank: Datenbank): void {
  const kundenImport = new KundenImport(datenbank);
  const maschinenImport = new MaschinenImport(datenbank);
  const audit = new AuditRepository(datenbank);

  router.post(
    '/api/import/:art/vorschau',
    async (anfrage) => {
      const { tabelle } = leseImportAnfrage(anfrage);
      const isKundenImport = leseImportArt(anfrage) === 'kunden';
      const analyse: Analyse<unknown> = isKundenImport ? await kundenImport.analysiere(tabelle) : await maschinenImport.analysiere(tabelle);
      return { daten: ohneInterneDaten(analyse) };
    },
    { maxBytes: IMPORT_MAX_BYTES },
  );

  router.post(
    '/api/import/:art/uebernehmen',
    async (anfrage) => {
      const { tabelle, dublettenEinbeziehen } = leseImportAnfrage(anfrage);
      const profil = angemeldetesProfil(anfrage);
      const isKundenImport = leseImportArt(anfrage) === 'kunden';
      const ergebnis = isKundenImport
        ? await kundenImport.uebernehme(tabelle, dublettenEinbeziehen, profil)
        : await maschinenImport.uebernehme(tabelle, profil);
      return { status: HTTP_STATUS.erstellt, daten: ergebnis };
    },
    { maxBytes: IMPORT_MAX_BYTES },
  );

  router.get('/api/import/laeufe', async () => ({ daten: await audit.importLaeufe() }));

  router.get('/api/import/laeufe/:id', async (anfrage) => {
    const lauf = await audit.importLauf(idAusPfad(anfrage.pfadParameter['id']));
    if (!lauf) throw HttpFehler.nichtGefunden('Importlauf');
    return { daten: lauf };
  });

  router.get('/api/audit', async (anfrage) => {
    const parameter = anfrage.suchParameter;
    const suche = {
      ...leseSuchparameter(anfrage, AUDIT_STANDARD_PRO_SEITE),
      tabelle: leseAuswahl(parameter.get('tabelle'), PROTOKOLLIERTE_TABELLEN),
      quelle: leseAuswahl(parameter.get('quelle'), AENDERUNGSQUELLEN),
    };
    return { daten: await audit.liste(suche) };
  });
}
