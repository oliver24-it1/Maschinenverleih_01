import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { leseApiFehler } from '../../core/api/api-fehler';
import {
  ImportAnalyse,
  ImportArt,
  ImportTabelle,
  UebernahmeErgebnis,
} from '../../core/api/api.typen';
import { ImportApiService } from '../../core/api/import-api.service';
import {
  ExcelLeserService,
  GeoeffneteMappe,
  ImportFehler,
  schlageBlattVor,
} from './logik/excel-leser.service';
import {
  StatusFilter,
  filtereZeilen,
  statusOptionen,
  vorschauSpalten,
} from './logik/import-vorschau';

export type Phase =
  'bereit' | 'lesen' | 'pruefen' | 'vorschau' | 'uebernehmen' | 'fertig' | 'fehler';

const BESCHAEFTIGTE_PHASEN: readonly Phase[] = ['lesen', 'pruefen', 'uebernehmen'];
// Ohne Mindestdauer flackert die Ladeanzeige bei kleinen Dateien nur kurz auf.
const MIN_LADEZEIT_MS = 500;

function warteBisMindestdauer(startzeit: number): Promise<void> {
  const restzeit = MIN_LADEZEIT_MS - (performance.now() - startzeit);
  return new Promise((erledigt) => setTimeout(erledigt, Math.max(0, restzeit)));
}

@Injectable()
export class StammdatenImportStore {
  private readonly excelLeser = inject(ExcelLeserService);
  private readonly importApi = inject(ImportApiService);
  private mappe: GeoeffneteMappe | null = null;
  private tabelle: ImportTabelle | null = null;

  readonly art = signal<ImportArt>('kunden');
  readonly phase = signal<Phase>('bereit');
  readonly dateiname = signal('');
  readonly fortschritt = signal(0);
  readonly fehlermeldung = signal('');
  readonly blaetter = signal<string[]>([]);
  readonly blatt = signal('');
  readonly analyse = signal<ImportAnalyse | null>(null);
  readonly ergebnis = signal<UebernahmeErgebnis | null>(null);
  readonly einbezogeneDubletten = signal<ReadonlySet<number>>(new Set());
  readonly suchbegriff = signal('');
  readonly statusFilter = signal<StatusFilter>('alle');
  readonly isBestaetigungOffen = signal(false);

  readonly isBeschaeftigt = computed(() => BESCHAEFTIGTE_PHASEN.includes(this.phase()));
  readonly spalten = computed(() => vorschauSpalten(this.art()));
  readonly statusOptionen = computed(() => statusOptionen(this.analyse()?.zusammenfassung));
  readonly gefilterteZeilen = computed(() =>
    filtereZeilen(this.analyse()?.zeilen ?? [], this.statusFilter(), this.suchbegriff()),
  );
  readonly anzahlUebernahme = computed(
    () => (this.analyse()?.zusammenfassung.neu ?? 0) + this.einbezogeneDubletten().size,
  );

  async setzeArt(art: ImportArt): Promise<void> {
    if (this.isBeschaeftigt() || art === this.art()) return;
    this.art.set(art);
    if (!this.mappe) return;
    this.blatt.set(schlageBlattVor(this.blaetter(), art));
    await this.pruefeBlatt();
  }

  async verarbeiteDatei(datei: File): Promise<void> {
    if (this.isBeschaeftigt()) return;
    this.setzeZurueck();
    this.dateiname.set(datei.name);
    const problem = this.excelLeser.pruefeDatei(datei);
    if (problem) return this.zeigeFehler(problem);
    try {
      await this.oeffneMappe(datei);
    } catch (fehler) {
      return this.zeigeFehler(
        fehler instanceof ImportFehler
          ? fehler.message
          : 'Unerwarteter Fehler beim Einlesen der Datei.',
      );
    }
    await this.pruefeBlatt();
  }

  async waehleBlatt(blatt: string): Promise<void> {
    this.blatt.set(blatt);
    await this.pruefeBlatt();
  }

  schalteDubletteUm(zeilennummer: number, isEinbezogen: boolean): void {
    const dubletten = new Set(this.einbezogeneDubletten());
    if (isEinbezogen) dubletten.add(zeilennummer);
    else dubletten.delete(zeilennummer);
    this.einbezogeneDubletten.set(dubletten);
  }

  async uebernimm(): Promise<void> {
    if (!this.tabelle || this.isBeschaeftigt()) return;
    this.phase.set('uebernehmen');
    try {
      const dubletten = [...this.einbezogeneDubletten()];
      const ergebnis = this.importApi.uebernimm(this.art(), this.tabelle, dubletten);
      this.ergebnis.set(await firstValueFrom(ergebnis));
      this.phase.set('fertig');
    } catch (fehler) {
      this.zeigeFehler(leseApiFehler(fehler).meldung);
    }
  }

  setzeZurueck(): void {
    this.phase.set('bereit');
    this.dateiname.set('');
    this.fehlermeldung.set('');
    this.blaetter.set([]);
    this.ergebnis.set(null);
    this.suchbegriff.set('');
    this.mappe = null;
    this.tabelle = null;
    this.leereVorschau();
  }

  private async oeffneMappe(datei: File): Promise<void> {
    this.phase.set('lesen');
    const bytes = await this.excelLeser.leseBytes(datei, (anteil) => this.fortschritt.set(anteil));
    this.mappe = await this.excelLeser.oeffne(datei.name, bytes);
    this.blaetter.set(this.mappe.blaetter);
    this.blatt.set(schlageBlattVor(this.mappe.blaetter, this.art()));
  }

  // Probelauf: Der Server prüft das Blatt vollständig, gespeichert wird dabei nichts.
  private async pruefeBlatt(): Promise<void> {
    if (!this.mappe) return;
    const startzeit = performance.now();
    this.phase.set('pruefen');
    this.leereVorschau();
    try {
      this.tabelle = this.mappe.lies(this.blatt());
      const analyse = await firstValueFrom(this.importApi.pruefe(this.art(), this.tabelle));
      await warteBisMindestdauer(startzeit);
      this.analyse.set(analyse);
      this.phase.set('vorschau');
    } catch (fehler) {
      this.zeigeFehler(
        fehler instanceof ImportFehler ? fehler.message : leseApiFehler(fehler).meldung,
      );
    }
  }

  private leereVorschau(): void {
    this.analyse.set(null);
    this.einbezogeneDubletten.set(new Set());
    this.statusFilter.set('alle');
    this.isBestaetigungOffen.set(false);
  }

  private zeigeFehler(meldung: string): void {
    this.fehlermeldung.set(meldung);
    this.phase.set('fehler');
  }
}
