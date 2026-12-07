#!/usr/bin/env node
// Each clinic's town, for the clinic map (v3.5; V39, V40): writes data/clinic-towns.json, one entry
// per row of data/tb-dots-facilities.json, which scripts/prepare-data.mjs joins into the list by
// source_row. Run by hand when the clinic list or the masterlist changes; no network.
//
//   node scripts/import-clinic-towns.mjs <clinics.json> <towns.topo.json>
//
// Where the data comes from:
// - The towns: the TB PH masterlist's Locations tab of 5 Dec 2026, as the v3.5 package's
//   clinics.json. Its DOTS-N is our source_row N, with the same name; every row is checked.
// - The town boundaries: PSGC 3Q 2026 boundaries from NAMRIA and PSA, through OCHA COD-AB
//   (CC BY-IGO), as the package's towns.topo.json. Used here only, at data time: the site never
//   loads them. The footer credits them (V40).
// - The town centres: today's city-level pins, the rows with geo_precision "city" in
//   data/tb-dots-facilities.json, geocoded from OpenStreetMap data (Q8).
//
// A town's point (the owner's choice, "Town centres", V39): today's city-level pin for the town's
// clinics, the mean of their pins if they differ, when it falls inside the town; otherwise the
// package's point, which the package places inside the town. Every point is checked inside its town.
//
// Each entry holds the row, a check of the clinic's name (12 hex digits of the sha256 of its
// normalised name, so the file holds no names), the town's PSGC code and name, the town's point and
// where it came from ("town-centre" or "package"), and DOH's region and region code. Nothing else:
// no names of people, phones, emails or streets. The package's files carry emails; this file
// doesn't, and prepare-data drops email by design. The package's files stay out of the repository.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMain } from './is-main.mjs';
import { nameCheck } from './prepare-data.mjs';
import { norm } from '../src/lib/core/text.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const OUT = join(root, 'data/clinic-towns.json');

/**
 * DOH's regions as the masterlist names them (DOH's NHFR files), with the site's region code and
 * the region's PSGC prefix, which every town code in it starts with.
 */
export const DOH_REGIONS = {
  'Metro Manila (NCR)': { code: 'NCR', psgc: '13' },
  'Cordillera (CAR)': { code: 'CAR', psgc: '14' },
  'Ilocos (Region I)': { code: 'R1', psgc: '01' },
  'Cagayan Valley (Region II)': { code: 'R2', psgc: '02' },
  'Central Luzon (Region III)': { code: 'R3', psgc: '03' },
  'Calabarzon (Region IV-A)': { code: 'R4A', psgc: '04' },
  Mimaropa: { code: 'R4B', psgc: '17' },
  'Bicol (Region V)': { code: 'R5', psgc: '05' },
  'Western Visayas (Region VI)': { code: 'R6', psgc: '06' },
  'Central Visayas (Region VII)': { code: 'R7', psgc: '07' },
  'Eastern Visayas (Region VIII)': { code: 'R8', psgc: '08' },
  'Zamboanga Peninsula (Region IX)': { code: 'R9', psgc: '09' },
  'Northern Mindanao (Region X)': { code: 'R10', psgc: '10' },
  'Davao (Region XI)': { code: 'R11', psgc: '11' },
  'Soccsksargen (Region XII)': { code: 'R12', psgc: '12' },
  'Caraga (Region XIII)': { code: 'R13', psgc: '16' },
  'Negros Island (NIR)': { code: 'NIR', psgc: '18' },
  'Bangsamoro (BARMM)': { code: 'BARMM', psgc: '19' },
};

const round = (x) => Math.round(x * 1e5) / 1e5;

/**
 * The towns of a TopoJSON topology (its object `towns`, properties c = PSGC code, n = name), each as
 * polygons of rings of [lng, lat], decoded from the quantized, delta-encoded arcs.
 */
