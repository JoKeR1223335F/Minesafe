export type AlertStatus = 'Nueva' | 'Reconocida' | 'En atención' | 'Resuelta';

export type AlertType =
  'lectura' | 'ubicacion' | 'conexion' | 'alerta' | 'sos' | 'estado' | 'supervisor';

export type AlertPriority = 0 | 1 | 2;

export interface AlertReading {
  gas?: string | null;
  value?: number | null;
  unit?: string | null;
  [key: string]: unknown;
}

export interface MineSafeAlert {
  id: string | number;
  type: AlertType | string;
  priority: AlertPriority | number;
  status: AlertStatus | string;
  desc: string;
  ts: number;

  workerId?: string | null;
  deviceId?: string | null;
  zoneId?: string | null;
  owner?: string | null;

  ackAt?: number | null;
  resolvedAt?: number | null;

  gas?: string | null;
  reading?: number | AlertReading | null;
  expoSec?: number | null;
  riskCleared?: boolean;
}

export interface MineSafeAlertEvent {
  id: string | number;
  ts: number;
  type: AlertType | string;
  text: string;

  workerId?: string | null;
  deviceId?: string | null;
  zoneId?: string | null;
  prio?: number | null;
  alertId?: string | number | null;
}

export interface AlertFilterState {
  q: string;
  prio: '' | '0' | '1' | '2' | number;
  status: string;
  type: string;
}
