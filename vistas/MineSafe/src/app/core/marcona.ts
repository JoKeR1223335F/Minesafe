import data from './marcona-data.json';
import { Device, MapPoint, ReportedPosition } from './models';

export const MARCONA = data;
export const MARCONA_OSM = 'https://www.openstreetmap.org/way/200953374';
export const MARCONA_REFERENCES = 'https://www.shougang.com.pe/SHP%202MEIA%20ppt-Jul24%2021horas.pdf#page=7';

export function isProteusLab(device: Device): boolean {
  return device.source === 'SIMULATOR' && /^PROTEUS-LAB-\d{3}$/.test(device.id);
}

export function deviceOrigin(device: Device): string {
  if (isProteusLab(device)) return 'Proteus virtual';
  if (device.source === 'PROTEUS' && /^PROTEUS-(VSM|FIJO)-\d{3}$/.test(device.id)) return 'Flota Proteus VSM';
  if (device.source === 'PROTEUS' || device.id === 'GAS-DETECTOR-001') return 'Banco Proteus';
  if (device.source === 'SIMULATOR') return 'Simulador';
  return device.source ?? 'No informado';
}

export function validPosition(position: ReportedPosition | undefined): position is ReportedPosition {
  return !!position && Number.isFinite(position.latitude) && Math.abs(position.latitude) <= 90 &&
    Number.isFinite(position.longitude) && Math.abs(position.longitude) <= 180;
}

export function projectMarcona(position: ReportedPosition): MapPoint | null {
  const { west, east, south, north } = MARCONA.bounds;
  const { latitude, longitude } = position;
  if (!validPosition(position) || latitude < south || latitude > north || longitude < west || longitude > east) return null;
  return {
    x: (longitude - west) / (east - west) * MARCONA.size.width,
    y: (north - latitude) / (north - south) * MARCONA.size.height,
  };
}

export function inMarconaOutline(position: ReportedPosition): boolean {
  const { latitude, longitude } = position;
  let inside = false;
  for (let i = 1; i < MARCONA.outline.length; i++) {
    const [leftLon, leftLat] = MARCONA.outline[i - 1];
    const [rightLon, rightLat] = MARCONA.outline[i];
    if ((leftLat > latitude) === (rightLat > latitude)) continue;
    const crossing = leftLon + (rightLon - leftLon) * (latitude - leftLat) / (rightLat - leftLat);
    if (longitude < crossing) inside = !inside;
  }
  return inside;
}

export function positionOrigin(device: Device): string {
  const source = device.position?.source ?? device.source;
  return source === 'SIMULATOR' || source === 'VELXIO' || source === 'PROTEUS' || isProteusLab(device)
    ? 'Simulada' : 'Reportada por el equipo';
}
