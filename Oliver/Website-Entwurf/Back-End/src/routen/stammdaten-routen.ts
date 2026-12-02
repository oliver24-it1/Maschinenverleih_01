import { AuditRepository } from '../audit/audit-repository.ts';
import type { Datenbank } from '../db/datenbank.ts';
import { idAusPfad } from '../gemeinsam/pruefer.ts';
import { HTTP_STATUS } from '../http/http-status.ts';
import type { Router } from '../http/router.ts';
import { KundenDienst } from '../kunden/kunden-dienst.ts';
import { KUNDENSTATUS, KUNDENTYPEN } from '../kunden/kunden-typen.ts';
import { MaschinenDienst } from '../maschinen/maschinen-dienst.ts';
import { MASCHINENSTATUS } from '../maschinen/maschinen-typen.ts';
import { angemeldetesProfil, leseAuswahl, leseOptionaleId, leseSuchparameter } from './anfrage-parameter.ts';

export function registriereKundenRouten(router: Router, datenbank: Datenbank): void {
  const kunden = new KundenDienst(datenbank);
  const audit = new AuditRepository(datenbank);

  router.get('/api/kunden', async (anfrage) => {
    const parameter = anfrage.suchParameter;
    const suche = {
      ...leseSuchparameter(anfrage),
      kundentyp: leseAuswahl(parameter.get('typ'), KUNDENTYPEN),
      status: leseAuswahl(parameter.get('status'), KUNDENSTATUS),
    };
    return { daten: await kunden.suche(suche) };
  });

  router.get('/api/kunden/:id', async (anfrage) => ({ daten: await kunden.lade(idAusPfad(anfrage.pfadParameter['id'])) }));

  router.post('/api/kunden', async (anfrage) => ({
    status: HTTP_STATUS.erstellt,
    daten: await kunden.erstelle(anfrage.koerper, angemeldetesProfil(anfrage)),
  }));

  router.put('/api/kunden/:id', async (anfrage) => ({
    daten: await kunden.aktualisiere(idAusPfad(anfrage.pfadParameter['id']), anfrage.koerper, angemeldetesProfil(anfrage)),
  }));

  router.get('/api/kunden/:id/historie', async (anfrage) => {
    const id = idAusPfad(anfrage.pfadParameter['id']);
    await kunden.lade(id);
    return { daten: await audit.kundenHistorie(id) };
  });
}

export function registriereMaschinenRouten(router: Router, datenbank: Datenbank): void {
  const maschinen = new MaschinenDienst(datenbank);
  const audit = new AuditRepository(datenbank);

  router.get('/api/maschinen', async (anfrage) => {
    const parameter = anfrage.suchParameter;
    const suche = {
      ...leseSuchparameter(anfrage),
      status: leseAuswahl(parameter.get('status'), MASCHINENSTATUS),
      modellId: leseOptionaleId(parameter.get('modellId')),
    };
    return { daten: await maschinen.suche(suche) };
  });

  router.get('/api/maschinen/:id', async (anfrage) => ({ daten: await maschinen.lade(idAusPfad(anfrage.pfadParameter['id'])) }));

  router.post('/api/maschinen', async (anfrage) => ({
    status: HTTP_STATUS.erstellt,
    daten: await maschinen.erstelle(anfrage.koerper, angemeldetesProfil(anfrage)),
  }));

  router.put('/api/maschinen/:id', async (anfrage) => ({
    daten: await maschinen.aktualisiere(idAusPfad(anfrage.pfadParameter['id']), anfrage.koerper, angemeldetesProfil(anfrage)),
  }));

  router.get('/api/maschinen/:id/historie', async (anfrage) => {
    const id = idAusPfad(anfrage.pfadParameter['id']);
    await maschinen.lade(id);
    return { daten: await audit.maschinenHistorie(id) };
  });

  router.get('/api/modelle', async () => ({ daten: await maschinen.modelle() }));

  router.put('/api/modelle/:id', async (anfrage) => ({
    daten: await maschinen.aktualisiereModell(idAusPfad(anfrage.pfadParameter['id']), anfrage.koerper, angemeldetesProfil(anfrage)),
  }));
}
