import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MineStore, NewWorkerInput } from '../../core/mine-store';
import { GasKey, RiskLevel, Worker } from '../../core/models';
import { formatDate, riskLabel, timeAgo } from '../../core/format';
import { Icon } from '../../shared/icon';
import { Drawer } from '../../shared/drawer';
import { Modal } from '../../shared/modal';

const CARGOS = [
  'Operador de perforación',
  'Técnico de ventilación',
  'Electricista',
  'Mecánico de mina',
  'Topógrafo',
  'Operador de scoop',
  'Prevencionista',
  'Supervisor de turno',
];

const CONTRATISTAS = [
  'Shougang Hierro Perú S.A.A. (propio)',
  'Contratista Minera Andina S.A.C. (ficticio)',
  'Servicios Geotécnicos del Sur S.A.C. (ficticio)',
  'Perforaciones Pacífico S.A.C. (ficticio)',
];

const BLOOD = ['O+', 'O−', 'A+', 'A−', 'B+', 'B−', 'AB+', 'AB−'];

@Component({
  selector: 'app-workers-page',
  imports: [Icon, Drawer, Modal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head">
      <div class="page-head-main">
        <h1>Trabajadores</h1>
        <div class="page-desc">
          Personal registrado, zona actual, dispositivo asignado y estado de seguridad. Los datos personales son ficticios.
        </div>
      </div>
      <div class="page-actions">
        <button class="btn btn-secondary" type="button" (click)="exportCsv()">
          <app-icon name="download" [size]="15" /> Exportar
        </button>
        <button class="btn btn-primary" type="button" (click)="openNewWorker()" [disabled]="!store.canWrite()">
          <app-icon name="plus" [size]="15" /> Nuevo trabajador
        </button>
      </div>
    </div>

    <div class="grid grid-4 mb-4">
      <div class="kpi">
        <div class="kpi-label">Registrados</div>
        <div class="kpi-value">{{ store.workers().length }}</div>
        <div class="kpi-sub">{{ store.workersOnSite().length }} en turno activo</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">En mina</div>
        <div class="kpi-value">{{ insideMine() }}</div>
        <div class="kpi-sub">personal con estado Activo</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Con dispositivo</div>
        <div class="kpi-value">{{ withDevice() }}</div>
        <div class="kpi-sub">de {{ store.workers().length }} trabajadores</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">En riesgo</div>
        <div class="kpi-value" [style.color]="atRisk() ? 'var(--color-accent)' : 'var(--color-ok)'">{{ atRisk() }}</div>
        <div class="kpi-sub">riesgo crítico o precaución</div>
      </div>
    </div>

    <section class="card">
      <div class="card-head">
        <h3>Directorio operativo</h3>
        <div class="row wrap gap-2">
          <div style="min-width: 210px">
            <input class="input" type="search" placeholder="Buscar por nombre, DNI o código…" [value]="search()" (input)="updateSearch($event)" />
          </div>
          <select class="input" style="width: auto" [value]="zoneFilter()" (change)="zoneFilter.set(value($event))">
            <option value="" [selected]="zoneFilter() === ''">Todas las zonas</option>
            @for (zone of store.zones(); track zone.id) {
              <option [value]="zone.id" [selected]="zoneFilter() === zone.id">{{ zone.id }} · {{ zone.name }}</option>
            }
          </select>
          <select class="input" style="width: auto" [value]="shiftFilter()" (change)="shiftFilter.set(value($event))">
            <option value="" [selected]="shiftFilter() === ''">Todos los turnos</option>
            <option value="Mañana" [selected]="shiftFilter() === 'Mañana'">Mañana</option>
            <option value="Tarde" [selected]="shiftFilter() === 'Tarde'">Tarde</option>
            <option value="Noche" [selected]="shiftFilter() === 'Noche'">Noche</option>
          </select>
          <select class="input" style="width: auto" [value]="statusFilter()" (change)="statusFilter.set(value($event))">
            <option value="" [selected]="statusFilter() === ''">Todos los estados</option>
            <option value="Activo" [selected]="statusFilter() === 'Activo'">Activo</option>
            <option value="Inactivo" [selected]="statusFilter() === 'Inactivo'">Inactivo</option>
            <option value="Vacaciones" [selected]="statusFilter() === 'Vacaciones'">Vacaciones</option>
            <option value="Suspendido" [selected]="statusFilter() === 'Suspendido'">Suspendido</option>
          </select>
        </div>
      </div>

      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Trabajador</th>
              <th>Cargo</th>
              <th>Zona / nivel</th>
              <th>Turno</th>
              <th>Estado</th>
              <th>Dispositivo</th>
              <th>Riesgo</th>
              <th class="text-right">Acciones</th>
            </tr>
          </thead>
          <tbody>
            @for (worker of filtered(); track worker.id) {
              <tr class="clickable" (click)="openWorker(worker)">
                <td>
                  <div class="row gap-2">
                    <span class="avatar-sm" [style.background]="hue(worker)">{{ initials(worker) }}</span>
                    <span>
                      <b>{{ worker.name }}</b>
                      <span class="tiny muted" style="display: block">{{ worker.id }} · DNI {{ worker.dni }}</span>
                    </span>
                  </div>
                </td>
                <td>{{ worker.cargo }}</td>
                <td>
                  <b>{{ worker.zoneId }}</b>
                  <span class="tiny muted" style="display: block">−{{ depth(worker.level) }} m</span>
                </td>
                <td>{{ worker.shift }}</td>
                <td><span class="badge" [class]="statusBadge(worker)">{{ worker.evacuated ? 'Evacuado' : worker.status }}</span></td>
                <td>
                  @if (store.workerDevice(worker); as device) {
                    <span class="mono">{{ device.id }}</span>
                    <span class="tiny muted" style="display: block">{{ store.formatNumber(device.battery) }} % · {{ store.deviceConnected(device) ? 'en línea' : 'sin conexión' }}</span>
                  } @else {
                    <span class="dash">Sin asignar</span>
                  }
                </td>
                <td>
                  <span class="badge" [class]="riskBadge(store.workerRisk(worker))">{{ riskLabel(store.workerRisk(worker)) }}</span>
                </td>
                <td class="text-right">
                  <div class="table-actions">
                    <button class="btn btn-ghost btn-sm" type="button" (click)="openWorker(worker); $event.stopPropagation()">
                      Ver ficha
                    </button>
                  </div>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="8"><div class="empty">No hay trabajadores que coincidan con los filtros.</div></td></tr>
            }
          </tbody>
        </table>
      </div>
      <div class="row between mt-3 small muted">
        <span>{{ filtered().length }} de {{ store.workers().length }} trabajadores</span>
        <span>{{ store.external() ? 'Zona de registro y última ubicación reportada por dispositivo.' : 'Los movimientos y lecturas provienen del simulador.' }}</span>
      </div>
    </section>

    <app-drawer [open]="!!selected()" [title]="selected()?.name ?? ''" [subtitle]="(selected()?.id ?? '') + ' · ' + (selected()?.cargo ?? '')" (closed)="closeDrawer()">
      @if (selected(); as worker) {
        <div class="row gap-3 mb-4">
          <span class="avatar-lg" [style.background]="hue(worker)">{{ initials(worker) }}</span>
          <div class="grow">
            <div class="row wrap gap-2">
              <span class="badge" [class]="riskBadge(store.workerRisk(worker))">Riesgo: {{ riskLabel(store.workerRisk(worker)) }}</span>
              <span class="badge" [class]="statusBadge(worker)">{{ worker.evacuated ? 'Evacuado' : worker.status }}</span>
              <span class="badge badge-outline">{{ worker.shift }}</span>
            </div>
            @if (!store.external()) {
              <div class="tiny muted mt-2">Ingreso {{ formatDate(worker.entry) }} · {{ worker.contractor }}</div>
            }
          </div>
        </div>

        @if (worker.sos) {
          <div class="notice notice-danger mb-3"><b>Señal SOS activa.</b> El trabajador requiere confirmación y atención inmediata.</div>
        }
        @if (worker.evacuated) {
          <div class="notice notice-warn mb-3">El trabajador figura como evacuado en el punto de salida.</div>
        }

        <h4 class="mb-2">Datos personales y de emergencia</h4>
        <div class="info-list">
          <div class="info-row"><span class="k">Código de trabajador</span><span class="v mono">{{ worker.code ?? worker.id }}</span></div>
          <div class="info-row"><span class="k">Área de trabajo</span><span class="v">{{ worker.area || '—' }}</span></div>
          <div class="info-row"><span class="k">DNI</span><span class="v mono">{{ worker.dni }}</span></div>
          <div class="info-row"><span class="k">Zona</span><span class="v">{{ worker.zoneId || 'Sin asignar' }}</span></div>
          @if (store.external()) {
            <div class="info-row"><span class="k">Última ubicación reportada</span><span class="v">
              @if (worker.position; as pos) {
                {{ pos.latitude }}, {{ pos.longitude }} · {{ pos.source ?? 'Fuente no indicada' }}
                @if (pos.ts; as ts) { · {{ ago(ts) }} }
              } @else { Sin coordenadas reportadas }
            </span></div>
          }
          <div class="info-row"><span class="k">Grupo sanguíneo</span><span class="v">{{ worker.blood }}</span></div>
          <div class="info-row"><span class="k">Alergias</span><span class="v">{{ worker.allergies }}</span></div>
          <div class="info-row"><span class="k">Contacto de emergencia</span><span class="v">{{ worker.emergencyName }} · {{ worker.emergencyPhone }}</span></div>
          <div class="info-row"><span class="k">Certificaciones</span><span class="v">{{ worker.certs.join(' · ') }}</span></div>
          <div class="info-row"><span class="k">Zonas restringidas</span><span class="v">{{ worker.restrictedAuth ? 'Autorizado' : 'Sin autorización' }}</span></div>
        </div>

        <h4 class="mt-5 mb-2">Dispositivo y telemetría</h4>
        @if (store.workerDevice(worker); as device) {
          <div class="metric-tile">
            <div class="row between wrap gap-2">
              <div>
                <b>{{ device.id }}</b>
                <div class="tiny muted">{{ device.model }} · {{ device.serial }}</div>
              </div>
              <span class="badge" [class]="deviceBadge(device)">{{ store.deviceStatus(device).label }}</span>
            </div>
            <div class="grid grid-3 mt-3">
              <div>
                <div class="tiny muted">Batería</div>
                <div class="row gap-1 mt-1"><b>{{ store.formatNumber(device.battery) }} %</b><app-icon name="battery" [size]="15" /></div>
                <div class="bar-track mt-1"><div class="bar-fill" [style.width]="(device.battery ?? 0) + '%'" [style.background]="device.battery !== null && device.battery < 20 ? 'var(--color-accent)' : 'var(--color-ok)'"></div></div>
              </div>
              <div>
                <div class="tiny muted">Señal</div>
                <div class="row gap-1 mt-1"><b>{{ store.formatNumber(device.signal) }} %</b><app-icon name="wifi" [size]="15" /></div>
                <div class="bar-track mt-1"><div class="bar-fill" [style.width]="(device.signal ?? 0) + '%'" style="background: var(--ms-primary)"></div></div>
              </div>
              <div>
                <div class="tiny muted">Última comunicación</div>
                <div class="mt-1"><b>{{ ago(device.lastSeen) }}</b></div>
                <div class="tiny muted">hace</div>
              </div>
            </div>
            @if (device.reading) {
              <div class="grid grid-4 mt-3">
                @for (gas of personalGases; track gas) {
                  <div>
                    <div class="tiny muted">{{ gasLabel(gas) }}</div>
                    <div class="row between">
                      <b>{{ store.gasValue(gas, device.reading[gas]) }}</b>
                      <span class="state-dot" [class]="dot(store.gasLevel(gas, device.reading[gas]))"></span>
                    </div>
                  </div>
                }
              </div>
            }
            <div class="row gap-2 mt-3">
              <button class="btn btn-secondary btn-sm" type="button" (click)="openAssign(worker)" [disabled]="!store.canWrite()">Asignar otro dispositivo</button>
              <button class="btn btn-secondary btn-sm" type="button" (click)="store.unassignWorkerDevice(worker.id)" [disabled]="!store.canWrite()">Desasignar</button>
            </div>
          </div>
        } @else {
          <div class="notice mb-3">Sin dispositivo asignado. El trabajador no tiene telemetría personal.</div>
          <button class="btn btn-primary btn-sm" type="button" (click)="openAssign(worker)" [disabled]="!store.canWrite()">Asignar dispositivo</button>
        }

        <h4 class="mt-5 mb-2">Alertas del trabajador</h4>
        @for (alert of workerAlerts(worker.id); track alert.id) {
          <button class="notif-item" type="button" (click)="openAlert(alert.id)">
            <span class="notif-dot" [class]="alert.priority === 2 ? 'dot-critical' : 'dot-warn'"></span>
            <span class="grow">
              <span class="small">{{ alert.description }}</span>
              <span class="notif-when">{{ alert.id }} · {{ alert.status }} · {{ ago(alert.ts) }}</span>
            </span>
          </button>
        } @empty {
          <div class="empty">Sin alertas registradas para este trabajador.</div>
        }

        <div class="row gap-2 mt-5">
          <button class="btn btn-secondary btn-sm" type="button" (click)="sendWarning(worker)">Enviar advertencia</button>
          <button class="btn btn-secondary btn-sm" type="button" (click)="openWorkerAlerts(worker.id)">Ver en alertas</button>
          @if (store.external()) {
            <button class="btn btn-secondary btn-sm" type="button" (click)="openLocationHistory(worker.id)">Historial de ubicación</button>
          }
        </div>
      }
    </app-drawer>

    <app-modal [open]="newOpen()" title="Registrar trabajador" subtitle="Registro y validación de certificaciones" (closed)="newOpen.set(false)">
      <div class="stack gap-3">
        @if (formError()) { <div class="form-error">{{ formError() }}</div> }
        <div class="field-row">
          <div class="field">
            <label for="worker-name">Nombres y apellidos</label>
            <input id="worker-name" class="input" [value]="workerForm().name" (input)="setField('name', $event)" />
          </div>
          <div class="field">
            <label for="worker-dni">DNI (8 dígitos)</label>
            <input id="worker-dni" class="input" inputmode="numeric" [value]="workerForm().dni" (input)="setField('dni', $event)" />
          </div>
        </div>
        <div class="field-row">
          <div class="field">
            <label for="worker-code">Código (opcional)</label>
            <input id="worker-code" class="input" maxlength="32" [value]="workerForm().code ?? ''" (input)="setField('code', $event)" />
          </div>
          <div class="field">
            <label for="worker-area">Área de trabajo</label>
            <input id="worker-area" class="input" maxlength="120" [value]="workerForm().area ?? ''" (input)="setField('area', $event)" />
          </div>
        </div>
        <div class="field-row">
          <div class="field">
            <label for="worker-cargo">Cargo</label>
            <select id="worker-cargo" class="input" [value]="workerForm().cargo" (change)="setField('cargo', $event)">
              @for (cargo of cargos; track cargo) { <option [value]="cargo" [selected]="workerForm().cargo === cargo">{{ cargo }}</option> }
            </select>
          </div>
          <div class="field">
            <label for="worker-contractor">Contratista</label>
            <select id="worker-contractor" class="input" [value]="workerForm().contractor" (change)="setField('contractor', $event)">
              @for (contractor of contractors; track contractor) { <option [value]="contractor" [selected]="workerForm().contractor === contractor">{{ contractor }}</option> }
            </select>
          </div>
        </div>
        <div class="field-row">
          <div class="field">
            <label for="worker-zone">Zona asignada</label>
            <select id="worker-zone" class="input" [value]="workerForm().zoneId" (change)="setField('zoneId', $event)">
              @for (zone of store.zones(); track zone.id) {
                <option [value]="zone.id" [selected]="workerForm().zoneId === zone.id">{{ zone.id }} · {{ zone.name }} · −{{ zone.depth }} m</option>
              }
            </select>
          </div>
          <div class="field">
            <label for="worker-shift">Turno</label>
            <select id="worker-shift" class="input" [value]="workerForm().shift" (change)="setField('shift', $event)">
              <option value="Mañana" [selected]="workerForm().shift === 'Mañana'">Mañana</option>
              <option value="Tarde" [selected]="workerForm().shift === 'Tarde'">Tarde</option>
              <option value="Noche" [selected]="workerForm().shift === 'Noche'">Noche</option>
            </select>
          </div>
        </div>
        <div class="field-row">
          <div class="field">
            <label for="worker-blood">Grupo sanguíneo</label>
            <select id="worker-blood" class="input" [value]="workerForm().blood" (change)="setField('blood', $event)">
              @for (blood of bloodTypes; track blood) { <option [value]="blood" [selected]="workerForm().blood === blood">{{ blood }}</option> }
            </select>
          </div>
          <div class="field">
            <label for="worker-allergies">Alergias</label>
            <input id="worker-allergies" class="input" [value]="workerForm().allergies" (input)="setField('allergies', $event)" />
          </div>
        </div>
        <div class="field-row">
          <div class="field">
            <label for="worker-emergency">Contacto de emergencia</label>
            <input id="worker-emergency" class="input" [value]="workerForm().emergencyName" (input)="setField('emergencyName', $event)" />
          </div>
          <div class="field">
            <label for="worker-phone">Teléfono de emergencia</label>
            <input id="worker-phone" class="input" [value]="workerForm().emergencyPhone" (input)="setField('emergencyPhone', $event)" />
          </div>
        </div>
        <div class="field">
          <label>Certificaciones</label>
          <div class="row wrap gap-3">
            @for (cert of certifications; track cert) {
              <label class="check">
                <input type="checkbox" [checked]="certs().includes(cert)" (change)="toggleCert(cert, $event)" />
                {{ cert }}
              </label>
            }
          </div>
          <div class="help">La zona seleccionada exige la certificación del nivel; las zonas restringidas exigen además la autorización E.</div>
        </div>
        <div class="modal-actions">
          <button class="btn btn-secondary" type="button" (click)="newOpen.set(false)">Cancelar</button>
          <button class="btn btn-primary" type="button" (click)="submitWorker()">Registrar</button>
        </div>
      </div>
    </app-modal>

    <app-modal [open]="assignOpen()" title="Asignar dispositivo" [subtitle]="'Trabajador ' + (selected()?.id ?? '')" (closed)="assignOpen.set(false)">
      <div class="stack gap-3">
        @if (assignError()) { <div class="form-error">{{ assignError() }}</div> }
        @if (freeDevices().length) {
          <div class="field">
            <label for="assign-device">Dispositivo disponible</label>
            <select id="assign-device" class="input" [value]="assignDeviceId()" (change)="assignDeviceId.set(value($event))">
              @for (device of freeDevices(); track device.id) {
                <option [value]="device.id" [selected]="assignDeviceId() === device.id">{{ device.id }} · {{ device.model }} · batería {{ store.formatNumber(device.battery) }} %</option>
              }
            </select>
          </div>
          <div class="notice notice-warn">Al asignar un nuevo dispositivo, el monitor anterior queda sin asignar y su telemetría personal se detiene.</div>
          <div class="modal-actions">
            <button class="btn btn-secondary" type="button" (click)="assignOpen.set(false)">Cancelar</button>
            <button class="btn btn-primary" type="button" (click)="submitAssign()">Asignar</button>
          </div>
        } @else {
          <div class="empty">No hay dispositivos disponibles. Libere uno desde la vista Dispositivos IoT.</div>
          <div class="modal-actions">
            <button class="btn btn-secondary" type="button" (click)="assignOpen.set(false)">Cerrar</button>
          </div>
        }
      </div>
    </app-modal>
  `,
})
export class WorkersPage {
  openLocationHistory(id: string): void {
    void this.router.navigate(['/historial'], { queryParams: { worker: id, tab: 'readings' } });
  }
  readonly store = inject(MineStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly search = signal('');
  readonly zoneFilter = signal('');
  readonly shiftFilter = signal('');
  readonly statusFilter = signal('');
  readonly selectedId = signal<string | null>(null);
  readonly newOpen = signal(false);
  readonly formError = signal('');
  readonly certs = signal<string[]>(['N1', 'N2']);
  readonly assignOpen = signal(false);
  readonly assignError = signal('');
  readonly assignDeviceId = signal('');

  readonly cargos = CARGOS;
  readonly contractors = CONTRATISTAS;
  readonly bloodTypes = BLOOD;
  readonly certifications = ['N1', 'N2', 'N3', 'E'];
  readonly personalGases: GasKey[] = ['o2', 'co', 'h2s', 'lel'];
  readonly Math = Math;

  readonly workerForm = signal<NewWorkerInput>({
    name: '',
    dni: '',
    cargo: CARGOS[0],
    contractor: CONTRATISTAS[0],
    shift: 'Mañana',
    zoneId: '450-C',
    certs: ['N1', 'N2'],
    emergencyName: '',
    emergencyPhone: '',
    blood: 'O+',
    allergies: 'Ninguna registrada',
  });

  readonly filtered = computed(() => {
    const query = this.search().trim().toLowerCase();
    return this.store.workers().filter((worker) => {
      if (this.zoneFilter() && worker.zoneId !== this.zoneFilter()) return false;
      if (this.shiftFilter() && worker.shift !== this.shiftFilter()) return false;
      if (this.statusFilter() && worker.status !== this.statusFilter()) return false;
      if (!query) return true;
      return [worker.name, worker.id, worker.code ?? '', worker.area ?? '', worker.dni, worker.cargo, worker.zoneId]
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
  });

  readonly selected = computed(() => this.store.worker(this.selectedId()));
  readonly freeDevices = computed(() =>
    this.store.devices().filter((device) => !device.workerId && device.active),
  );
  readonly insideMine = computed(() => this.store.workers().filter((worker) => worker.status === 'Activo' && !worker.evacuated).length);
  readonly withDevice = computed(() => this.store.workers().filter((worker) => !!worker.deviceId).length);
  readonly atRisk = computed(
    () => this.store.workers().filter((worker) => worker.status === 'Activo' && this.store.workerRisk(worker) > 0).length,
  );

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe((params) => {
      const workerId = params.get('worker');
      if (workerId) this.selectedId.set(workerId);
    });
  }

  updateSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  value(event: Event): string {
    return (event.target as HTMLSelectElement).value;
  }

  setField<K extends keyof NewWorkerInput>(key: K, event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLSelectElement).value;
    this.workerForm.update((form) => ({ ...form, [key]: value }) as NewWorkerInput);
  }

  toggleCert(cert: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.certs.update((current) =>
      checked ? [...current, cert] : current.filter((item) => item !== cert),
    );
  }

  openNewWorker(): void {
    if (!this.store.canWrite()) return;
    this.formError.set('');
    this.newOpen.set(true);
  }

  async submitWorker(): Promise<void> {
    const certs = this.certs();
    const input: NewWorkerInput = { ...this.workerForm(), certs };
    const error = await this.store.addWorker(input);
    if (error) {
      this.formError.set(error);
      return;
    }
    this.newOpen.set(false);
    this.workerForm.update((form) => ({ ...form, name: '', dni: '', code: '', emergencyName: '', emergencyPhone: '' }));
  }

  openWorker(worker: Worker): void {
    this.selectedId.set(worker.id);
    this.assignError.set('');
  }

  closeDrawer(): void {
    this.selectedId.set(null);
    this.assignOpen.set(false);
  }

  openAssign(worker: Worker): void {
    this.assignError.set('');
    this.assignDeviceId.set(this.freeDevices()[0]?.id ?? '');
    this.assignOpen.set(true);
  }

  async submitAssign(): Promise<void> {
    const worker = this.selected();
    if (!worker) return;
    const error = await this.store.assignDevice(worker.id, this.assignDeviceId());
    if (error) {
      this.assignError.set(error);
      return;
    }
    this.assignOpen.set(false);
  }

  openWorkerAlerts(workerId: string): void {
    void this.router.navigate(['/alertas'], { queryParams: { worker: workerId } });
  }

  openAlert(id: string): void {
    void this.router.navigate(['/alertas'], { queryParams: { alert: id } });
  }

  workerAlerts(workerId: string) {
    return this.store.alerts().filter((alert) => alert.workerId === workerId).slice(0, 5);
  }

  sendWarning(worker: Worker): void {
    this.store.sendWorkerWarning(worker.id);
  }

  initials(worker: Worker): string {
    return worker.name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] ?? '')
      .join('')
      .toUpperCase();
  }

  hue(worker: Worker): string {
    const palette = ['#4f6dbb', '#6b8e5a', '#a5663f', '#7b5ea7', '#3a7d8c', '#b05a6a'];
    const index = Number(worker.id.slice(3)) % palette.length;
    return palette[index];
  }

  depth(level: number): number {
    return level === 1 ? 350 : level === 2 ? 450 : 550;
  }

  riskBadge(level: RiskLevel): string {
    return level === 2 ? 'badge-critical' : level === 1 ? 'badge-warn' : level === -1 ? 'badge-off' : 'badge-ok';
  }

  statusBadge(worker: Worker): string {
    if (worker.evacuated) return 'badge-warn';
    if (worker.status === 'Activo') return 'badge-ok';
    if (worker.status === 'Vacaciones') return 'badge-info';
    return 'badge-off';
  }

  deviceBadge(device: import('../../core/models').Device): string {
    const level = this.store.deviceStatus(device).level;
    return level === 0 ? 'badge-ok' : level === 1 ? 'badge-warn' : 'badge-off';
  }

  dot(level: RiskLevel): string {
    return level === 2 ? 'dot-critical' : level === 1 ? 'dot-warn' : level === -1 ? 'dot-muted' : 'dot-ok';
  }

  gasLabel(gas: GasKey): string {
    return gas === 'o2' ? 'O₂' : gas === 'co' ? 'CO' : gas === 'h2s' ? 'H₂S' : gas === 'lel' ? 'LEL' : gas === 'co2' ? 'CO₂' : 'NO₂';
  }

  exportCsv(): void {
    const rows = this.filtered().map((worker) => [
      worker.id,
      worker.name,
      worker.dni,
      worker.cargo,
      worker.contractor,
      worker.zoneId,
      worker.shift,
      worker.status,
      worker.deviceId ?? '',
      riskLabel(this.store.workerRisk(worker)),
    ]);
    const headers = ['Código', 'Nombre', 'DNI', 'Cargo', 'Contratista', 'Zona', 'Turno', 'Estado', 'Dispositivo', 'Riesgo'];
    const csv = [headers, ...rows].map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';')).join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'minesafe-trabajadores.csv';
    anchor.click();
    URL.revokeObjectURL(url);
  }

  protected readonly riskLabel = riskLabel;
  protected readonly formatDate = formatDate;
  protected readonly ago = timeAgo;
}
