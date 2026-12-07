// The Places map's pins (V39, V40): one per town, at the town's point, sized by how many of the
// places shown are in it. The look is the v3.5 prototype's (index.html radiusOf and drawPins);
// placesMap.ts draws them on Leaflet's canvas.
import type { Place } from './core/facility.ts';
import type { Listed } from './core/places.ts';

/** The prototype's size: min(3 + 1.9 × √n, 17) px for a town with n places shown. */
export const pinRadius = (n: number): number => Math.min(3 + 1.9 * Math.sqrt(n), 17);

/** The prototype writes the count inside pins of radius 9 px or more (`d.r >= 9`): 10 places or more. */
export const COUNT_RADIUS = 9;

/** A tap this close to a pin's centre opens it: half of a 44 px target, however small the pin. */
export const HIT_RADIUS = 22;

export interface TownPin {
  lat: number;
  lng: number;
  places: Place[];
  /** px */
  r: number;
}

/**
 * One pin per town among the rows with a point, in the rows' order within each town. A row
 * without a town (synthetic data) gets the pin at its own point. Biggest first, as the
 * prototype draws them, so a small town over a big neighbour stays in sight.
 */
export function townPins(rows: readonly Listed[]): TownPin[] {
  const byTown = new Map<string, TownPin>();
  for (const { p } of rows) {
    if (p.lat === null || p.lng === null) continue;
    const key = p.townCode || `${p.lat},${p.lng}`;
    const pin = byTown.get(key);
    if (pin) pin.places.push(p);
    else byTown.set(key, { lat: p.lat, lng: p.lng, places: [p], r: 0 });
  }
  const pins = [...byTown.values()];
  for (const pin of pins) pin.r = pinRadius(pin.places.length);
  return pins.sort((a, b) => b.r - a.r);
}

/**
 * Which pin a tap opens, given each drawn pin's distance from the tap and its radius (with half
 * its outline), in drawing order. A pin is in reach within HIT_RADIUS of its centre, or on its
 * disc where that is bigger. On a disc, the pin drawn last (on top) wins; off every disc, the
 * nearest edge. -1: none.
 */
export function pickPin(pins: readonly { distance: number; r: number }[]): number {
  let picked = -1;
  let gap = Infinity;
  pins.forEach(({ distance, r }, i) => {
    if (distance > Math.max(r, HIT_RADIUS)) return;
    const edge = Math.max(0, distance - r);
    if (edge <= gap) {
      picked = i;
      gap = edge;
    }
  });
  return picked;
}
