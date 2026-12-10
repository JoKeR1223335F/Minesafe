import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { MineStore } from '../../core/mine-store';
import { MlService } from '../../core/ml.service';
import { GasKey, MineConfig } from '../../core/models';
import { formatDate, formatTime } from '../../core/format';
import { Icon } from '../../shared/icon';
import { AccessPanel } from './access-panel';
import { backendDefaults } from '../../core/seed';

const GAS_ORDER: GasKey[] = ['o2', 'co', 'h2s', 'lel', 'co2', 'no2'];

@Component({
  selector: 'app-config-page',
  imports: [Icon, AccessPanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head">
      <div class="page-head-main">
        <h1>Configuración</h1>
        <div class="page-desc">
          Conexión al backend Python, reglas de gases y preferencias del tablero.
        </div>
      </div>
      <div class="page-actions">
        <button class="btn btn-secondary" type="button" (click)="exportJson()">
          <app-icon name="download" [size]="15" /> Exportar estado
        </button>
        <button class="btn btn-secondary" type="button" (click)="discard()" [disabled]="!dirty()">Descartar</button>
        <button class="btn btn-primary" type="button" (click)="save()" [disabled]="!dirty()">
          <app-icon name="check" [size]="15" /> Guardar cambios
        </button>
      </div>
    </div>

    @if (saveMessage(); as message) {
      <div class="notice mb-4" [class.notice-danger]="saveError()" [class.notice-info]="!saveError()">{{ message }}</div>
    }

    @if (store.external() && store.backend.session().user?.role === 'Administrador') {
      <div class="mb-4"><app-access-panel [manage]="true" /></div>
    }
    <div class="grid grid-2 mb-4">
      <section class="card">
        <div class="card-head">
          <div>
            <h3>Perfil y rol</h3>
            <div class="card-sub">Identidad usada en la bitácora de acciones</div>
          </div>
          <span class="badge badge-outline">{{ draft().role }}</span>
        </div>
        @if (store.external() && store.backend.session().user; as account) {
          <div class="notice">{{ account.username }} · {{ account.role }}. La bitácora usa esta cuenta del servidor.</div>
        } @else {
        <div class="field-row">
          <div class="field">
            <label for="cfg-user">Nombre del operador</label>
            <input id="cfg-user" class="input" [value]="draft().user" (input)="setText('user', $event)" [disabled]="!store.canWrite()" />
          </div>
          <div class="field">
            <label for="cfg-role">Rol</label>
            <select id="cfg-role" class="input" [value]="draft().role" (change)="setRole($event)">
              <option value="Administrador" [selected]="draft().role === 'Administrador'">Administrador</option>
              <option value="Supervisor" [selected]="draft().role === 'Supervisor'">Supervisor</option>
              <option value="Observador" [selected]="draft().role === 'Observador'">Observador (solo lectura)</option>
            </select>
          </div>
        </div>
        <div class="notice mt-3">
          En demostración esta identidad es una preferencia de la interfaz.
        </div>
        }
        <label class="check mt-3">
          <input type="checkbox" [checked]="draft().sound" (change)="setChecked('sound', $event)" [disabled]="!store.canWrite()" />
          Señal sonora para alertas críticas
        </label>
      </section>

      <section class="card">
        <div class="card-head">
          <div>
            <h3>Reglas locales</h3>
            <div class="card-sub">Umbrales operativos del motor de reglas</div>
          </div>
          <span class="badge badge-info">Sin certificar</span>
        </div>
        <div class="grid grid-3">
          <div class="field">
            <label for="cfg-battery">Batería baja (%)</label>
            <input id="cfg-battery" class="input" type="number" min="5" max="50" [value]="draft().batteryWarning" (input)="setNumber('batteryWarning', $event)" [disabled]="!store.canWrite()" />
            <span class="help">Valor actual {{ store.config().batteryWarning }} %</span>
          </div>
          <div class="field">
            <label for="cfg-stale">Datos obsoletos (ciclos)</label>
            <input id="cfg-stale" class="input" type="number" min="1" max="20" [value]="draft().staleTicks" (input)="setNumber('staleTicks', $event)" [disabled]="!store.canWrite()" />
            <span class="help">Equivale a {{ (draft().staleTicks * store.sim().interval / 1000).toFixed(0) }} s</span>
          </div>
          <div class="field">
            <label for="cfg-immobile">Inmovilidad (ciclos)</label>
            <input id="cfg-immobile" class="input" type="number" min="3" max="120" [value]="draft().immobileTicks" (input)="setNumber('immobileTicks', $event)" [disabled]="!store.canWrite()" />
            <span class="help">Valor actual {{ store.config().immobileTicks }}</span>
          </div>
        </div>
        <div class="notice notice-warn mt-3">
          Los valores de fábrica son de demostración. Los límites de exposición y las reglas de evacuación deben
          validarse con higiene ocupacional, normativa aplicable y el procedimiento de la unidad minera.
        </div>
      </section>
    </div>

    <section class="card mb-4">
      <div class="card-head">
        <div>
          <h3>Umbrales de gases</h3>
          <div class="card-sub">Advertencia y crítico aplicados por el simulador y las reglas</div>
        </div>
        <button class="btn btn-secondary btn-sm" type="button" (click)="goGases()">
          Editar umbrales <app-icon name="arrow" [size]="13" />
        </button>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Gas</th><th>Unidad</th><th>Advertencia</th><th>Crítico</th><th>Dirección</th><th>Origen</th></tr></thead>
          <tbody>
            @for (gas of gasRows(); track gas.key) {
              <tr>
                <td><b>{{ gas.name }}</b> <span class="tiny muted" style="margin-left: 5px">{{ gas.formula }}</span></td>
                <td>{{ gas.unit }}</td>
                <td>{{ gas.warning }}</td>
                <td>{{ gas.critical }}</td>
                <td>{{ gas.direction === 'min' ? 'Mínimo' : 'Máximo' }}</td>
                <td>{{ gas.fixedOnly ? 'Sensor fijo' : 'Monitor personal' }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </section>

    <div class="grid grid-2 mb-4">
      <section class="card">
        <div class="card-head">
          <div>
            <h3>Inteligencia artificial</h3>
            <div class="card-sub">Pronóstico CO, H₂S y O₂ a 15 minutos</div>
          </div>
          <span class="badge" [class.badge-ok]="ml.backendStatus() === 'online'" [class.badge-warn]="ml.backendStatus() !== 'online'">
            {{ ml.backendStatus() === 'online' ? 'API conectada' : 'Sin conexión' }}
          </span>
        </div>
        <label class="check mb-3">
          <input type="checkbox" [checked]="draft().mlEnabled" (change)="setChecked('mlEnabled', $event)" [disabled]="!store.canWrite()" />
          Mostrar predicciones y avisos de la IA en el tablero
        </label>
        <div class="field">
          <label for="cfg-ml-endpoint">Endpoint del servicio de IA</label>
          <input id="cfg-ml-endpoint" class="input mono" [value]="draft().mlEndpoint" (input)="setText('mlEndpoint', $event)" placeholder="/api/ai" [disabled]="!store.canWrite()" />
          <span class="help">El cliente espera <span class="mono">GET /health</span> y <span class="mono">POST /predict</span>.</span>
        </div>
        <div class="row wrap gap-2 mt-3">
          <button class="btn btn-secondary btn-sm" type="button" (click)="testMl()" [disabled]="testing()">
            {{ testing() ? 'Comprobando…' : 'Probar conexión' }}
          </button>
          <span class="tiny muted">{{ ml.backendMessage() }}</span>
        </div>
        <div class="notice notice-info mt-3">
          <b>Modelos Python.</b> Boosting para probabilidad y pronóstico, GPR con intervalos,
          K-means para perfiles e Isolation Forest para anomalías. La inferencia requiere un
          sensor fijo con 31 minutos continuos; los detectores portátiles mantienen las reglas inmediatas.
        </div>
        <div class="mini-table mt-3">
          @for (model of ml.modelSummary(); track model.gas) {
            <div class="row between small">
              <span>{{ model.label }}</span>
              <span class="mono">MAE {{ model.mae.toFixed(2) }} {{ model.unit }} · cob. {{ (model.coverage * 100).toFixed(1) }} %</span>
            </div>
          }
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <div>
            <h3>Telemetría</h3>
            <div class="card-sub">Origen de los datos mostrados</div>
          </div>
          @if (draft().telemetryMode === 'simulador') {
            <span class="badge badge-warn">Simulador</span>
          } @else {
            <span class="badge badge-info">{{ store.backend.message() }}</span>
          }
        </div>
        <div class="field-row">
          <div class="field">
            <label for="cfg-telemetry-mode">Modo</label>
            <select id="cfg-telemetry-mode" class="input" [value]="draft().telemetryMode" (change)="setTelemetryMode($event)" [disabled]="!store.canWrite()">
              <option value="simulador" [selected]="draft().telemetryMode === 'simulador'">Simulador local</option>
              <option value="sse" [selected]="draft().telemetryMode === 'sse'">SSE (Server-Sent Events)</option>
              <option value="websocket" [selected]="draft().telemetryMode === 'websocket'">WebSocket</option>
            </select>
          </div>
          <div class="field">
            <label for="cfg-telemetry-endpoint">Endpoint de telemetría</label>
            <input id="cfg-telemetry-endpoint" class="input mono" [value]="draft().telemetryEndpoint" (input)="setText('telemetryEndpoint', $event)" placeholder="/api/telemetry/stream" [disabled]="!store.canWrite()" />
          </div>
        </div>
        <div class="notice notice-info mt-3">
          <b>Proteus → MQTT → Python → tablero.</b>
          {{ store.backend.snapshot()?.stats?.messages ?? 0 }} mensajes almacenados ·
          {{ store.backend.snapshot()?.stats?.rejected ?? 0 }} rechazados.
          El modo externo muestra el estado persistido del servidor. SSE y WebSocket reconectan automáticamente.
        </div>
        <div class="mt-3">
          <b class="small">Formas de mensaje previstas</b>
          <div class="help mt-1">
            Adaptadores Proteus, legacy y v1. Cada lectura conserva origen, unidades,
            calidad, hora de adquisición y recepción. Los campos ausentes se muestran como —.
          </div>
        </div>
        <div class="row gap-2 mt-3">
          <button class="btn btn-primary btn-sm" type="button" (click)="connectBackend()">Conectar backend local</button>
          <button class="btn btn-secondary btn-sm" type="button" (click)="simulateNow()">Volver al simulador</button>
          <button class="btn btn-ghost btn-sm" type="button" (click)="goDevices()">Ver dispositivos</button>
        </div>
      </section>
    </div>

    <div class="grid grid-2 mb-4">
      <section class="card">
        <div class="card-head">
          <div>
            <h3>Supuestos y limitaciones</h3>
            <div class="card-sub">Lo que este prototipo no acredita</div>
          </div>
          <span class="badge badge-warn">Académico</span>
        </div>
        <div class="stack gap-2 small">
          <div class="metric-tile">
            <b>Infraestructura de comunicaciones</b>
            <div class="help mt-1">La red leaky feeder del piloto es una propuesta de presupuesto. No está desplegada
            ni se ha verificado cobertura, interferencia o capacidad en la mina.</div>
          </div>
          <div class="metric-tile">
            <b>Instrumentación</b>
            <div class="help mt-1">Los monitores del prototipo son simulados. No son instrumentos certificados ni
            reproducen el comportamiento de un Dräger, Honeywell u otro equipo real.</div>
          </div>
          <div class="metric-tile">
            <b>Plano y operación</b>
            <div class="help mt-1">Los niveles, zonas, trabajadores, turnos y lecturas son ficticios. No representan
            la operación de Shougang Hierro Perú ni de otra mina.</div>
          </div>
          <div class="metric-tile">
            <b>Modelo de IA</b>
            <div class="help mt-1">El experimento GPR/K-means usó datos sintéticos. La ampliación con históricos,
            ubicación y mineralogía es una propuesta no entrenada ni validada.</div>
          </div>
          <div class="metric-tile">
            <b>Capacidad reutilizable</b>
            <div class="help mt-1">El inventario SHP (hosts, NAS, red) no se ha auditado como capacidad libre. El
            presupuesto usa rangos y contingencias, no una cotización.</div>
          </div>
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <div>
            <h3>Datos y mantenimiento</h3>
            <div class="card-sub">Persistencia del servidor y del simulador local</div>
          </div>
        </div>
        <div class="info-list">
          <div class="info-row"><span class="k">Almacenamiento</span><span class="v">
            @if (store.external()) {
              {{ store.backend.snapshot()?.storage === 'timescaledb' ? 'Servidor · TimescaleDB' :
                store.backend.snapshot()?.storage === 'sqlite' ? 'Servidor de pruebas · SQLite' : 'Servidor' }}
            } @else { localStorage · minesafe.cloud.v3 }
          </span></div>
          <div class="info-row"><span class="k">Lecturas guardadas</span><span class="v">{{ store.readings().length }} / 6000</span></div>
          <div class="info-row"><span class="k">Eventos</span><span class="v">{{ store.events().length }} / 2500</span></div>
          <div class="info-row"><span class="k">Alertas</span><span class="v">{{ store.alerts().length }}</span></div>
          <div class="info-row"><span class="k">Ciclos desde el inicio</span><span class="v">{{ store.sim().tick }}</span></div>
        </div>
        <div class="notice notice-warn mt-3">
          En modo externo, lecturas, alertas, trabajadores, dispositivos y plano se guardan en el servidor.
          Las preferencias de conexión y la demostración local se conservan en este navegador.
        </div>
        <div class="row wrap gap-2 mt-3">
          <button class="btn btn-secondary btn-sm" type="button" (click)="exportJson()">Descargar respaldo JSON</button>
          <button class="btn btn-danger btn-sm" type="button" (click)="askReset()" [disabled]="!store.canWrite()">Restablecer demostración</button>
        </div>
      </section>
    </div>

    <section class="card">
      <div class="card-head">
        <div>
          <h3>Bitácora de auditoría</h3>
            <div class="card-sub">{{ store.external() ? 'Acciones persistidas en el servidor' : 'Acciones locales del navegador' }}</div>
        </div>
        <span class="badge badge-outline">{{ audit().length }} entradas</span>
      </div>
      <div class="table-wrap scroll-area">
        <table class="table">
          <thead><tr><th>Fecha y hora</th><th>Usuario</th><th>Rol</th><th>Acción</th><th>Detalle</th></tr></thead>
          <tbody>
            @for (entry of audit(); track $index) {
              <tr>
                <td class="nowrap">{{ dateTime(entry.ts) }}</td>
                <td>{{ entry.user }}</td>
                <td>{{ entry.role }}</td>
                <td>{{ entry.action }}</td>
                <td class="mono">{{ entry.detail || '—' }}</td>
              </tr>
            } @empty {
              <tr><td colspan="5"><div class="empty">Sin acciones registradas todavía.</div></td></tr>
            }
          </tbody>
        </table>
      </div>
    </section>
  `,
  styles: [
    `
      .mini-table { border-top: 1px solid var(--color-divider); padding-top: 10px; display: flex; flex-direction: column; gap: 7px; }
    `,
  ],
})
export class ConfigPage {
  readonly store = inject(MineStore);
  readonly ml = inject(MlService);
  private readonly router = inject(Router);

  readonly draft = signal<MineConfig>(this.cloneConfig(this.store.config()));
  readonly testing = signal(false);
  readonly saveMessage = signal('');
  readonly saveError = signal(false);

  readonly dirty = computed(() => JSON.stringify(this.draft()) !== JSON.stringify(this.store.config()));

  readonly gasRows = computed(() => {
    const config = this.draft();
    return GAS_ORDER.map((key) => {
      const meta = this.store.gasMeta(key);
      return {
        ...meta,
        warning: config.thresholds[key].warning,
        critical: config.thresholds[key].critical,
      };
    });
  });

  readonly audit = computed(() => this.store.auditLog());

  private cloneConfig(config: MineConfig): MineConfig {
    return {
      ...config,
      thresholds: {
        o2: { ...config.thresholds.o2 },
        co: { ...config.thresholds.co },
        h2s: { ...config.thresholds.h2s },
        lel: { ...config.thresholds.lel },
        co2: { ...config.thresholds.co2 },
        no2: { ...config.thresholds.no2 },
      },
    };
  }

  setText(key: 'user' | 'mlEndpoint' | 'telemetryEndpoint', event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.draft.update((draft) => ({ ...draft, [key]: value }));
  }

  setRole(event: Event): void {
    const role = (event.target as HTMLSelectElement).value as MineConfig['role'];
    this.draft.update((draft) => ({ ...draft, role }));
  }

  setTelemetryMode(event: Event): void {
    const telemetryMode = (event.target as HTMLSelectElement).value as MineConfig['telemetryMode'];
    this.draft.update((draft) => ({ ...draft, telemetryMode }));
  }

  setChecked(key: 'sound' | 'mlEnabled', event: Event): void {
    const value = (event.target as HTMLInputElement).checked;
    this.draft.update((draft) => ({ ...draft, [key]: value }));
  }

  setNumber(key: 'batteryWarning' | 'staleTicks' | 'immobileTicks', event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    this.draft.update((draft) => ({ ...draft, [key]: value }));
  }

  discard(): void {
    this.draft.set(this.cloneConfig(this.store.config()));
    this.saveMessage.set('');
  }

  save(): void {
    const draft = this.draft();
    const roleChanged = draft.role !== this.store.config().role;
    if (!this.store.canWrite() && !roleChanged) {
      this.saveError.set(true);
      this.saveMessage.set('El rol Observador es de solo lectura. Cambie el rol local para editar la configuración.');
      return;
    }
    if (roleChanged) this.store.changeLocalRole(draft.role);
    if (!this.store.canWrite()) {
      this.draft.set(this.cloneConfig(this.store.config()));
      this.saveError.set(false);
      this.saveMessage.set('Rol actualizado a Observador. El resto de la configuración no se modificó.');
      return;
    }
    const error = this.validate(draft);
    if (error) {
      this.saveError.set(true);
      this.saveMessage.set(error);
      return;
    }
    if (draft.user.trim().length < 3) {
      this.saveError.set(true);
      this.saveMessage.set('El nombre del operador debe tener al menos 3 caracteres.');
      return;
    }
    this.store.updateConfig({ ...draft, user: draft.user.trim() });
    this.draft.set(this.cloneConfig(this.store.config()));
    this.saveError.set(false);
    this.saveMessage.set('Configuración guardada en este navegador.');
    this.store.toast('Configuración actualizada.', 0);
  }

  private validate(draft: MineConfig): string | null {
    if (!Number.isFinite(draft.batteryWarning) || draft.batteryWarning < 5 || draft.batteryWarning > 50) {
      return 'La batería baja debe estar entre 5 % y 50 %.';
    }
    if (!Number.isInteger(draft.staleTicks) || draft.staleTicks < 1 || draft.staleTicks > 20) {
      return 'Los datos obsoletos deben ser un entero entre 1 y 20 ciclos.';
    }
    if (!Number.isInteger(draft.immobileTicks) || draft.immobileTicks < 3 || draft.immobileTicks > 120) {
      return 'La inmovilidad debe ser un entero entre 3 y 120 ciclos.';
    }
    if (!draft.mlEndpoint.trim()) return 'Ingrese el endpoint del servicio de IA.';
    if (!draft.telemetryEndpoint.trim()) return 'Ingrese el endpoint de telemetría.';
    if (draft.telemetryMode !== 'simulador' && !draft.telemetryEndpoint.includes('/')) {
      return 'El endpoint de telemetría no parece válido.';
    }
    return null;
  }

  async testMl(): Promise<void> {
    this.testing.set(true);
    const ok = await this.ml.testConnection(this.draft().mlEndpoint);
    this.testing.set(false);
    this.store.toast(ok ? 'Servicio de IA disponible.' : 'No se pudo conectar con el servicio de IA.', ok ? 0 : 1);
  }

  simulateNow(): void {
    if (!this.store.canWrite()) {
      this.store.toast('El rol Observador es de solo lectura. El modo no se modificó.', 1);
      return;
    }
    this.draft.update((draft) => ({ ...draft, telemetryMode: 'simulador' }));
    this.store.updateConfig({ telemetryMode: 'simulador' });
    this.store.toast('Modo simulador local activo.', 0);
  }

  connectBackend(): void {
    this.store.updateConfig(backendDefaults());
    this.draft.set(this.cloneConfig(this.store.config()));
    void this.testMl();
  }

  goGases(): void {
    void this.router.navigate(['/gases']);
  }

  goDevices(): void {
    void this.router.navigate(['/dispositivos']);
  }

  askReset(): void {
    const confirmed = window.confirm(
      'Se borrarán las alertas, lecturas, eventos, notificaciones y la configuración guardada en este navegador. ¿Continuar?',
    );
    if (!confirmed) return;
    this.store.resetSimulation();
    this.draft.set(this.cloneConfig(this.store.config()));
    this.saveMessage.set('Demostración restablecida a los datos semilla.');
    this.saveError.set(false);
  }

  exportJson(): void {
    const payload = {
      exportedAt: new Date().toISOString(),
      notice:
        'Estado de demostración de MineSafe Cloud. Datos ficticios. No usar como registro operativo ni como evidencia de seguridad.',
      config: this.store.config(),
      sim: this.store.sim(),
      counts: {
        zones: this.store.zones().length,
        workers: this.store.workers().length,
        devices: this.store.devices().length,
        alerts: this.store.alerts().length,
        events: this.store.events().length,
        readings: this.store.readings().length,
      },
      state: this.store.state(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'minesafe-estado.json';
    anchor.click();
    URL.revokeObjectURL(url);
  }

  dateTime(ts: number): string {
    return `${formatDate(ts)} ${formatTime(ts)}`;
  }
}
