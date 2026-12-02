import { Maschinenstatus } from '../../core/api/api.typen';

export const MASCHINENSTATUS_TEXT: Record<Maschinenstatus, string> = {
  im_bestand: 'Im Bestand',
  in_wartung: 'In Wartung',
  defekt: 'Defekt',
  ausgemustert: 'Ausgemustert',
};

export const WARTUNGSART_TEXT: Record<string, string> = {
  inspektion: 'Inspektion',
  reparatur: 'Reparatur',
  sicherheitspruefung: 'Sicherheitsprüfung',
  reinigung: 'Reinigung',
};

const INTERVALL_TEXT: Record<number, string> = {
  6: 'halbjährlich',
  12: 'jährlich',
  24: 'alle 2 Jahre',
};

export const MASCHINE_GRENZEN = {
  inventarnummerLaenge: 10,
  seriennummerLaenge: 80,
  notizLaenge: 4000,
  herstellerLaenge: 150,
  modellnummerLaenge: 60,
  bezeichnungLaenge: 200,
  fruehestesBaujahr: 1950,
  spaetestesBaujahr: 2100,
  minWartungsintervall: 1,
  maxWartungsintervall: 120,
  suchLaenge: 100,
} as const;

export const STANDARD_WARTUNGSINTERVALL_MONATE = 12;

export interface ModellFeld {
  name: 'bezeichnung' | 'hersteller' | 'herstellermodellnummer';
  beschriftung: string;
  platzhalter: string;
  maxLaenge: number;
}

export const NEUES_MODELL_FELDER: readonly ModellFeld[] = [
  {
    name: 'bezeichnung',
    beschriftung: 'Maschinentyp',
    platzhalter: 'z. B. Minibagger 3t',
    maxLaenge: MASCHINE_GRENZEN.bezeichnungLaenge,
  },
  {
    name: 'hersteller',
    beschriftung: 'Hersteller',
    platzhalter: 'z. B. Kubota',
    maxLaenge: MASCHINE_GRENZEN.herstellerLaenge,
  },
  {
    name: 'herstellermodellnummer',
    beschriftung: 'Modell des Herstellers',
    platzhalter: 'z. B. KX030-4',
    maxLaenge: MASCHINE_GRENZEN.modellnummerLaenge,
  },
];

export const MASCHINEN_TABELLENKOPF = [
  'Inventarnr.',
  'Typ',
  'Hersteller / Modell',
  'Baujahr',
  'Betriebsstd.',
  'Wartungsintervall',
  'Nächste Wartung',
  'Status',
] as const;

export function intervallText(monate: number): string {
  return INTERVALL_TEXT[monate] ?? `alle ${monate} Monate`;
}

export function wartungsartText(art: string): string {
  return WARTUNGSART_TEXT[art] ?? art;
}
