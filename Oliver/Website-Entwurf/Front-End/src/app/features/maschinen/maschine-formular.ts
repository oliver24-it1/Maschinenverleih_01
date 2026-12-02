import { FormControl, FormGroup } from '@angular/forms';

import {
  Maschine,
  MaschineEingabe,
  Maschinenstatus,
  ModellEingabe,
  NeuesModell,
} from '../../core/api/api.typen';
import { STANDARD_WARTUNGSINTERVALL_MONATE } from './maschinen-texte';

export const NEUES_MODELL_AUSWAHL = 'neu';
const KEIN_MODELL_GEWAEHLT = '';
const STANDARD_BETRIEBSSTUNDEN = '0';
const DEZIMALKOMMA = ',';
const PUNKT_ALS_DEZIMALTRENNER = /^\d+\.\d{1,2}$/;

function textFeld(wert = ''): FormControl<string> {
  return new FormControl(wert, { nonNullable: true });
}

function zahlFeld(wert: number | null = null): FormControl<number | null> {
  return new FormControl<number | null>(wert, { nonNullable: true });
}

function textOderNull(text: string): string | null {
  return text.trim() || null;
}

// „1.250,50“ und „1250,5“ (deutsch) sowie „120.5“ (Punkt als Dezimaltrenner) werden verstanden.
function vereinheitlicheDezimaltrenner(zahl: string): string {
  if (zahl.includes(DEZIMALKOMMA)) return zahl.replace(/\./g, '').replace(DEZIMALKOMMA, '.');
  return PUNKT_ALS_DEZIMALTRENNER.test(zahl) ? zahl : zahl.replace(/\./g, '');
}

export function leseZahl(eingabe: string): number | null {
  const bereinigt = eingabe.replace(/\s|€/g, '');
  return bereinigt ? Number(vereinheitlicheDezimaltrenner(bereinigt)) : null;
}

function alsDeutscheZahl(zahl: number | null): string {
  return zahl === null ? '' : String(zahl).replace('.', DEZIMALKOMMA);
}

export function erstelleMaschinenFormular() {
  return new FormGroup({
    inventarnummer: textFeld(),
    modellAuswahl: textFeld(KEIN_MODELL_GEWAEHLT),
    neuesModell: new FormGroup({
      bezeichnung: textFeld(),
      hersteller: textFeld(),
      herstellermodellnummer: textFeld(),
      wartungsintervallMonate: zahlFeld(STANDARD_WARTUNGSINTERVALL_MONATE),
    }),
    seriennummer: textFeld(),
    baujahr: zahlFeld(),
    anschaffungsdatum: textFeld(),
    anschaffungspreisNetto: textFeld(),
    status: new FormControl<Maschinenstatus>('im_bestand', { nonNullable: true }),
    betriebsstunden: textFeld(STANDARD_BETRIEBSSTUNDEN),
    betriebsstundenKorrektur: new FormControl(false, { nonNullable: true }),
    ausgemustertAm: textFeld(),
    notiz: textFeld(),
  });
}

export function erstelleModellFormular() {
  return new FormGroup({
    bezeichnung: textFeld(),
    wartungsintervallMonate: zahlFeld(),
  });
}

export type MaschinenFormular = ReturnType<typeof erstelleMaschinenFormular>;
export type ModellFormular = ReturnType<typeof erstelleModellFormular>;
type MaschinenFormularwerte = ReturnType<MaschinenFormular['getRawValue']>;
type ModellFormularwerte = ReturnType<ModellFormular['getRawValue']>;

function alsNeuesModell(werte: MaschinenFormularwerte['neuesModell']): NeuesModell {
  return {
    hersteller: werte.hersteller.trim(),
    herstellermodellnummer: werte.herstellermodellnummer.trim(),
    bezeichnung: werte.bezeichnung.trim(),
    wartungsintervallMonate: werte.wartungsintervallMonate,
  };
}

export function alsMaschineEingabe(werte: MaschinenFormularwerte): MaschineEingabe {
  const isNeuesModell = werte.modellAuswahl === NEUES_MODELL_AUSWAHL;
  const isAusgemustert = werte.status === 'ausgemustert';
  return {
    inventarnummer: textOderNull(werte.inventarnummer)?.toUpperCase() ?? null,
    modellId: isNeuesModell ? null : textOderNull(werte.modellAuswahl),
    neuesModell: isNeuesModell ? alsNeuesModell(werte.neuesModell) : null,
    seriennummer: textOderNull(werte.seriennummer),
    baujahr: werte.baujahr,
    anschaffungsdatum: textOderNull(werte.anschaffungsdatum),
    anschaffungspreisNetto: leseZahl(werte.anschaffungspreisNetto),
    status: werte.status,
    betriebsstunden: leseZahl(werte.betriebsstunden),
    ausgemustertAm: isAusgemustert ? textOderNull(werte.ausgemustertAm) : null,
    notiz: textOderNull(werte.notiz),
  };
}

export function alsModellEingabe(werte: ModellFormularwerte, version: string): ModellEingabe {
  return {
    bezeichnung: werte.bezeichnung.trim(),
    wartungsintervallMonate: werte.wartungsintervallMonate,
    version,
  };
}

export function uebertrageMaschineInFormular(
  formular: MaschinenFormular,
  maschine: Maschine,
): void {
  formular.reset({
    inventarnummer: maschine.inventarnummer,
    modellAuswahl: maschine.modell.id,
    seriennummer: maschine.seriennummer ?? '',
    baujahr: maschine.baujahr,
    anschaffungsdatum: maschine.anschaffungsdatum ?? '',
    anschaffungspreisNetto: alsDeutscheZahl(maschine.anschaffungspreisNetto),
    status: maschine.status,
    betriebsstunden: alsDeutscheZahl(maschine.betriebsstunden),
    betriebsstundenKorrektur: false,
    ausgemustertAm: maschine.ausgemustertAm ?? '',
    notiz: maschine.notiz ?? '',
  });
}

export function uebertrageModellInFormular(formular: ModellFormular, maschine: Maschine): void {
  formular.reset({
    bezeichnung: maschine.modell.bezeichnung,
    wartungsintervallMonate: maschine.modell.wartungsintervallMonate,
  });
}
