import { Component, ElementRef, Injector, afterNextRender, inject, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideCircleAlert,
  LucideCircleCheck,
  LucideDatabase,
  LucideDownload,
  LucideFileSpreadsheet,
  LucideInfo,
  LucideRotateCcw,
  LucideSearch,
} from '@lucide/angular';

import { ImportArt, ImportZeile } from '../../core/api/api.typen';
import { ladeHerunter } from '../../shared/csv';
import { heuteIso } from '../../shared/formatierung';
import { DataTable } from '../../shared/ui/data-table/data-table';
import { Dropzone } from '../../shared/ui/dropzone/dropzone';
import { MeldungenListe } from '../../shared/ui/import-anzeige/meldungen-liste';
import { ZeilenStatusAnzeige } from '../../shared/ui/import-anzeige/zeilen-status';
import { RevealDirective } from '../../shared/ui/reveal.directive';
import { ERLAUBTE_ENDUNGEN } from './logik/excel-leser.service';
import {
  IMPORTART_OPTIONEN,
  analyseDateiname,
  anzeigeWert,
  erzeugeAnalyseCsv,
} from './logik/import-vorschau';
import { Phase, StammdatenImportStore } from './stammdaten-import.store';

const AKZEPTIERTE_DATEITYPEN = [
  ...ERLAUBTE_ENDUNGEN,
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv',
].join(',');

const IMPORTART_ZIEL: Record<ImportArt, { route: string; text: string }> = {
  kunden: { route: '/kunden', text: 'Kunden' },
  maschinen: { route: '/maschinen', text: 'Maschinen' },
};

@Component({
  selector: 'app-stammdaten-import-page',
  imports: [
    Dropzone,
    DataTable,
    RevealDirective,
    RouterLink,
    ZeilenStatusAnzeige,
    MeldungenListe,
    LucideCircleAlert,
    LucideCircleCheck,
    LucideDatabase,
    LucideDownload,
    LucideFileSpreadsheet,
    LucideInfo,
    LucideRotateCcw,
    LucideSearch,
  ],
  providers: [StammdatenImportStore],
  templateUrl: './stammdaten-import.page.html',
})
export class StammdatenImportPage {
  private readonly injector = inject(Injector);
  private readonly ergebnisUeberschrift =
    viewChild<ElementRef<HTMLElement>>('ergebnisUeberschrift');
  private readonly fehlerBox = viewChild<ElementRef<HTMLElement>>('fehlerBox');
  private readonly abschlussBox = viewChild<ElementRef<HTMLElement>>('abschlussBox');
  private readonly fokusZiele: Partial<Record<Phase, () => ElementRef<HTMLElement> | undefined>> = {
    vorschau: this.ergebnisUeberschrift,
    fehler: this.fehlerBox,
    fertig: this.abschlussBox,
  };

  protected readonly store = inject(StammdatenImportStore);
  protected readonly akzeptierteDateitypen = AKZEPTIERTE_DATEITYPEN;
  protected readonly importartOptionen = IMPORTART_OPTIONEN;
  protected readonly importartZiel = IMPORTART_ZIEL;
  protected readonly anzeigeWert = anzeigeWert;
  protected readonly zeilenSchluessel = (zeile: ImportZeile) => zeile.zeilennummer;

  protected async setzeArt(art: ImportArt): Promise<void> {
    await this.store.setzeArt(art);
    this.fokussiereAktuellenSchritt();
  }

  protected async verarbeiteDatei(datei: File): Promise<void> {
    await this.store.verarbeiteDatei(datei);
    this.fokussiereAktuellenSchritt();
  }

  protected async waehleBlatt(blatt: string): Promise<void> {
    await this.store.waehleBlatt(blatt);
    this.fokussiereAktuellenSchritt();
  }

  protected async uebernehmen(): Promise<void> {
    await this.store.uebernimm();
    this.fokussiereAktuellenSchritt();
  }

  protected ladeProtokollHerunter(): void {
    const analyse = this.store.analyse();
    if (!analyse) return;
    const datei = erzeugeAnalyseCsv(analyse, this.store.einbezogeneDubletten());
    ladeHerunter(datei, analyseDateiname(analyse, heuteIso()));
  }

  private fokussiereAktuellenSchritt(): void {
    const ziel = this.fokusZiele[this.store.phase()];
    if (!ziel) return;
    afterNextRender(() => ziel()?.nativeElement.focus(), { injector: this.injector });
  }
}
