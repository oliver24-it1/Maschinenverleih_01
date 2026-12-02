import type { Meldungen } from '../../gemeinsam/meldung.ts';
import { heuteIso } from '../../gemeinsam/pruefer.ts';
import type { Maschinenstatus, NeueGarantie } from '../../maschinen/maschinen-typen.ts';
import type { GelesenesDatum } from '../parser/datum.ts';
import { einzeilig } from '../parser/text.ts';

export interface GeleseneBemerkung {
  status: Maschinenstatus;
  garantie: NeueGarantie | null;
  notiz: string | null;
}

const IN_REPARATUR = /in reparatur/i;
const DEFEKT = /^defekt$/i;
const AUSGEMUSTERT_FRAGLICH = /ausgemustert\s*\?/i;
const GARANTIE_BIS = /garantie\s+bis\s+(?:(\d{1,2}[./]\d{1,2}[./])?(\d{4}))/i;
const GARANTIE_ENDE_MONAT_TAG = '-12-31';

function leseStatus(bemerkung: string, meldungen: Meldungen): Maschinenstatus {
  if (AUSGEMUSTERT_FRAGLICH.test(bemerkung)) {
    meldungen.warnung('bemerkung', 'Altsystem: „ausgemustert?“ – unklar, Status bleibt „im Bestand“. Bitte prüfen und ggf. ausmustern.');
  }
  if (IN_REPARATUR.test(bemerkung)) {
    meldungen.hinweis('bemerkung', '„z. Zt. in Reparatur“ → Status „in Wartung“.');
    return 'in_wartung';
  }
  return DEFEKT.test(bemerkung) ? 'defekt' : 'im_bestand';
}

function leseGarantie(bemerkung: string, anschaffung: GelesenesDatum | null, hersteller: string | null, meldungen: Meldungen): NeueGarantie | null {
  const treffer = GARANTIE_BIS.exec(bemerkung);
  if (!treffer) return null;
  if (!anschaffung) {
    meldungen.warnung('bemerkung', 'Garantie angegeben, aber Beginn (Anschaffung) unbekannt – Garantie nicht angelegt.');
    return null;
  }
  if (!hersteller) return null;
  const endjahr = treffer[2] ?? '';
  const ende = `${endjahr}${GARANTIE_ENDE_MONAT_TAG}`;
  const isErloschen = ende < heuteIso();
  if (isErloschen) meldungen.hinweis('bemerkung', `Garantie bis ${endjahr} – als „erloschen“ angelegt.`);
  return {
    garantiegeber: hersteller,
    beginn: anschaffung.iso,
    ende,
    status: isErloschen ? 'erloschen' : 'aktiv',
    bedingungen: `Aus Altsystem übernommen („${treffer[0]}“)`,
  };
}

export function leseBemerkung(zelle: string, anschaffung: GelesenesDatum | null, hersteller: string | null, meldungen: Meldungen): GeleseneBemerkung {
  const bemerkung = einzeilig(zelle);
  if (!bemerkung) return { status: 'im_bestand', garantie: null, notiz: null };
  return {
    status: leseStatus(bemerkung, meldungen),
    garantie: leseGarantie(bemerkung, anschaffung, hersteller, meldungen),
    notiz: `Bemerkung Altsystem: ${bemerkung}`,
  };
}
