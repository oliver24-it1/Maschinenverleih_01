import { Component, input } from '@angular/core';
import { LucideHistory } from '@lucide/angular';

import { AuditEintrag } from '../../../core/api/api.typen';
import {
  AKTION_TEXT,
  aktuellerWert,
  geaenderteWerte,
  quellenText,
  tabellenText,
} from '../../audit-texte';
import { formatiereZeitpunkt } from '../../formatierung';

const MAX_FELDER_NEUANLAGE = 6;

@Component({
  selector: 'app-aenderungshistorie',
  imports: [LucideHistory],
  templateUrl: './aenderungshistorie.html',
})
export class Aenderungshistorie {
  readonly eintraege = input.required<readonly AuditEintrag[]>();

  protected readonly aktionText = AKTION_TEXT;
  protected readonly maxFelderNeuanlage = MAX_FELDER_NEUANLAGE;
  protected readonly tabellenText = tabellenText;
  protected readonly quellenText = quellenText;
  protected readonly formatiereZeitpunkt = formatiereZeitpunkt;
  protected readonly geaenderteWerte = geaenderteWerte;
  protected readonly aktuellerWert = aktuellerWert;
}
