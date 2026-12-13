#!/usr/bin/env node
// Builds assets/data/land.json: the dotted map behind the home page's
// "places" steps. Each layer is a grid of cells in Web Mercator space, stored
// as a bitmap (1 = the cell centre is on land), so the browser only has to
// decode a few kilobytes.
//
// Land shapes come from Natural Earth (public domain), 1:50m land polygons:
//   curl -sSfLo /tmp/ne_50m_land.geojson \
//     https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_land.geojson
//   node script/land-dots.mjs /tmp/ne_50m_land.geojson
//
// Only needed again if the layers below change; the output is committed.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const [src, out = 'assets/data/land.json'] = process.argv.slice(2);
if (!src) {
  console.error('Usage: node script/land-dots.mjs <ne_50m_land.geojson> [out.json]');
  process.exit(1);
}

// Layers: a wide world grid and a finer one for the Europe close-up. Both
// cover more than the view they are drawn for, so the map fills the plot
// whatever its aspect ratio. `cell` is the grid step in Mercator degrees.
const LAYERS = {
  world: { lon: [-180, 180], lat: [-56, 76], cell: 1.5 },
  europe: { lon: [-30, 50], lat: [27, 66], cell: 0.4 },
};

const RAD = Math.PI / 180;
const mercY = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2)) / RAD;
const invMercY = (y) => (2 * Math.atan(Math.exp(y * RAD)) - Math.PI / 2) / RAD;

// Polygons as arrays of rings, each with a bounding box for a quick reject.
const geo = JSON.parse(readFileSync(src, 'utf8'));
const polys = [];
for (const f of geo.features) {
  const g = f.geometry;
  const list = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
  for (const rings of list) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of rings[0]) {
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    polys.push({ rings, box: [x0, y0, x1, y1] });
  }
}

// Even-odd ray casting across all rings, so holes (e.g. the Caspian) stay sea.
function inRings(rings, x, y) {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}
const isLand = (lon, lat) =>
  polys.some(({ rings, box }) => lon >= box[0] && lon <= box[2] && lat >= box[1] && lat <= box[3] && inRings(rings, lon, lat));

const result = { projection: 'mercator', source: 'Natural Earth 1:50m land (public domain)', layers: {} };
for (const [name, L] of Object.entries(LAYERS)) {
  const top = mercY(L.lat[1]);
  const bottom = mercY(L.lat[0]);
  const cols = Math.floor((L.lon[1] - L.lon[0]) / L.cell);
  const rows = Math.floor((top - bottom) / L.cell);
  const bytes = new Uint8Array(Math.ceil((cols * rows) / 8));
  let land = 0;
  for (let r = 0; r < rows; r++) {
    const lat = invMercY(top - (r + 0.5) * L.cell);
    for (let c = 0; c < cols; c++) {
      const lon = L.lon[0] + (c + 0.5) * L.cell;
      if (!isLand(lon, lat)) continue;
      const k = r * cols + c;
      bytes[k >> 3] |= 0x80 >> (k & 7);
      land++;
    }
  }
  const round = (v) => Math.round(v * 1e4) / 1e4;
  result.layers[name] = { x0: L.lon[0], y0: round(top), cell: L.cell, cols, rows, bits: Buffer.from(bytes).toString('base64') };
  console.log(`${name}: ${cols}×${rows} cells, ${land} on land`);
}

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(result) + '\n');
console.log(`Wrote ${out}`);
