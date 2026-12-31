import { prefectures, regions } from './names.mjs';

// Adapt the fixed map to mountCities. Each region is one progress row.
export function prefectureData(map) {
  const cities = regions.map(region => ({
    id: region.name,
    name: region.name,
    accent: region.color,
    count: prefectures.filter(p => p.region === region).length,
  }));
  const districts = prefectures.map(({ id, name, short, kana, romaji, region }) => {
    const shape = map[id];
    if (!shape?.path || !shape.label) throw Error('Missing map data for ' + name);
    const [lx, ly] = shape.label;
    return { id, name, short, city: region.name, en: kana + ' · ' + romaji, d: shape.path, lx, ly };
  });
  return { cities, districts };
}
