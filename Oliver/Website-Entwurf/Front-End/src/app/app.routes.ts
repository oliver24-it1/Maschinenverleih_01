import { Routes } from '@angular/router';

import { angemeldetGuard } from './core/auth/angemeldet.guard';

export const routes: Routes = [
  {
    path: '',
    title: 'Maschinenverleih an Rhein und Ruhr',
    loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage),
  },
  {
    path: 'anmelden',
    title: 'Anmelden',
    loadComponent: () => import('./features/anmelden/anmelden.page').then((m) => m.AnmeldenPage),
  },
  {
    path: '',
    canActivate: [angemeldetGuard],
    children: [
      {
        path: 'stammdaten',
        title: 'Stammdaten importieren',
        loadComponent: () =>
          import('./features/stammdaten-import/stammdaten-import.page').then(
            (m) => m.StammdatenImportPage,
          ),
      },
      {
        path: 'kunden',
        title: 'Kunden',
        loadComponent: () =>
          import('./features/kunden/kunden-liste.page').then((m) => m.KundenListePage),
      },
      {
        // Eigene Route, damit nach dem Anlegen (kunden/:id) die Seite neu aufgebaut wird
        path: 'kunden/neu',
        title: 'Kunde anlegen',
        loadComponent: () =>
          import('./features/kunden/kunde-formular.page').then((m) => m.KundeFormularPage),
      },
      {
        path: 'kunden/:id',
        title: 'Kunde bearbeiten',
        loadComponent: () =>
          import('./features/kunden/kunde-formular.page').then((m) => m.KundeFormularPage),
      },
      {
        path: 'maschinen',
        title: 'Maschinen',
        loadComponent: () =>
          import('./features/maschinen/maschinen-liste.page').then((m) => m.MaschinenListePage),
      },
      {
        path: 'maschinen/neu',
        title: 'Maschine anlegen',
        loadComponent: () =>
          import('./features/maschinen/maschine-formular.page').then((m) => m.MaschineFormularPage),
      },
      {
        path: 'maschinen/:id',
        title: 'Maschine bearbeiten',
        loadComponent: () =>
          import('./features/maschinen/maschine-formular.page').then((m) => m.MaschineFormularPage),
      },
      {
        path: 'protokoll',
        title: 'Protokoll',
        loadComponent: () =>
          import('./features/protokoll/protokoll.page').then((m) => m.ProtokollPage),
      },
    ],
  },
  {
    path: '**',
    title: 'Seite nicht gefunden',
    loadComponent: () =>
      import('./features/nicht-gefunden/nicht-gefunden.page').then((m) => m.NichtGefundenPage),
  },
];
