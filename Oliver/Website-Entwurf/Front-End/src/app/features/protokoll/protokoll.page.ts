import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideChevronLeft, LucideChevronRight, LucideDownload } from '@lucide/angular';

import { AuditEintrag, ImportArt, ImportLauf } from '../../core/api/api.typen';
import {
  AKTION_TEXT,
  QUELLE_TEXT,
  TABELLEN_TEXT,
  kurzfassung,
  quellenText,
  tabellenText,
} from '../../shared/audit-texte';
import { ladeHerunter } from '../../shared/csv';
import { formatiereZeitpunkt } from '../../shared/formatierung';
import { MeldungenListe } from '../../shared/ui/import-anzeige/meldungen-liste';
import {
  ZEILENSTATUS_TEXT,
  ZeilenStatusAnzeige,
} from '../../shared/ui/import-anzeige/zeilen-status';
import { AuditListeStore } from './audit-liste.store';
import { erzeugeImportlaufCsv, importlaufDateiname } from './importlauf-export';
import { ImportlaufStore, ZeilenFilter } from './importlauf.store';

type Ansicht = 'importe' | 'audit';

const LAUF_PARAMETER = 'lauf';
const IMPORTART_TEXT: Record<ImportArt, string> = { kunden: 'Kunden', maschinen: 'Maschinen' };
const ZEILENFILTER_OPTIONEN: readonly { wert: ZeilenFilter; text: string }[] = [
  { wert: 'fehler', text: ZEILENSTATUS_TEXT.fehler },
  { wert: 'dublette', text: ZEILENSTATUS_TEXT.dublette },
  { wert: 'neu', text: ZEILENSTATUS_TEXT.neu },
  { wert: 'vorhanden', text: ZEILENSTATUS_TEXT.vorhanden },
  { wert: 'alle', text: 'Alle' },
];
const AUDIT_TABELLENKOPF = ['Zeitpunkt', 'Person', 'Quelle', 'Tabelle', 'Aktion', 'Änderung'];

@Component({
  selector: 'app-protokoll-page',
  imports: [
    RouterLink,
    ZeilenStatusAnzeige,
    MeldungenListe,
    LucideDownload,
    LucideChevronLeft,
    LucideChevronRight,
  ],
  providers: [ImportlaufStore, AuditListeStore],
  templateUrl: './protokoll.page.html',
})
export class ProtokollPage implements OnInit {
  private readonly gewuenschteLaufId =
    inject(ActivatedRoute).snapshot.queryParamMap.get(LAUF_PARAMETER);

  protected readonly importlaeufe = inject(ImportlaufStore);
  protected readonly auditListe = inject(AuditListeStore);
  protected readonly ansicht = signal<Ansicht>('importe');

  protected readonly importartText = IMPORTART_TEXT;
  protected readonly zeilenfilterOptionen = ZEILENFILTER_OPTIONEN;
  protected readonly auditTabellenkopf = AUDIT_TABELLENKOPF;
  protected readonly auditTabellen = Object.keys(TABELLEN_TEXT);
  protected readonly aenderungsquellen = Object.entries(QUELLE_TEXT);
  protected readonly aktionText = AKTION_TEXT;
  protected readonly tabellenText = tabellenText;
  protected readonly kurzfassung = kurzfassung;
  protected readonly formatiereZeitpunkt = formatiereZeitpunkt;

  async ngOnInit(): Promise<void> {
    await this.importlaeufe.lade(this.gewuenschteLaufId);
  }

  protected auditQuelle(eintrag: AuditEintrag): string {
    const isImport = eintrag.quelle === 'import';
    return isImport ? `Import #${eintrag.importLaufId}` : quellenText(eintrag.quelle);
  }

  protected ladeLaufHerunter(lauf: ImportLauf): void {
    ladeHerunter(erzeugeImportlaufCsv(lauf), importlaufDateiname(lauf));
  }
}
