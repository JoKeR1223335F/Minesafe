import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  Injector,
  OnDestroy,
  computed,
  inject,
  signal,
  viewChild,
  afterNextRender,
} from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MineStore } from '../core/mine-store';
import { Icon } from '../shared/icon';
import { timeAgo } from '../core/format';
import { AccessPanel } from '../features/config/access-panel';

interface NavEntry {
  label: string;
  route: string;
  icon: string;
  badge?: 'alerts' | 'ml';
}

interface NavGroup {
  heading: string;
  items: NavEntry[];
}

const GROUPS: NavGroup[] = [
  {
    heading: 'Principal',
    items: [{ label: 'Inicio', route: '/inicio', icon: 'home' }],
  },
  {
    heading: 'Operación',
    items: [
      { label: 'Trabajadores', route: '/trabajadores', icon: 'workers' },
      { label: 'Control ambiental', route: '/ambiente', icon: 'wind' },
      { label: 'Alertas', route: '/alertas', icon: 'bell', badge: 'alerts' },
      { label: 'Dispositivos IoT', route: '/dispositivos', icon: 'devices' },
      { label: 'Registro de gases', route: '/gases', icon: 'gases' },
    ],
  },
  {
    heading: 'Análisis',
    items: [
      { label: 'Reportes de IA', route: '/reportes-ia', icon: 'stats', badge: 'ml' },
      { label: 'Historial', route: '/historial', icon: 'history' },
      { label: 'Estadísticas', route: '/estadisticas', icon: 'stats' },
      { label: 'Simulador', route: '/simulador', icon: 'sim' },
      { label: 'Configuración', route: '/configuracion', icon: 'settings' },
    ],
  },
];

