import { NavigationExtras } from '@angular/router';

// Erfolgsmeldung über die Navigation hinweg, z. B. „Kunde K-0001 angelegt.“ nach dem Wechsel auf /kunden/:id
export function mitMeldung(meldung: string): NavigationExtras {
  return { state: { meldung } };
}

export function leseNavigationsmeldung(): string {
  const zustand: unknown = window.history.state;
  if (typeof zustand !== 'object' || zustand === null || !('meldung' in zustand)) return '';
  return typeof zustand.meldung === 'string' ? zustand.meldung : '';
}