export function decodeTowns(topo) {
  const [sx, sy] = topo.transform.scale;
  const [tx, ty] = topo.transform.translate;
  const arcs = topo.arcs.map((arc) => {
    let x = 0;
    let y = 0;
    return arc.map(([dx, dy]) => {
      x += dx;
      y += dy;
      return [x * sx + tx, y * sy + ty];
    });
  });
  const ring = (indexes) => {
    const out = [];
    for (const i of indexes) {
      const points = i >= 0 ? arcs[i] : [...arcs[~i]].reverse();
      out.push(...(out.length ? points.slice(1) : points));
    }
    return out;
  };
  const towns = new Map();
  for (const g of topo.objects.towns.geometries) {
    const parts = g.type === 'Polygon' ? [g.arcs] : g.type === 'MultiPolygon' ? g.arcs : [];
    towns.set(g.properties.c, { name: g.properties.n, polygons: parts.map((rings) => rings.map(ring)) });
  }
  return towns;
}

function inRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[j];
    if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) inside = !inside;
  }
  return inside;
}

/** Whether a point ({lat, lng}) is inside a town: inside one of its polygons and outside that polygon's holes. */
export function insideTown(point, town) {
  const p = [point.lng, point.lat];
  return town.polygons.some(([outer, ...holes]) => inRing(p, outer) && !holes.some((hole) => inRing(p, hole)));
}

/** The package's clinics.json (a header row, then one array per clinic) as objects. */
export function clinicRecords(clinics) {
  const [header, ...rows] = clinics;
  return rows.map((row) => Object.fromEntries(header.map((key, i) => [key, row[i]])));
}

/**
 * One entry per row of the live list, in row order. Throws, listing every problem, when a row
 * doesn't join (count, DOTS number, name), a town isn't in the boundaries, a region isn't DOH's or
 * doesn't fit the town's code, or a point falls outside its town.
 */
export function buildClinicTowns(live, clinics, towns) {
  const problems = [];
  const records = clinicRecords(clinics);
  if (records.length !== live.length) problems.push(`clinics.json has ${records.length} rows, the list ${live.length}`);
  const byTown = new Map();
  live.forEach((row, i) => {
    const c = records[i];
    if (!c) return;
    const at = `row ${row.source_row}`;
    if (row.source_row !== i + 1) problems.push(`${at}: the list's row ${i + 1} has source_row ${row.source_row}`);
    if (c.id !== `DOTS-${String(i + 1).padStart(4, '0')}`) problems.push(`${at}: clinics.json has ${c.id} here`);
    if (norm(c.name) !== norm(row.name)) problems.push(`${at}: name ${JSON.stringify(row.name)} isn't clinics.json's ${JSON.stringify(c.name)}`);
    if (!towns.has(c.town_code)) problems.push(`${at}: town ${c.town_code} isn't in the boundaries`);
    else if (towns.get(c.town_code).name !== c.town_psgc) problems.push(`${at}: town ${c.town_code} is ${towns.get(c.town_code).name}, not ${c.town_psgc}`);
    const region = DOH_REGIONS[c.region];
    if (!region) problems.push(`${at}: ${JSON.stringify(c.region)} isn't one of DOH's regions`);
    else if (!String(c.town_code).startsWith(region.psgc)) problems.push(`${at}: town ${c.town_code} isn't in ${c.region} (PSGC ${region.psgc})`);
    if (!byTown.has(c.town_code)) byTown.set(c.town_code, []);
    byTown.get(c.town_code).push({ row, c });
  });

  const point = new Map();
  for (const [code, members] of byTown) {
    const town = towns.get(code);
    if (!town) continue;
    const regions = new Set(members.map((m) => m.c.region));
    if (regions.size > 1) problems.push(`town ${code}: its clinics are in ${[...regions].join(' and ')}`);
    const packaged = new Set(members.map((m) => `${m.c.lat},${m.c.lon}`));
    if (packaged.size > 1) problems.push(`town ${code}: the package gives its clinics ${packaged.size} points`);
    // Today's city-level pins for the town's clinics, each once.
    const pins = [...new Set(members.filter((m) => m.row.geo_precision === 'city').map((m) => `${m.row.lat},${m.row.lng}`))].map((key) => key.split(',').map(Number));
    let chosen = null;
    if (pins.length) {
      const centre = { lat: round(pins.reduce((s, [lat]) => s + lat, 0) / pins.length), lng: round(pins.reduce((s, [, lng]) => s + lng, 0) / pins.length) };
      if (insideTown(centre, town)) chosen = { ...centre, from: 'town-centre' };
    }
    chosen ??= { lat: round(Number(members[0].c.lat)), lng: round(Number(members[0].c.lon)), from: 'package' };
    if (!insideTown(chosen, town)) problems.push(`town ${code} (${town.name}): its point ${chosen.lat}, ${chosen.lng} (${chosen.from}) is outside it`);
    point.set(code, { ...chosen, pins: pins.length });
  }
  if (problems.length) throw new Error(`import-clinic-towns: ${problems.length} problem(s):\n${problems.slice(0, 50).join('\n')}`);

  const rows = live.map((row, i) => {
    const c = records[i];
    const p = point.get(c.town_code);
    return {
      row: row.source_row,
      name_check: nameCheck(row.name),
      town_code: c.town_code,
      psgc_name: c.town_psgc,
      lat: p.lat,
      lng: p.lng,
      point_from: p.from,
      region: c.region,
      region_code: DOH_REGIONS[c.region].code,
    };
  });
  const kinds = { 'town-centre': 0, package: 0, packageNoPin: 0, packagePinOutside: 0 };
  for (const p of point.values()) {
    kinds[p.from] += 1;
    if (p.from === 'package') kinds[p.pins ? 'packagePinOutside' : 'packageNoPin'] += 1;
  }
  return { rows, towns: point.size, kinds };
}

