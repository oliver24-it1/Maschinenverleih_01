export type Kundentyp = 'privat' | 'unternehmen';
export type Kundenstatus = 'aktiv' | 'gesperrt';
export type TelefonArt = 'festnetz' | 'mobil' | 'fax' | 'privat';
export type Maschinenstatus = 'im_bestand' | 'in_wartung' | 'defekt' | 'ausgemustert';
export type Rolle = 'mitarbeiter' | 'admin';

export interface Profil {
  id: string;
  anzeigename: string;
  rolle: Rolle;
  benutzername: string;
}

export interface Seite<T> {
  eintraege: T[];
  gesamt: number;
}

export interface Anschrift {
  strasse: string;
  hausnummer: string;
  adresszusatz: string | null;
  plz: string;
  ort: string;
}

export interface Telefon {
  telefon: string;
  art: TelefonArt;
}

export interface KundeEingabe {
  kundentyp: Kundentyp;
  firmenname: string | null;
  vorname: string | null;
  nachname: string | null;
  ustIdnr: string | null;
  kundeSeit: string | null;
  beschreibung: string | null;
  status: Kundenstatus;
  emails: string[];
  telefone: Telefon[];
  anschrift: Anschrift;
  version?: string;
  dublettenBestaetigt?: boolean;
}

export interface Kunde extends Omit<KundeEingabe, 'anschrift' | 'version' | 'dublettenBestaetigt'> {
  id: string;
  kundennummer: string;
  anschrift: Anschrift | null;
  version: string;
  erstelltAm: string;
}

export interface KundenListenEintrag {
  id: string;
  kundennummer: string;
  kundentyp: Kundentyp;
  name: string;
  ansprechpartner: string | null;
  email: string | null;
  telefon: string | null;
  ort: string | null;
  status: Kundenstatus;
}

export interface DublettenTreffer {
  id: string;
  kundennummer: string;
  name: string;
  grund: string;
}

export interface Modell {
  id: string;
  herstellerId: string;
  hersteller: string;
  herstellermodellnummer: string;
  bezeichnung: string;
  wartungsintervallMonate: number;
  anzahlMaschinen: number;
  version: string;
}

export interface NeuesModell {
  hersteller: string;
  herstellermodellnummer: string;
  bezeichnung: string;
  wartungsintervallMonate: number | null;
}

export interface ModellEingabe {
  bezeichnung: string;
  wartungsintervallMonate: number | null;
  version: string;
}

export interface MaschineEingabe {
  inventarnummer: string | null;
  modellId: string | null;
  neuesModell: NeuesModell | null;
  seriennummer: string | null;
  baujahr: number | null;
  anschaffungsdatum: string | null;
  anschaffungspreisNetto: number | null;
  status: Maschinenstatus;
  betriebsstunden: number | null;
  ausgemustertAm: string | null;
  notiz: string | null;
  version?: string;
  betriebsstundenKorrektur?: boolean;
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

export interface Maschine {
  id: string;
  inventarnummer: string;
  seriennummer: string | null;
  baujahr: number | null;
  anschaffungsdatum: string | null;
  anschaffungspreisNetto: number | null;
  status: Maschinenstatus;
  betriebsstunden: number;
  ausgemustertAm: string | null;
  notiz: string | null;
  version: string;
  modell: Modell;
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
  status: Maschinenstatus;
  wartungsintervallMonate: number;
  letzteWartung: string | null;
  naechsteFaellig: string | null;
}

export type ImportArt = 'kunden' | 'maschinen';
export type ZeilenStatus = 'neu' | 'vorhanden' | 'dublette' | 'fehler' | 'ignoriert';
export type Schwere = 'fehler' | 'warnung' | 'hinweis';

export interface ImportMeldung {
  schwere: Schwere;
  feld?: string;
  text: string;
}

export interface ImportZeile {
  zeilennummer: number;
  status: ZeilenStatus;
  schluessel: string | null;
  anzeige: Record<string, string>;
  meldungen: ImportMeldung[];
  dubletteVon?: string;
}

export interface ImportZusammenfassung {
  gesamt: number;
  neu: number;
  vorhanden: number;
  dublette: number;
  fehler: number;
  ignoriert: number;
  warnungen: number;
}

export interface SpaltenUebersicht {
  erkannt: { spalte: string; feld: string }[];
  ignoriert: string[];
  fehlendePflicht: string[];
}

export interface ImportAnalyse {
  art: ImportArt;
  dateiname: string;
  tabellenblatt: string;
  inhaltSha256: string;
  spalten: SpaltenUebersicht;
  hinweise: string[];
  zeilen: ImportZeile[];
  zusammenfassung: ImportZusammenfassung;
}

export interface ImportTabelle {
  dateiname: string;
  tabellenblatt: string;
  kopfzeile: string[];
  zeilen: { zeilennummer: number; zellen: string[] }[];
}

export interface UebernahmeErgebnis {
  laufId: string;
  uebernommen: number;
  zusammenfassung: ImportZusammenfassung;
}

export interface ProtokollZeile {
  zeile: number;
  status: ZeilenStatus;
  uebernommen: boolean;
  schluessel: string | null;
  anzeige: Record<string, string>;
  meldungen: ImportMeldung[];
  dubletteVon: string | null;
}

export interface ImportLauf {
  id: string;
  art: ImportArt;
  dateiname: string;
  tabellenblatt: string;
  zeitpunkt: string;
  gestartetVon: string;
  anzahlZeilen: number;
  anzahlNeu: number;
  anzahlVorhanden: number;
  anzahlDubletten: number;
  anzahlFehler: number;
  inhaltSha256: string;
  protokoll?: { hinweise: string[]; zeilen: ProtokollZeile[] };
}

export type AuditAktion = 'insert' | 'update' | 'delete';
export type Aenderungsquelle = 'formular' | 'import' | 'system';

export interface AuditEintrag {
  id: string;
  zeitpunkt: string;
  akteur: string | null;
  aktion: AuditAktion;
  tabellenname: string;
  datensatzId: string;
  alteWerte: Record<string, unknown> | null;
  neueWerte: Record<string, unknown> | null;
  quelle: Aenderungsquelle | null;
  importLaufId: string | null;
}
