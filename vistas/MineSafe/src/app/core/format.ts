import { AlertPriority, GasKey, RiskLevel } from './models';
import { GAS_META } from './seed';

export function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatTime(ts: number | null | undefined): string {
  if (!ts) return '—';
  const d = new Date(ts);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function formatDateTime(ts: number | null | undefined): string {
  if (!ts) return '—';
  const d = new Date(ts);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatDate(ts: number | string | null | undefined): string {
  if (!ts) return '—';
  if (typeof ts === 'string') {
    const parts = ts.split('-');
    return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : ts;
  }
  const d = new Date(ts);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function timeAgo(ts: number | null | undefined): string {
  if (!ts) return '—';
  const seconds = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (seconds < 60) return `${seconds} s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)} h`;
  return `${Math.floor(seconds / 86_400)} d`;
}

export function gasValue(key: GasKey, value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const digits = key === 'co2' ? 0 : key === 'o2' ? 2 : key === 'h2s' || key === 'no2' ? 2 : 1;
  return Number(value).toFixed(digits);
}

export function riskLabel(level: RiskLevel): string {
  switch (level) {
    case -1:
      return 'Sin comunicación';
    case 0:
      return 'Normal';
    case 1:
      return 'Precaución';
    case 2:
      return 'Crítico';
  }
}

export function riskClass(level: RiskLevel): string {
  switch (level) {
    case -1:
      return 'risk-offline';
    case 0:
      return 'risk-normal';
    case 1:
      return 'risk-warning';
    case 2:
      return 'risk-critical';
  }
}

export function priorityLabel(priority: AlertPriority): string {
  return ['Informativa', 'Advertencia', 'Crítica'][priority];
}

export function priorityClass(priority: AlertPriority): string {
  return ['priority-info', 'priority-warning', 'priority-critical'][priority];
}

export function gasLabel(key: GasKey): string {
  return GAS_META[key].name;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function percent(value: number, min: number, max: number): number {
  if (max === min) return 0;
  return clamp(((value - min) / (max - min)) * 100, 0, 100);
}

export function downloadFile(filename: string, content: string, mime = 'text/csv;charset=utf-8'): void {
  const blob = new Blob(['\ufeff' + content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function toCsv(headers: string[], rows: Array<Array<string | number | null | undefined>>): string {
  const escape = (value: string | number | null | undefined): string => {
    const text = value === null || value === undefined ? '' : String(value);
    return `"${text.replace(/"/g, '""')}"`;
  };
  return [headers.map(escape).join(';'), ...rows.map((row) => row.map(escape).join(';'))].join('\n');
}
