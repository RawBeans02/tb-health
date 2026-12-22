// The optional Places map (README:209), loaded only when "Map" is chosen. Leaflet 1.9.4 is
// bundled from npm and served from our origin (D23), so the only outside host is the
// OpenStreetMap tile server (Q5), which the CSP allows for images. Leaflet loads as a
// classic script, as in the prototype: after a failed load a new <script> retries, where a
// failed import() stays failed in Safari. Tiles are never cached by the service worker.
import type * as Leaflet from 'leaflet';
import leafletCss from 'leaflet/dist/leaflet.css?url';
import leafletJs from 'leaflet/dist/leaflet.js?url';
import type { Point } from '../lib/core/geo.ts';
import type { Listed } from '../lib/core/places.ts';
import { COUNT_RADIUS, HIT_RADIUS, pickPin, townPins } from '../lib/map-pins.ts';

type LeafletApi = typeof Leaflet;

let loading: Promise<LeafletApi> | null = null;

/** Adds Leaflet's stylesheet and script once; a failure clears the way for "Try again". */
export function loadLeaflet(): Promise<LeafletApi> {
  const w = window as unknown as { L?: LeafletApi };
  if (w.L) return Promise.resolve(w.L);
  if (!loading) {
    loading = new Promise<LeafletApi>((resolve, reject) => {
      if (!document.querySelector(`link[href="${leafletCss}"]`)) {
        const css = document.createElement('link');
        css.rel = 'stylesheet';
        css.href = leafletCss;
        css.onerror = () => css.remove(); // so "Try again" adds it again
        document.head.append(css);
      }
      const script = document.createElement('script');
      script.src = leafletJs;
      script.onload = () => (w.L ? resolve(w.L) : reject(new Error('Leaflet missing')));
      script.onerror = () => {
        script.remove();
        reject(new Error('Leaflet failed to load'));
      };
      document.head.append(script);
    });
    loading.catch(() => {
      loading = null;
    });
  }
  return loading;
}

// Markers stay the same in light and dark mode (V2), so they aren't themed tokens. Every town's
// pin takes calm's teal with a white outline and count (V40: no amber, no legend; white on the
// teal is 6.3:1), and the person's dot calm's blue (V38).
const MARKER = { fill: '#0F6B68', stroke: '#FFFFFF', count: '#FFFFFF', you: '#0A6CD6' };
const PH_CENTRE: Leaflet.LatLngExpression = [12.88, 121.77];

export interface PlacesMap {
  /** `origin.gps`: the person's own location, after "Use my location". */
  show(rows: readonly Listed[], origin: (Point & { gps?: boolean }) | null, placeHref: (id: string) => string, lang: string): void;
  destroy(): void;
}

const BLANK = '/icons/empty.gif';

/* eslint-disable @typescript-eslint/no-explicit-any -- Leaflet's private tile, path and canvas methods aren't typed. */
/**
 * Leaflet 1.9.4 blanks tiles it abandons with a data: GIF, which the CSP's img-src doesn't
 * allow (Q5 adds only the tile host). These are its three methods that use that URL
 * (leaflet-src.js, TileLayer), unchanged except for our own blank GIF.
 */
function tileLayerClass(L: LeafletApi) {
  return L.TileLayer.extend({
    _abortLoading(this: any) {
      for (const i in this._tiles) {
        if (this._tiles[i].coords.z !== this._tileZoom) {
          const tile = this._tiles[i].el;
          tile.onload = L.Util.falseFn;
          tile.onerror = L.Util.falseFn;
          if (!tile.complete) {
            tile.src = BLANK;
            const coords = this._tiles[i].coords;
            L.DomUtil.remove(tile);
            delete this._tiles[i];
            this.fire('tileabort', { tile, coords });
          }
        }
      }
    },
    _removeTile(this: any, key: string) {
      const tile = this._tiles[key];
      if (!tile) return;
      tile.el.setAttribute('src', BLANK);
      return (L.GridLayer.prototype as any)._removeTile.call(this, key);
    },
    _tileReady(this: any, coords: unknown, err: unknown, tile: HTMLImageElement | undefined) {
      if (!this._map || (tile && tile.getAttribute('src') === BLANK)) return;
      return (L.GridLayer.prototype as any)._tileReady.call(this, coords, err, tile);
    },
  });
}

/**
 * A town's pin (V39, V40): a canvas circle that writes its count inside once it is big enough,
 * as the prototype does, and answers a tap within HIT_RADIUS of its centre, so even the
 * smallest pin is a 44 px target. Leaflet's canvas hit-tests with `_clickTolerance`.
 */
function pinClass(L: LeafletApi, font: string) {
  return L.CircleMarker.extend({
    _clickTolerance(this: any) {
      return Math.max(HIT_RADIUS - this._radius, this.options.stroke ? this.options.weight / 2 : 0);
    },
    // The town's places open at its pin, not where the finger landed, up to 22 px away.
    openPopup(this: any) {
      return (L.CircleMarker.prototype as any).openPopup.call(this, this.getLatLng());
    },
    _updatePath(this: any) {
      (L.CircleMarker.prototype as any)._updatePath.call(this);
      const renderer = this._renderer;
      if (this._radius < COUNT_RADIUS || !this.options.count || !renderer._drawing || this._empty()) return;
      const ctx: CanvasRenderingContext2D = renderer._ctx;
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.fillStyle = MARKER.count;
      ctx.font = font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(this.options.count), this._point.x, this._point.y);
      ctx.restore();
    },
  });
}

