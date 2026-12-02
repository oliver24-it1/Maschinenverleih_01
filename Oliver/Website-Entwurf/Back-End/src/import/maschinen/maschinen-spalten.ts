import type { SpaltenDefinition } from '../spalten-zuordnung.ts';

export type MaschinenFeld =
  | 'geraet'
  | 'anschaffung'
  | 'intervall'
  | 'wartungsdatum'
  | 'arbeiten'
  | 'durchgefuehrtVon'
  | 'kosten'
  | 'betriebsstunden'
  | 'naechsteWartung'
  | 'bemerkung';

export const EINZEILIGE_MASCHINEN_FELDER: readonly MaschinenFeld[] = ['geraet', 'anschaffung', 'intervall', 'naechsteWartung', 'bemerkung'];

export const MASCHINEN_SPALTEN: SpaltenDefinition<MaschinenFeld>[] = [
  { feld: 'geraet', bezeichnung: 'Gerät (Inventarnr., Typ, Hersteller, Modell)', aliase: ['präfix:geraet', 'präfix:maschine'], isPflicht: true },
  { feld: 'anschaffung', bezeichnung: 'Anschaffung (Datum, Preis)', aliase: ['präfix:anschaffung'] },
  { feld: 'intervall', bezeichnung: 'Wartungsintervall', aliase: ['präfix:wartungsintervall', 'intervall'], isPflicht: true },
  { feld: 'wartungsdatum', bezeichnung: 'Wartungstermine', aliase: ['präfix:wartungsdatum'] },
  { feld: 'arbeiten', bezeichnung: 'Durchgeführte Arbeiten', aliase: ['präfix:wartungsdaten', 'präfix:arbeiten'] },
  { feld: 'durchgefuehrtVon', bezeichnung: 'Durchgeführt von', aliase: ['präfix:durchgefuehrt'] },
  { feld: 'kosten', bezeichnung: 'Kosten netto', aliase: ['präfix:kosten'] },
  { feld: 'betriebsstunden', bezeichnung: 'Betriebsstunden', aliase: ['präfix:betriebsstunden'] },
  { feld: 'naechsteWartung', bezeichnung: 'Nächste Wartung', aliase: ['präfix:naechstewartung'] },
  { feld: 'bemerkung', bezeichnung: 'Bemerkung', aliase: ['bemerkung', 'anmerkung'] },
];
