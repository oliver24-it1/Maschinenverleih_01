import {
  Component,
  ElementRef,
  Injector,
  OnInit,
  computed,
  inject,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  LucideArrowLeft,
  LucideCircleAlert,
  LucideCircleCheck,
  LucideSave,
  LucideWrench,
} from '@lucide/angular';
import { map } from 'rxjs';

import { Maschine } from '../../core/api/api.typen';
import {
  formatiereDatum,
  formatiereEuro,
  formatiereZahl,
  isVergangen,
} from '../../shared/formatierung';
import { feldId } from '../../shared/formular-fehler';
import { leseNavigationsmeldung, mitMeldung } from '../../shared/navigations-meldung';
import { Aenderungshistorie } from '../../shared/ui/aenderungshistorie/aenderungshistorie';
import {
  alsMaschineEingabe,
  alsModellEingabe,
  erstelleMaschinenFormular,
  erstelleModellFormular,
  leseZahl,
  NEUES_MODELL_AUSWAHL,
  uebertrageMaschineInFormular,
  uebertrageModellInFormular,
} from './maschine-formular';
import { MaschineFormularStore } from './maschine-formular.store';
import {
  MASCHINE_GRENZEN,
  MASCHINENSTATUS_TEXT,
  NEUES_MODELL_FELDER,
  intervallText,
  wartungsartText,
} from './maschinen-texte';

const NEU_PARAMETER = 'neu';

@Component({
  selector: 'app-maschine-formular-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    Aenderungshistorie,
    LucideArrowLeft,
    LucideSave,
    LucideCircleAlert,
    LucideCircleCheck,
    LucideWrench,
  ],
  providers: [MaschineFormularStore],
  templateUrl: './maschine-formular.page.html',
})
export class MaschineFormularPage implements OnInit {
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly fehlerBox = viewChild<ElementRef<HTMLElement>>('fehlerBox');

  protected readonly store = inject(MaschineFormularStore);
  protected readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? NEU_PARAMETER;
  protected readonly isNeu = this.id === NEU_PARAMETER;
  protected readonly formular = erstelleMaschinenFormular();
  protected readonly modellFormular = erstelleModellFormular();

  protected readonly neuesModellAuswahl = NEUES_MODELL_AUSWAHL;
  protected readonly neuesModellFelder = NEUES_MODELL_FELDER;
  protected readonly grenzen = MASCHINE_GRENZEN;
  protected readonly maschinenstatus = Object.entries(MASCHINENSTATUS_TEXT);
  protected readonly feldId = feldId;
  protected readonly formatiereDatum = formatiereDatum;
  protected readonly formatiereZahl = formatiereZahl;
  protected readonly formatiereEuro = formatiereEuro;
  protected readonly isUeberfaellig = isVergangen;
  protected readonly intervallText = intervallText;
  protected readonly wartungsartText = wartungsartText;

  protected readonly steuerelemente = this.formular.controls;
  protected readonly isNeuesModellGewaehlt = toSignal(
    this.steuerelemente.modellAuswahl.valueChanges.pipe(
      map((auswahl) => auswahl === NEUES_MODELL_AUSWAHL),
    ),
    { initialValue: false },
  );
  protected readonly isAusgemustert = toSignal(
    this.steuerelemente.status.valueChanges.pipe(map((status) => status === 'ausgemustert')),
    { initialValue: false },
  );
  private readonly betriebsstunden = toSignal(
    this.steuerelemente.betriebsstunden.valueChanges.pipe(map(leseZahl)),
    { initialValue: null },
  );
  protected readonly isBetriebsstundenGesunken = computed(() => {
    const bisherigeStunden = this.store.maschine()?.betriebsstunden;
    const neueStunden = this.betriebsstunden();
    return bisherigeStunden !== undefined && neueStunden !== null && neueStunden < bisherigeStunden;
  });

  async ngOnInit(): Promise<void> {
    const maschine = await this.store.lade(this.isNeu ? null : this.id);
    if (maschine) this.uebertrage(maschine);
    if (this.isNeu && this.store.modelle().length === 0) {
      this.steuerelemente.modellAuswahl.setValue(NEUES_MODELL_AUSWAHL);
    }
    if (!this.isNeu) this.store.erfolgsmeldung.set(leseNavigationsmeldung());
  }

  protected async speichern(): Promise<void> {
    if (this.store.isSpeichert()) return;
    const eingabe = alsMaschineEingabe(this.formular.getRawValue());
    if (this.isNeu) {
      const maschine = await this.store.legeAn(eingabe);
      return maschine ? this.zeigeAngelegteMaschine(maschine) : this.fokussiereFehler();
    }
    const isKorrektur = this.steuerelemente.betriebsstundenKorrektur.value;
    const maschine = await this.store.aktualisiere(this.id, eingabe, isKorrektur);
    if (maschine) this.uebertrage(maschine);
    else this.fokussiereFehler();
  }

  protected async modellSpeichern(maschine: Maschine): Promise<void> {
    const eingabe = alsModellEingabe(this.modellFormular.getRawValue(), maschine.modell.version);
    const aktualisierteMaschine = await this.store.speichereModell(eingabe);
    if (aktualisierteMaschine)
      uebertrageModellInFormular(this.modellFormular, aktualisierteMaschine);
  }

  private uebertrage(maschine: Maschine): void {
    uebertrageMaschineInFormular(this.formular, maschine);
    uebertrageModellInFormular(this.modellFormular, maschine);
  }

  private async zeigeAngelegteMaschine(maschine: Maschine): Promise<void> {
    const meldung = mitMeldung(`Maschine ${maschine.inventarnummer} angelegt.`);
    await this.router.navigate(['/maschinen', maschine.id], meldung);
  }

  private fokussiereFehler(): void {
    this.store.fehler.fokussiere(this.fehlerBox, this.injector);
  }
}
