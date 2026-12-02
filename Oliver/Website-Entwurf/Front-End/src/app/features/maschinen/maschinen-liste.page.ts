import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideChevronLeft,
  LucideChevronRight,
  LucidePlus,
  LucideSearch,
  LucideTriangleAlert,
} from '@lucide/angular';

import { formatiereDatum, formatiereZahl, isVergangen } from '../../shared/formatierung';
import { MaschinenListeStore } from './maschinen-liste.store';
import {
  MASCHINE_GRENZEN,
  MASCHINEN_TABELLENKOPF,
  MASCHINENSTATUS_TEXT,
  intervallText,
} from './maschinen-texte';

@Component({
  selector: 'app-maschinen-liste-page',
  imports: [
    RouterLink,
    LucideSearch,
    LucidePlus,
    LucideChevronLeft,
    LucideChevronRight,
    LucideTriangleAlert,
  ],
  providers: [MaschinenListeStore],
  templateUrl: './maschinen-liste.page.html',
})
export class MaschinenListePage {
  protected readonly liste = inject(MaschinenListeStore);
  protected readonly tabellenkopf = MASCHINEN_TABELLENKOPF;
  protected readonly statusText = MASCHINENSTATUS_TEXT;
  protected readonly maschinenstatus = Object.entries(MASCHINENSTATUS_TEXT);
  protected readonly sucheMaxLaenge = MASCHINE_GRENZEN.suchLaenge;
  protected readonly formatiereDatum = formatiereDatum;
  protected readonly formatiereZahl = formatiereZahl;
  protected readonly isUeberfaellig = isVergangen;
  protected readonly intervallText = intervallText;
}