/**
 * Leaflet's canvas renderer gives a tap to the last-drawn layer in reach. With 44 px tap areas a
 * small neighbour would then take a tap on a big pin's own disc, so the pin under the finger
 * wins, and off every disc the nearest (pickPin). Otherwise Leaflet 1.9.4's `_onClick`.
 */
function rendererClass(L: LeafletApi) {
  return L.Canvas.extend({
    _onClick(this: any, e: MouseEvent) {
      const point = this._map.mouseEventToLayerPoint(e);
      const reach: any[] = [];
      for (let order = this._drawFirst; order; order = order.next) {
        const layer = order.layer;
        if (!layer.options.interactive || !layer._containsPoint(point)) continue;
        if ((e.type === 'click' || e.type === 'preclick') && this._map._draggableMoved(layer)) continue;
        reach.push(layer);
      }
      const i = pickPin(reach.map((layer) => ({ distance: point.distanceTo(layer._point), r: layer._radius + (layer.options.stroke ? layer.options.weight / 2 : 0) })));
      this._fireEvent(i < 0 ? false : [reach[i]], e);
    },
  });
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export function createMap(L: LeafletApi, el: HTMLElement): PlacesMap {
  // Canvas markers: every located center is drawn, even at 2,000+ (audit B7). With reduced
  // motion, no zoom, fade or marker animation (audit B12). On a touch screen, no one-finger
  // drag: one finger scrolls the page past the map, which is most of a phone's screen with the
  // list below it, and two fingers pan and zoom it (audit O9, V22). Leaflet's CSS then gives
  // the map touch-action: pan-x pan-y, not none. Read by capability, as the map is made; a
  // mouse or trackpad drags it as before.
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const Renderer = rendererClass(L) as unknown as typeof L.Canvas;
  const map = L.map(el, { scrollWheelZoom: false, dragging: !matchMedia('(pointer: coarse)').matches, renderer: new Renderer(), preferCanvas: true, zoomAnimation: !still, fadeAnimation: !still, markerZoomAnimation: !still });
  // The count in the site's own font, 700 at 11px, as the prototype's .cnt.
  const Pin = pinClass(L, `700 11px ${getComputedStyle(document.body).fontFamily}`) as unknown as new (latlng: Leaflet.LatLngExpression, options: Leaflet.CircleMarkerOptions & { count: number }) => Leaflet.CircleMarker;
  const Tiles = tileLayerClass(L) as unknown as typeof L.TileLayer;
  new Tiles('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);
  const layer = L.layerGroup().addTo(map);
  let signature = '';
  let resize = 0;
  // Whether the view holds every pin once it settles, and whether it is still moving (tests read
  // them: canvas markers aren't elements, and a refit cut short would leave some out, B12, B70).
  let shown: Leaflet.LatLngTuple[] = [];
  map.on('movestart', () => (el.dataset.moving = 'true'));
  map.on('moveend', () => {
    delete el.dataset.moving;
    el.dataset.fit = String(!shown.length || map.getBounds().contains(L.latLngBounds(shown)));
  });

  return {
    show(rows, origin, placeHref, lang) {
      const next = `${rows.map((r) => r.p.id).join(',')}|${origin ? `${origin.lat},${origin.lng}` : ''}|${lang}`;
      if (next === signature) return;
      signature = next;
      layer.clearLayers();
      // One pin per town, biggest first (townPins), so the smaller ones are drawn on top.
      const pins = townPins(rows);
      for (const pin of pins) {
        // Built when opened, with textContent: the town's places, by name, each a link to its
        // page. The names come from the data file.
        const popup = () => {
          const list = document.createElement('ul');
          list.className = 'map-popup-list';
          for (const p of pin.places) {
            const item = document.createElement('li');
            const link = document.createElement('a');
            link.className = 'map-popup-name';
            link.href = placeHref(p.id);
            link.textContent = p.name;
            item.append(link);
            list.append(item);
          }
          return list;
        };
        new Pin([pin.lat, pin.lng], { radius: pin.r, count: pin.places.length, color: MARKER.stroke, weight: 1.5, fillColor: MARKER.fill, fillOpacity: 1 }).bindPopup(popup, { maxHeight: 260 }).addTo(layer);
      }
      shown = pins.map((pin) => [pin.lat, pin.lng]);
      const points = [...shown];
      if (origin) {
        // The person's own dot, after "Use my location" (V40). A typed place is the point the
        // distances are from, so the map still fits it; its town has a pin of its own. The dot
        // takes no taps, so a pin under it still opens.
        if (origin.gps) L.circleMarker([origin.lat, origin.lng], { radius: 10, color: MARKER.stroke, weight: 3, fillColor: MARKER.you, fillOpacity: 1, interactive: false }).addTo(layer);
        points.push([origin.lat, origin.lng]);
      }
      // Instant: a refit while the last one animates could stop short of the new markers.
      if (points.length) map.fitBounds(points, { padding: [36, 36], maxZoom: 13, animate: false });
      else map.setView(PH_CENTRE, 5, { animate: false });
      // How many towns have a pin, once the map has been fitted to them (tests read it).
      el.dataset.markers = String(pins.length);
      clearTimeout(resize);
      resize = window.setTimeout(() => map.invalidateSize(), 60);
    },
    destroy() {
      clearTimeout(resize);
      map.remove();
    },
  };
}
