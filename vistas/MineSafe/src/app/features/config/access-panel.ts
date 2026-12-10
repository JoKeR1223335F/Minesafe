import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { AccountInput } from '../../core/backend.service';
import { MineStore } from '../../core/mine-store';

@Component({
  selector: 'app-access-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card">
      @if (manage()) {
        <h3>Usuarios y permisos</h3>
        <p class="help mb-3">Crea una cuenta o actualiza su rol y contraseña. El cambio revoca sesiones vigentes.</p>
        <form class="stack gap-3" (submit)="$event.preventDefault(); save(accountName.value, accountPassword.value, workerId.value)">
          <label class="field">Usuario <input #accountName class="input" required autocomplete="off" /></label>
          <label class="field">Contraseña <input #accountPassword class="input" type="password" required minlength="12" autocomplete="new-password" /></label>
          <label class="field">Rol
            <select #accountRole class="input" (change)="setRole(accountRole.value)">
              <option value="Supervisor">Supervisor</option>
              <option value="Administrador">Administrador</option>
              <option value="Trabajador">Trabajador</option>
            </select>
          </label>
          <label class="field" [hidden]="role() !== 'Trabajador'">Trabajador asociado
            <select #workerId class="input" [required]="role() === 'Trabajador'">
              <option value="">Selecciona una persona</option>
              @for (worker of store.workers(); track worker.id) { <option [value]="worker.id">{{ worker.name }}</option> }
            </select>
          </label>
          <button class="btn btn-primary" [disabled]="busy()">Guardar cuenta</button>
        </form>
      } @else if (store.backend.session().user?.role === 'Trabajador') {
        <h1>Asistencia de emergencia</h1>
        @if (worker(); as person) {
          <p class="mt-2">{{ person.name }} · {{ person.zoneId || 'Zona sin registrar' }}</p>
          @if (person.sos) {
            <p class="notice notice-danger mt-3" role="status">SOS abierto en el centro de control.</p>
          } @else if (store.backend.snapshot()?.operational === false) {
            <p class="notice notice-info mt-3">Para emitir SOS, usa el monitor personal o el tablero local del Edge.</p>
          } @else if (confirmSos()) {
            <p class="notice notice-warn mt-3">Se abrirá una alerta de emergencia en el centro de control.</p>
            <div class="row wrap gap-2 mt-2">
              <button type="button" class="btn btn-danger" [disabled]="busy()" (click)="sendSos(person.id)">Confirmar SOS</button>
              <button type="button" class="btn btn-secondary" (click)="confirmSos.set(false)">Cancelar</button>
            </div>
          } @else {
            <button type="button" class="btn btn-danger mt-3" [disabled]="store.backend.status() !== 'online' || person.status !== 'Activo'"
              (click)="confirmSos.set(true)">Emitir SOS</button>
          }
        } @else {
          <p class="help mt-2">Esperando el registro del trabajador.</p>
        }
      } @else {
        <h1>Iniciar sesión en MineSafe</h1>
        <form class="stack gap-3 mt-3" (submit)="$event.preventDefault(); login(username.value, password.value)">
          <label class="field">Usuario <input #username class="input" required autocomplete="username" /></label>
          <label class="field">Contraseña <input #password class="input" type="password" required autocomplete="current-password" /></label>
          <button class="btn btn-primary" [disabled]="busy()">Entrar</button>
        </form>
      }
      @if (message()) { <div class="notice mt-3" [class.notice-danger]="failed()" role="status">{{ message() }}</div> }
    </section>
  `,
})
export class AccessPanel {
  readonly manage = input(false);
  readonly store = inject(MineStore);
  readonly busy = signal(false);
  readonly failed = signal(false);
  readonly message = signal('');
  readonly confirmSos = signal(false);
  readonly role = signal<AccountInput['role']>('Supervisor');
  readonly worker = computed(() => this.store.worker(this.store.backend.session().user?.workerId ?? null));

  setRole(value: string): void {
    this.role.set(value as AccountInput['role']);
  }

  login(username: string, password: string): void {
    void this.submit(() => this.store.startSession(username, password), '');
  }

  save(username: string, password: string, workerId: string): void {
    void this.submit(() => this.store.backend.saveAccount({ username, password, role: this.role(),
      workerId: this.role() === 'Trabajador' ? workerId : undefined }), 'Cuenta guardada.');
  }

  sendSos(id: string): void {
    void this.submit(() => this.store.requestSos(id), 'SOS registrado.');
  }

  private async submit(action: () => Promise<void>, success: string): Promise<void> {
    this.busy.set(true);
    this.failed.set(false);
    this.message.set('');
    try {
      await action();
      this.message.set(success);
      this.confirmSos.set(false);
    } catch (error) {
      this.failed.set(true);
      this.message.set(error instanceof Error ? error.message : 'La operación no se pudo completar.');
    } finally {
      this.busy.set(false);
    }
  }
}
