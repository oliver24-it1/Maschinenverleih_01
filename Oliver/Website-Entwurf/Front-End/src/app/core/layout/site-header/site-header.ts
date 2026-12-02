import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { LucideClock, LucideLogOut, LucideMenu, LucideUserRound, LucideX } from '@lucide/angular';
import { EMPTY, catchError, filter } from 'rxjs';

import { ANMELDE_ROUTE } from '../../auth/anmelde-ziel';
import { AuthService } from '../../auth/auth.service';
import { HAUPTNAVIGATION, SLOGAN } from '../../navigation';

@Component({
  selector: 'app-site-header',
  imports: [
    RouterLink,
    RouterLinkActive,
    LucideMenu,
    LucideX,
    LucideClock,
    LucideLogOut,
    LucideUserRound,
  ],
  templateUrl: './site-header.html',
  host: {
    class: 'sticky top-0 z-40 block',
    '(document:keydown.escape)': 'schliesseMenueMitFokus()',
  },
})
export class SiteHeader {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly navigation = HAUPTNAVIGATION;
  protected readonly slogan = SLOGAN;
  protected readonly menueOffen = signal(false);
  protected readonly profil = this.auth.profil;
  protected readonly anmeldeRoute = ANMELDE_ROUTE;

  private readonly menueKnopf = viewChild.required<ElementRef<HTMLButtonElement>>('menueKnopf');

  constructor() {
    inject(Router)
      .events.pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.menueOffen.set(false));
  }

  protected umschalten(): void {
    this.menueOffen.update((offen) => !offen);
  }

  protected abmelden(): void {
    this.auth
      .abmelden()
      .pipe(catchError(() => EMPTY))
      .subscribe({ complete: () => void this.router.navigate([ANMELDE_ROUTE]) });
  }

  protected schliesseMenueMitFokus(): void {
    if (!this.menueOffen()) return;
    this.menueOffen.set(false);
    this.menueKnopf().nativeElement.focus();
  }
}
