// curl -fL https://www.geoboundaries.org/data/snapshots/64c2d8ecd0fe8481558ab931dbeeb8a5f74353ee79406e3b10576d22fb4e03ed/gbOpen/JPN/ADM1/geoBoundaries-JPN-ADM1.topojson -o /tmp/japan47.topojson
// node prep.mjs /tmp/japan47.topojson > map.json
// geoBoundaries gbOpen JPN-ADM1-85111906, CC BY 4.0. See page credits.
import { readFileSync } from 'node:fs';
import { prefectures } from './names.mjs';

const topology = JSON.parse(readFileSync(process.argv[2]));
const shapes = topology.objects.JPNADM1gbOpen.geometries;
if (shapes.length !== 47 || topology.transform) throw Error('Unexpected topology');

// Simplify each shared boundary once, keeping the same vertices on both sides.
function simplify(points, first, last, out) {
  const [x,y] = points[first], [u,v] = points[last];
  const dx = u-x, dy = v-y;
  let best = 0.006 ** 2, split;
  for (let i = first+1; i < last; i++) {
    const a = points[i][0]-x, b = points[i][1]-y;
    const t = Math.max(0, Math.min(1, (a*dx+b*dy)/(dx*dx+dy*dy || 1)));
    const distance = (a-t*dx)**2 + (b-t*dy)**2;
    if (distance > best) { best = distance; split = i; }
  }
  if (split) {
    simplify(points, first, split, out);
    simplify(points, split, last, out);
  } else out.push(points[last]);
}
const arcs = topology.arcs.map(points => {
  const out = [points[0]];
  simplify(points, 0, points.length-1, out);
  return out;
});

// Hand-placed text anchors in longitude/latitude, ordered by JIS code.
const anchors = [
  [142.6,43.5],[140.7,40.8],[141.4,39.6],[140.95,38.5],[140.4,39.7],[140.2,38.5],[140.2,37.4],
  [140.35,36.3],[139.85,36.7],[138.95,36.55],[139.35,35.98],[140.3,35.45],[139.48,35.69],[139.34,35.38],
  [138.9,37.45],[137.2,36.55],[136.9,37.23],[136.25,35.95],[138.55,35.6],[138.05,36.25],
  [137.05,35.9],[138.27,35.03],[137.17,35.03],[136.45,34.55],[136.12,35.18],[135.5,35.22],
  [135.52,34.69],[134.85,35],[135.87,34.32],[135.45,33.88],[133.85,35.4],[132.55,35.06],
  [133.85,34.9],[132.8,34.58],[131.5,34.2],[134.25,33.96],[134,34.25],[132.8,33.73],[133.53,33.6],
  [130.65,33.55],[130.1,33.26],[129.88,32.75],[130.8,32.64],[131.4,33.22],[131.35,32.14],
  [130.55,31.8],[127.9,26.5]
];
const round = x => Math.round(x*10)/10;
function project([lon,lat]) {
  // Put the southwestern islands in the empty sea northwest of Honshu.
  if (lat < 29 && lon < 132) return [round(30+(lon-122)*67), round(35+(29-lat)*81)];
  return [round((lon-128)*52), round((46-lat)*64)];
}
const map = {};
for (const {id,romaji} of prefectures) {
  const shape = shapes.find(s => Number(s.properties.shapeISO.slice(3)) === id);
  if (shape.properties.shapeName.toLowerCase() !== romaji) throw Error('Name mismatch: '+romaji);
  const polygons = shape.type === 'Polygon' ? [shape.arcs] : shape.arcs;
  let path = '';
  for (const polygon of polygons) {
    for (const ring of polygon) {
      const points = ring.flatMap(i => (i < 0 ? arcs[~i].toReversed() : arcs[i]).slice(1));
      if (points.length < 3 || (id === 13 && points[0][1] < 29)) continue;
      const xy = points.map(project).filter(([x,y],i,list) =>
        !i || x !== list[i-1][0] || y !== list[i-1][1]);
      const area = xy.reduce((sum,[x,y],i) => {
        const [a,b] = xy[(i+1)%xy.length];
        return sum + x*b-y*a;
      },0);
      if (Math.abs(area) >= 2) path += 'M'+xy.join(' ')+'Z';
    }
  }
  if (!path) throw Error(romaji);
  map[id] = {path, label:project(anchors[id-1])};
}
console.log(JSON.stringify(map));
