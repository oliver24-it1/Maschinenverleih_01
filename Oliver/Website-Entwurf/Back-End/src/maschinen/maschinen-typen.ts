import type { Wartungsart } from '../import/parser/wartungshistorie.ts';

export const MASCHINENSTATUS = ['im_bestand', 'in_wartung', 'defekt', 'ausgemustert'] as const;
export type Maschinenstatus = (typeof MASCHINENSTATUS)[number];

export const INVENTARNUMMER_FORMAT = /^M-\d{3,6}$/;
export const INVENTARNUMMER_PLATZHALTER = 'M-000';

export const MASCHINE_GRENZEN = {
  seriennummerLaenge: 80,
  notizLaenge: 4000,
  herstellerLaenge: 150,
  modellnummerLaenge: 60,
  bezeichnungLaenge: 200,
  inventarnummerLaenge: 10,
  fruehestesBaujahr: 1950,
  fruehestesDatum: '1950-01-01',
  maxAnschaffungspreis: 10_000_000,
  maxBetriebsstunden: 1_000_000,
  minWartungsintervall: 1,
  maxWartungsintervall: 120,
} as const;

export interface ModellDaten {
  hersteller: string;
  herstellermodellnummer: string;
  bezeichnung: string;
  wartungsintervallMonate: number;
}

export interface MaschinenDaten {
  inventarnummer: string;
  seriennummer: string | null;
  baujahr: number | null;
  anschaffungsdatum: string | null;
  anschaffungspreisNetto: number | null;
  status: Maschinenstatus;
  betriebsstunden: number;
  ausgemustertAm: string | null;
  notiz: string | null;
}

export interface Modell extends ModellDaten {
  id: string;
  herstellerId: string;
  anzahlMaschinen: number;
  version: string;
}

export interface Wartung {
  id: string;
  art: string;
  status: string;
  durchgefuehrtAm: string | null;
  geplantFuer: string | null;
  betriebsstunden: number | null;
  beschreibung: string | null;
  kostenBrutto: number | null;
  naechsteFaelligAm: string | null;
}

export interface Garantie {
  id: string;
  garantiegeber: string;
  beginn: string;
  ende: string;
  status: string;
}

export interface Maschine extends MaschinenDaten {
  id: string;
  modell: Modell;
  version: string;
  wartungen: Wartung[];
  garantien: Garantie[];
  naechsteWartung: string | null;
}

export interface MaschinenListenEintrag {
  id: string;
  inventarnummer: string;
  typ: string;
  hersteller: string;
  modell: string;
  baujahr: number | null;
  betriebsstunden: number;
  status: string;
  wartungsintervallMonate: number;
  letzteWartung: string | null;
  naechsteFaellig: string | null;
}

export interface MaschinenSuche {
  suchbegriff: string | null;
  status: Maschinenstatus | null;
  modellId: string | null;
  seite: number;
  proSeite: number;
}

export interface NeueWartung {
  art: Wartungsart;
  status: 'geplant' | 'abgeschlossen';
  durchgefuehrtAm: string | null;
  geplantFuer: string | null;
  betriebsstunden: number | null;
  beschreibung: string | null;
  kostenBrutto: number | null;
  naechsteFaelligAm: string | null;
}

export interface NeueGarantie {
  garantiegeber: string;
  beginn: string;
  ende: string;
  status: 'aktiv' | 'erloschen';
  bedingungen: string | null;
}