/** The file's text: a header, then one entry per line, so a refresh reads as a row-by-row diff. */
export function clinicTownsText(rows, inputs) {
  const head = {
    note: "Each clinic's town for the clinic map (V39, V40), by the list's source_row. Written by scripts/import-clinic-towns.mjs, which says where the data comes from; joined into the list by scripts/prepare-data.mjs. name_check is the first 12 hex digits of the sha256 of the clinic's normalised name.",
    sources: [
      "TB PH masterlist, Locations tab, 5 Dec 2026 (the v3.5 package's clinics.json): each clinic's PSGC town and DOH's region",
      'PSGC 3Q 2026 boundaries from NAMRIA and PSA, through OCHA COD-AB (CC BY-IGO): the towns, and the points marked "package"',
      'Clinic positions: OpenStreetMap contributors (Q8): the points marked "town-centre", today\'s city-level pins',
    ],
    inputs,
  };
  const lines = Object.entries(head).map(([key, value]) => ` ${JSON.stringify(key)}: ${JSON.stringify(value)},`);
  return `{\n${lines.join('\n')}\n "rows": [\n${rows.map((r) => `  ${JSON.stringify(r)}`).join(',\n')}\n ]\n}\n`;
}

function main() {
  const [clinicsPath, topoPath] = process.argv.slice(2);
  if (!clinicsPath || !topoPath) {
    console.error('usage: node scripts/import-clinic-towns.mjs <clinics.json> <towns.topo.json>');
    process.exit(2);
  }
  const bytes = (path) => readFileSync(path);
  const sha = (buffer) => createHash('sha256').update(buffer).digest('hex');
  const clinicsBytes = bytes(clinicsPath);
  const topoBytes = bytes(topoPath);
  const live = JSON.parse(readFileSync(join(root, 'data/tb-dots-facilities.json'), 'utf8')).facilities;
  const towns = decodeTowns(JSON.parse(topoBytes.toString('utf8')));
  let result;
  try {
    result = buildClinicTowns(live, JSON.parse(clinicsBytes.toString('utf8')), towns);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
  const { rows, kinds } = result;
  writeFileSync(OUT, clinicTownsText(rows, { 'clinics.json': sha(clinicsBytes), 'towns.topo.json': sha(topoBytes) }));
  const regions = new Map();
  for (const r of rows) regions.set(r.region, (regions.get(r.region) ?? 0) + 1);
  console.log(`import-clinic-towns: ${rows.length} rows in ${result.towns} towns → data/clinic-towns.json`);
  console.log(
    `import-clinic-towns: points: ${kinds['town-centre']} today's town centres; ${kinds.package} the package's (${kinds.packagePinOutside} where today's pin is outside the town, ${kinds.packageNoPin} with no city-level pin)`,
  );
  for (const [region, n] of [...regions].sort((a, b) => b[1] - a[1])) console.log(`import-clinic-towns:   ${region}: ${n}`);
}

if (isMain(import.meta.url)) main();
