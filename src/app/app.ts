import { ChangeDetectionStrategy, Component, DOCUMENT, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { AppUpdate } from './core/app-update';
import { StudyStore } from './core/study.store';
import { SyncService } from './core/sync/sync.service';
import { applyTheme } from './core/theme';
import { Icon, IconName } from './shared/icon';
import { TabRail } from './layout/tab-rail';

const WIDE_PAGES = new Set(['/']);

const NAV:{ path: string; label: string; icon: IconName }[] = [
  { path: '/', label: 'Inicio', icon: 'home' },
  { path: '/modulos', label: 'Módulos', icon: 'binder' },
  { path: '/agenda', label: 'Agenda', icon: 'calendar' },
  { path: '/progreso', label: 'Progreso', icon: 'chart' },
  { path: '/ajustes', label: 'Ajustes', icon: 'gear' },
];

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, TabRail],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; min-height: 100dvh; }
    // La regla de pestañas va pegada al canto de la hoja, como en una carpeta de verdad.
    .frame {
      max-width: 780px; margin: 0 auto; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px;
      padding: var(--s4) 0 calc(var(--nav-h) + var(--s5) + env(safe-area-inset-bottom)) var(--s4);
      /* El giro 3D de la hoja al entrar dejaba en Chrome un ancho fantasma y la página se movía de lado (visto en iPad). */
      overflow-x: clip;
    }
    /* Sin regla de pestañas (todo menos Inicio): una sola columna con margen a ambos lados. */
    .frame.solo { grid-template-columns: minmax(0, 1fr); padding-right: var(--s4); }
    main { min-width: 0; }
    main.swap { animation: hinge-swap var(--hinge); transform-origin: left center; }
    .alert { margin: 0 0 var(--s4); padding: var(--s3) var(--s4); border-radius: var(--radius); background: var(--ko-wash); color: var(--ink); font-weight: 600; }
    app-tab-rail { position: sticky; top: 76px; align-self: start; margin-top: 60px; }
    nav {
      position: fixed; inset: auto 0 0 0; z-index: 3;
      display: grid; grid-template-columns: repeat(5, 1fr);
      height: calc(var(--nav-h) + env(safe-area-inset-bottom)); padding-bottom: env(safe-area-inset-bottom);
      background: #121418;
    }
    nav a {
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
      color: #9aa1ae; text-decoration: none; font-size: 12px; font-weight: 700; letter-spacing: 0.02em;
    }
    nav a.active { color: #fff; }
    /* En el móvil, durante una lección o un test no hay barra: más sitio y ningún toque sin querer que saque del examen. */
    @media (max-width: 899.98px) {
      nav.focus { display: none; }
      .frame.focus { padding-bottom: calc(var(--s5) + env(safe-area-inset-bottom)); }
    }
    nav a.active app-icon { color: var(--board); filter: brightness(1.35); }
    @media (min-width: 900px) {
      .frame { max-width: 1180px; padding: var(--s6) var(--s6) var(--s6) calc(96px + var(--s6)); }
      /* En test, lección y demás páginas de lectura la hoja mide 760 px y la regla sigue pegada a su canto. */
      .frame.narrow { max-width: calc(96px + 2 * var(--s6) + 760px); }
      .frame.solo { padding-right: var(--s6); }
      nav { inset: 0 auto 0 0; width: 96px; height: auto; grid-template-columns: 1fr; grid-auto-rows: 84px; align-content: start; padding-top: var(--s5); }
      app-tab-rail { top: var(--s6); }
    }
  `,
  template: `
    <div class="frame" [class.narrow]="narrow()" [class.solo]="narrow()" [class.focus]="focus()">
      <main [class.swap]="swap()" (animationend)="swap.set(false)">
        @if (store.progress.loadError(); as error) { <p class="alert" role="alert">{{ error }}</p> }
        <router-outlet />
      </main>
      @if (!narrow()) { <app-tab-rail /> }
    </div>
    <nav aria-label="Principal" [class.focus]="focus()">
      @for (item of nav; track item.path) {
        <a [routerLink]="item.path" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: item.path === '/' }"
           ariaCurrentWhenActive="page">
          <app-icon [name]="item.icon" />{{ item.label }}
        </a>
      }
    </nav>
  `,
})
export class App {
  protected readonly nav = NAV;
  protected readonly store = inject(StudyStore);
  /** La hoja bascula en sus anillas cuando cambia el separador. */
  protected readonly swap = signal(false);
  private lastBoard = this.store.board();
  private readonly doc = inject(DOCUMENT);
  private readonly url = toSignal(
    inject(Router).events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: '/' },
  );
  /** Solo Inicio usa la carpeta abierta y la regla de pestañas; el resto, una sola hoja (Fernando, 2026-11-23: las pestañas en todas partes cansaban la vista). */
  protected readonly narrow = computed(() => !WIDE_PAGES.has(this.url().split('?')[0]));
  protected readonly focus = computed(() => /^\/(quiz|leccion)\//.test(this.url()));

  constructor() {
    this.store.load();
    effect(() => {
      const board = this.store.board();
      if (board !== this.lastBoard) {
        this.lastBoard = board;
        this.swap.set(true);
      }
      this.doc.documentElement.dataset['board'] = board;
      this.doc.documentElement.style.setProperty('--board', `var(--mod-${board})`);
      const color = getComputedStyle(this.doc.documentElement).getPropertyValue(`--mod-${board}`).trim();
      this.doc.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
    });
    effect(() => applyTheme(this.doc, this.store.progress.progress().settings.theme));
    inject(SyncService).start();
    const update = inject(AppUpdate);
    update.start();
    effect(() => update.navigated(this.url()));
  }
}
