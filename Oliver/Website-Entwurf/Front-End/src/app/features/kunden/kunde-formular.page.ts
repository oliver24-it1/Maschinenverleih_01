import { Component, ElementRef, Injector, OnInit, inject, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  LucideArrowLeft,
  LucideCircleAlert,
  LucideCircleCheck,
  LucidePlus,
  LucideSave,
  LucideTrash2,
} from '@lucide/angular';
import { map } from 'rxjs';

import { Kunde } from '../../core/api/api.typen';
import { feldId } from '../../shared/formular-fehler';
import { leseNavigationsmeldung, mitMeldung } from '../../shared/navigations-meldung';
import { Aenderungshistorie } from '../../shared/ui/aenderungshistorie/aenderungshistorie';
import {
  alsKundeEingabe,
  erstelleEmailFeld,
  erstelleKundenFormular,
  erstelleTelefonGruppe,
  uebertrageKundeInFormular,
} from './kunde-formular';
import { KundeFormularStore } from './kunde-formular.store';
import {
  ANSCHRIFT_FELDER,
  KUNDE_MAX_LAENGE,
  KUNDENSTATUS_TEXT,
  MAX_KONTAKTE_JE_ART,
  TELEFONART_TEXT,
} from './kunden-texte';

const NEU_PARAMETER = 'neu';

@Component({
  selector: 'app-kunde-formular-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    Aenderungshistorie,
    LucideArrowLeft,
    LucideSave,
    LucidePlus,
    LucideTrash2,
    LucideCircleAlert,
    LucideCircleCheck,
  ],
  providers: [KundeFormularStore],
  templateUrl: './kunde-formular.page.html',
})
export class KundeFormularPage implements OnInit {
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly fehlerBox = viewChild<ElementRef<HTMLElement>>('fehlerBox');

  protected readonly store = inject(KundeFormularStore);
  protected readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? NEU_PARAMETER;
  protected readonly isNeu = this.id === NEU_PARAMETER;
  protected readonly formular = erstelleKundenFormular();
  protected readonly isUnternehmen = toSignal(
    this.formular.controls.kundentyp.valueChanges.pipe(map((typ) => typ === 'unternehmen')),
    { initialValue: true },
  );

  protected readonly feldId = feldId;
  protected readonly anschriftFelder = ANSCHRIFT_FELDER;
  protected readonly maxLaenge = KUNDE_MAX_LAENGE;
  protected readonly kundenstatus = Object.entries(KUNDENSTATUS_TEXT);
  protected readonly telefonarten = Object.entries(TELEFONART_TEXT);

  get emails() {
    return this.formular.controls.emails;
  }

  get telefone() {
    return this.formular.controls.telefone;
  }

  async ngOnInit(): Promise<void> {
    if (this.isNeu) return;
    await this.ladeKunde();
    this.store.erfolgsmeldung.set(leseNavigationsmeldung());
  }

  protected kundenname(kunde: Kunde): string {
    if (kunde.kundentyp === 'unternehmen') return kunde.firmenname ?? '';
    return [kunde.vorname, kunde.nachname].filter(Boolean).join(' ');
  }

  protected emailHinzufuegen(): void {
    if (this.emails.length < MAX_KONTAKTE_JE_ART) this.emails.push(erstelleEmailFeld());
  }

  protected telefonHinzufuegen(): void {
    if (this.telefone.length < MAX_KONTAKTE_JE_ART) this.telefone.push(erstelleTelefonGruppe());
  }

  protected async speichern(isDublettePruefungBestaetigt = false): Promise<void> {
    if (this.store.isSpeichert()) return;
    const eingabe = alsKundeEingabe(this.formular.getRawValue());
    if (this.isNeu) {
      const kunde = await this.store.legeAn(eingabe, isDublettePruefungBestaetigt);
      return kunde ? this.zeigeAngelegtenKunden(kunde) : this.fokussiereFehler();
    }
    const kunde = await this.store.aktualisiere(this.id, eingabe);
    if (kunde) uebertrageKundeInFormular(this.formular, kunde);
    else this.fokussiereFehler();
  }

  protected async ladeKunde(): Promise<void> {
    const kunde = await this.store.lade(this.id);
    if (kunde) uebertrageKundeInFormular(this.formular, kunde);
  }

  private async zeigeAngelegtenKunden(kunde: Kunde): Promise<void> {
    const meldung = mitMeldung(`Kunde ${kunde.kundennummer} angelegt.`);
    await this.router.navigate(['/kunden', kunde.id], meldung);
  }

  private fokussiereFehler(): void {
    this.store.fehler.fokussiere(this.fehlerBox, this.injector);
  }
}
