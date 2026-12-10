import { EvacuationRoute, MapPoint, Refuge } from './models';
import { LEVELS } from './seed';

export const MAP_WIDTH = 810;
export const MAP_HEIGHT = 430;

export function validMapPoint(point: MapPoint): boolean {
  return !!point && Number.isFinite(point.x) && Number.isFinite(point.y) &&
    point.x >= 0 && point.x <= MAP_WIDTH && point.y >= 0 && point.y <= MAP_HEIGHT;
}

export function mapPath(points: MapPoint[]): string {
  return points.map((point, index) => `${index ? 'L' : 'M'}${point.x} ${point.y}`).join(' ');
}

export function seedRoutes(): EvacuationRoute[] {
  return LEVELS.map((level) => ({
    id: `RT-${level.depth}-1`,
    level: level.id,
    name: 'Salida principal',
    enabled: true,
    points: [{ x: 760, y: 211 }, { x: 405, y: 211 }, { x: 48, y: 211 }],
  }));
}

export function seedRefuges(): Refuge[] {
  return LEVELS.map((level) => ({
    id: `RF-${level.depth}-1`,
    level: level.id,
    name: `Refugio ${level.depth}`,
    point: { x: 735, y: 352 },
    capacity: 12,
  }));
}
