import { MineEvent, StoredReading } from '../../core/models';

export interface ZoneSnapshot {
  zone: string;
  worker: string;
  from: number;
  to: number;
  created: number;
  origin: string;
  totalReadings: number;
  sampledReadings: number;
  totalEvents: number;
  rows: StoredReading[];
  events: MineEvent[];
  photo: { name: string; data: string } | null;
}

export function latestReadings(rows: StoredReading[]): StoredReading[] {
  const devices = new Map<string, StoredReading>();
  for (const row of rows) {
    const key = row.deviceId || row.workerId || row.zoneId;
    const previous = devices.get(key);
    if (!previous || row.ts > previous.ts) devices.set(key, row);
  }
  return [...devices.values()].sort((a, b) => b.ts - a.ts);
}

export function snapshotDocument(report: ZoneSnapshot): string {
  const escape = (value: string | number | null | undefined) => String(value ?? '—')
    .replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);
  const time = (timestamp: number) => new Date(timestamp).toISOString().replace('T', ' ').replace('Z', ' UTC');
  const tableRows = report.rows.map(row => `<tr>${[
    row.deviceId || row.workerId || row.zoneId, row.zoneId, time(row.ts), row.source,
    row.o2, row.co, row.h2s, row.lel,
  ].map(value => `<td>${escape(value)}</td>`).join('')}</tr>`).join('');
  const events = report.events.map(event => `<li>${escape(time(event.ts))} · ${escape(event.text)}</li>`).join('');
  const photo = report.photo && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(report.photo.data)
    ? `<figure><img src="${report.photo.data}" alt="Foto adjunta"><figcaption>${escape(report.photo.name)}</figcaption></figure>` : '';
  return `<!doctype html><html lang="es"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>MineSafe · Captura de zona</title>
    <style>
      body{font:16px system-ui,sans-serif;color:#172735;max-width:1000px;margin:32px auto;padding:0 16px}
      table{width:100%;border-collapse:collapse}th,td{padding:8px;border:1px solid #b5c3cc;text-align:left}
      th{background:#e7eff5}img{max-width:100%;max-height:65vh}tr,figure{break-inside:avoid}
      .table{overflow-x:auto}thead{display:table-header-group}p{line-height:1.4}
    </style></head><body><h1>MineSafe · Captura de estado</h1>
    <p><b>Zona:</b> ${escape(report.zone)} · <b>Trabajador:</b> ${escape(report.worker || 'Todos')}</p>
    <p><b>Rango:</b> ${escape(time(report.from))} — ${escape(time(report.to))}<br>
    <b>Generada:</b> ${escape(time(report.created))} · <b>Fuente:</b> ${escape(report.origin)}</p>
    <p>${report.totalReadings} lecturas y ${report.totalEvents} eventos en el rango.
    La tabla conserva la última lectura disponible por dispositivo; no reconstruye la posición ni el estado en tiempo real.
    ${report.sampledReadings < report.totalReadings ? `Se consultaron las ${report.sampledReadings} lecturas más recientes del rango para la tabla.` : ''}</p>
    <h2>Últimas lecturas del rango</h2><div class="table"><table>
    <thead><tr><th>Dispositivo</th><th>Zona</th><th>Hora (UTC)</th><th>Origen</th>
    <th>O₂ %</th><th>CO ppm</th><th>H₂S ppm</th><th>LEL %</th></tr></thead>
    <tbody>${tableRows || '<tr><td colspan="8">Sin lecturas.</td></tr>'}</tbody></table></div>
    <h2>Eventos más recientes del rango</h2>${events ? `<ul>${events}</ul>` : '<p>Sin eventos.</p>'}
    ${photo}</body></html>`;
}
