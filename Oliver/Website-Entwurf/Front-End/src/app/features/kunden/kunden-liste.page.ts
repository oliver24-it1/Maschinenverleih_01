import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideChevronLeft, LucideChevronRight, LucidePlus, LucideSearch } from '@lucide/angular';

import { LEERER_WERT } from '../../shared/formatierung';
import { KUNDE_MAX_LAENGE, KUNDENSTATUS_TEXT, KUNDENTYP_TEXT } from './kunden-texte';
import { KundenListeStore } from './kunden-liste.store';

@Component({
  selector: 'app-kunden-liste-page',
  imports: [RouterLink, LucideSearch, LucidePlus, LucideChevronLeft, LucideChevronRight],
  providers: [KundenListeStore],
  templateUrl: './kunden-liste.page.html',
})
export class KundenListePage {
  protected readonly liste = inject(KundenListeStore);
  protected readonly kundentypText = KUNDENTYP_TEXT;
  protected readonly kundenstatusText = KUNDENSTATUS_TEXT;
  protected readonly kundentypen = Object.entries(KUNDENTYP_TEXT);
  protected readonly kundenstatus = Object.entries(KUNDENSTATUS_TEXT);
  protected readonly sucheMaxLaenge = KUNDE_MAX_LAENGE.suche;
  protected readonly leererWert = LEERER_WERT;
}