const SCENARIO_NAMES = [
  '',
  'Operación normal',
  'Concentración peligrosa',
  'Emergencia SOS',
  'Pérdida de comunicación',
  'Batería baja',
  'Fallo de sensor',
  'Desplazamiento',
  'Sustancia desconocida',
];

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, AccessPanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="app-shell">
      <a class="skip-link" href="#main-content">Saltar al contenido</a>
      @if (navOpen()) {
        <div class="nav-backdrop" (click)="closeNavigation()" aria-hidden="true"></div>
      }
      <aside #navigation class="sidebar" id="main-navigation" [class.mobile-open]="navOpen()" [attr.role]="navOpen() ? 'dialog' : null"
        [attr.aria-modal]="navOpen() ? 'true' : null" aria-label="Navegación principal">
        <div class="brand">
          <div class="brand-row">
            <div class="brand-mark"></div>
            <div class="brand-name">MineSafe Cloud</div>
            <button class="icon-close mobile-nav-close" type="button" (click)="closeNavigation()" aria-label="Cerrar navegación">
              <app-icon name="x" [size]="18" />
            </button>
          </div>
          <div class="brand-sub">Centro de control minero</div>
        </div>
        <nav class="side-nav">
          @for (group of accessOnly() ? [] : groups; track group.heading) {
            <div class="nav-heading">{{ group.heading }}</div>
            @for (item of group.items; track item.route) {
              <a
                class="nav-item"
                [routerLink]="item.route"
                routerLinkActive="active"
                ariaCurrentWhenActive="page"
                [routerLinkActiveOptions]="{ exact: true }"
                [title]="item.label"
                (click)="bellOpen.set(false); closeNavigation(false)"
              >
                <app-icon [name]="item.icon" [size]="18" />
                <span class="nav-label">{{ item.label }}</span>
                @if (item.badge === 'alerts' && store.openAlerts().length) {
                  <span class="nav-badge">{{ store.openAlerts().length }}</span>
                }
                @if (item.badge === 'ml' && store.external() && store.backend.status() === 'online') {
                  @if (store.backend.snapshot()?.ml?.activeReportCount; as count) {
                    <span class="nav-badge" aria-label="Reportes de IA activos">{{ count }}</span>
                  }
                }
              </a>
            }
          }
        </nav>
        <div class="sidebar-foot">
          Prototipo académico · {{ !store.external() ? 'Simulador local.' :
            store.backend.snapshot()?.operational === false ? 'Telemetría sincronizada desde el Edge.' : 'Telemetría local por MQTT.' }}
        </div>
      </aside>

      <div class="app-main" [attr.inert]="navOpen() ? '' : null">
        <header class="topbar">
          <button #navToggle class="icon-btn mobile-nav-toggle" type="button" (click)="openNavigation()"
            aria-label="Abrir navegación" aria-controls="main-navigation" [attr.aria-expanded]="navOpen()">
            <app-icon name="menu" [size]="20" />
          </button>
          <span class="mode-pill" [class.live]="store.config().telemetryMode !== 'simulador'">
            {{ store.external() ? store.backend.message() : 'MODO SIMULACIÓN' }}
          </span>
          <span class="topbar-clock">{{ clock() }}</span>
          <div class="topbar-spacer"></div>
          @if (!store.external()) {
          <button class="pill-btn" type="button" (click)="store.toggleSimulation()" title="Pausar o reanudar la simulación">
            <span class="state-dot" [class]="simDotClass()"></span>
            {{ simLabel() }}
          </button>
          } @else {
            <span class="pill-btn">{{ store.backend.snapshot()?.stats?.messages ?? 0 }} lecturas guardadas</span>
          }
          <button class="icon-btn bell-btn" type="button" (click)="toggleBell()" title="Notificaciones"
            aria-label="Notificaciones" [attr.aria-expanded]="bellOpen()" aria-controls="notifications-panel">
            <app-icon name="bell" [size]="17" />
            @if (store.unreadNotifications()) {
              <span class="bell-count">{{ store.unreadNotifications() }}</span>
            }
          </button>
          <div class="row gap-2">
            <div class="avatar">{{ initials() }}</div>
            <div class="user-meta">
              <b>{{ sessionUser()?.username ?? store.config().user }}</b>
              <span>{{ sessionUser()?.role ?? store.config().role }}</span>
            </div>
            @if (sessionUser()) {
              <button class="btn btn-secondary btn-sm" type="button" (click)="logout()">Salir</button>
            }
          </div>

          @if (bellOpen()) {
            <div id="notifications-panel" class="notif-pop" role="region" aria-label="Notificaciones">
              <div class="notif-head">
                <span class="grow">Notificaciones</span>
                @if (store.unreadNotifications()) {
                  <button class="btn btn-ghost btn-sm" type="button" (click)="store.markNotificationsRead()">Marcar leídas</button>
                }
              </div>
              @for (notification of store.notifications().slice(0, 12); track notification.id) {
                <button class="notif-item" type="button" (click)="openNotification(notification.alertId)">
                  <span class="notif-dot" [class]="dotClass(notification.level)"></span>
                  <span class="grow">
                    <span class="notif-text">{{ notification.text }}</span>
                    <span class="notif-when">{{ ago(notification.ts) }} · {{ priorityLabel(notification.level) }}</span>
                  </span>
                </button>
              } @empty {
                <div class="empty">Sin notificaciones.</div>
              }
            </div>
          }
        </header>

        @if (banner(); as bannerText) {
          <div class="sim-banner">{{ bannerText }}</div>
        }

        <main #mainContent id="main-content" class="content-scroll" tabindex="-1">
          <div class="content">
            @if (accessOnly()) { <app-access-panel /> } @else { <router-outlet /> }
          </div>
        </main>
      </div>
    </div>

    <div class="toast-stack" aria-live="polite">
      @for (toast of store.toasts(); track toast.id) {
        <div class="toast" [class.t0]="toast.level === 0" [class.t1]="toast.level === 1" [class.t2]="toast.level === 2">
          <span class="grow">{{ toast.text }}</span>
          <button type="button" (click)="store.dismissToast(toast.id)" aria-label="Cerrar">×</button>
        </div>
      }
    </div>
  `,
})
export class Shell implements OnDestroy {
  readonly store = inject(MineStore);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly navigation = viewChild<ElementRef<HTMLElement>>('navigation');
  private readonly navToggle = viewChild<ElementRef<HTMLButtonElement>>('navToggle');
  private readonly mainContent = viewChild<ElementRef<HTMLElement>>('mainContent');

  readonly groups = GROUPS;
  readonly sessionUser = computed(() => this.store.external() ? this.store.backend.session().user : null);
  readonly accessOnly = computed(() => this.store.external() && this.store.backend.session().required &&
    (!this.sessionUser() || this.sessionUser()?.role === 'Trabajador'));
  readonly bellOpen = signal(false);
  readonly navOpen = signal(false);
  readonly clock = signal('');
  private timer: ReturnType<typeof setInterval> | null = null;

  logout(): void {
    void this.store.endSession().catch((error: Error) => this.store.toast(error.message));
  }

  private readonly evacuationEntries = computed(() =>
    Object.entries(this.store.sim().evacuation).map(([level, value]) => ({
      level: Number(level),
      zoneId: value.zoneId,
      depth: this.depthOf(Number(level)),
    })),
  );

  readonly initials = computed(() =>
    this.store
      .config()
      .user.split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join(''),
  );

  readonly simLabel = computed(() => {
    const state = this.store.sim().state;
    return state === 'running' ? 'Simulación activa' : state === 'paused' ? 'Simulación en pausa' : 'Simulación detenida';
  });

  readonly banner = computed(() => {
    const parts: string[] = [];
    const sim = this.store.sim();
    if (sim.scenario) {
      parts.push(`Escenario activo: ${SCENARIO_NAMES[sim.scenario] ?? 'personalizado'} · ${sim.scenarioZone ?? ''}`);
    }
    for (const entry of this.evacuationEntries()) {
      parts.push(`EVACUACIÓN EN CURSO · Nivel −${entry.depth} m · ${entry.zoneId}`);
    }
    return parts.join('  ·  ');
  });

  constructor() {
    this.router.events.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe((event) => {
      if (!(event instanceof NavigationEnd)) return;
      this.closeNavigation(false);
      this.bellOpen.set(false);
      afterNextRender(() => {
        const main = this.mainContent()?.nativeElement;
        if (main) main.scrollTop = 0;
      }, { injector: this.injector });
    });
    if (typeof window !== 'undefined') {
      const update = () => {
        this.clock.set(
          new Date().toLocaleString('es-PE', { dateStyle: 'medium', timeStyle: 'medium' }),
        );
      };
      update();
      this.timer = setInterval(update, 1000);
    }
  }

  openNavigation(): void {
    this.bellOpen.set(false);
    this.navOpen.set(true);
    afterNextRender(() => {
      if (this.navOpen()) this.navigation()?.nativeElement.querySelector<HTMLButtonElement>('.mobile-nav-close')?.focus();
    }, { injector: this.injector });
  }

  closeNavigation(restoreFocus = true): void {
    if (!this.navOpen()) return;
    this.navOpen.set(false);
    afterNextRender(() => {
      if (restoreFocus) this.navToggle()?.nativeElement.focus();
      else this.mainContent()?.nativeElement.focus({ preventScroll: true });
    }, { injector: this.injector });
  }

  @HostListener('window:resize')
  onResize(): void {
    if (window.innerWidth > 640) this.closeNavigation(false);
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.bellOpen.set(false);
      this.closeNavigation();
    }
    if (event.key !== 'Tab' || !this.navOpen()) return;
    const items = Array.from(this.navigation()?.nativeElement.querySelectorAll<HTMLElement>('a[href], button') ?? []);
    const first = items[0];
    const last = items.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  ngOnDestroy(): void {
    if (this.timer !== null) clearInterval(this.timer);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as Element | null;
    if (this.bellOpen() && !target?.closest('.notif-pop') && !target?.closest('.bell-btn')) {
      this.bellOpen.set(false);
    }
  }

  toggleBell(): void {
    this.bellOpen.update((open) => !open);
  }

  openNotification(alertId: string | null): void {
    this.bellOpen.set(false);
    this.store.markNotificationsRead();
    void this.router.navigate(['/alertas'], alertId ? { queryParams: { alert: alertId } } : {});
  }

  simDotClass(): string {
    const state = this.store.sim().state;
    return state === 'running' ? 'dot-ok' : state === 'paused' ? 'dot-warn' : 'dot-muted';
  }

  dotClass(level: number): string {
    return level === 2 ? 'dot-critical' : level === 1 ? 'dot-warn' : 'dot-primary';
  }

  priorityLabel(level: number): string {
    return ['Informativa', 'Advertencia', 'Crítica'][level] ?? 'Evento';
  }

  ago(ts: number): string {
    return timeAgo(ts);
  }

  depthOf(level: number): number {
    return level === 1 ? 350 : level === 2 ? 450 : 550;
  }
}
