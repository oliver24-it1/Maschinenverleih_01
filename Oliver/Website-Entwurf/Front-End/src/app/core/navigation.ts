export interface NavEintrag {
  bezeichnung: string;
  /** Fehlt der Pfad, ist das Modul noch nicht umgesetzt (Platzhalter). */
  pfad?: string;
}

export const HAUPTNAVIGATION: readonly NavEintrag[] = [
  { bezeichnung: 'Home', pfad: '/' },
  { bezeichnung: 'Import', pfad: '/stammdaten' },
  { bezeichnung: 'Kunden', pfad: '/kunden' },
  { bezeichnung: 'Maschinen', pfad: '/maschinen' },
  { bezeichnung: 'Protokoll', pfad: '/protokoll' },
  { bezeichnung: 'Reservierung' },
  { bezeichnung: 'Verleih' },
];

export const SLOGAN = 'Leih an Rhein und Ruhr, rund um die Uhr';
