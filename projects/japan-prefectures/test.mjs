// Run with node test.mjs after editing names or regenerating map.json.
import assert from 'node:assert/strict';
import map from './map.json' with { type: 'json' };
import { answers, normalize, prefectures, regions } from './names.mjs';

assert.equal(prefectures.length, 47);
assert.equal(Object.keys(map).length, 47);
assert.deepEqual(regions.map(r => prefectures.filter(p => p.region === r).length), [1,6,7,9,7,5,4,8]);

// Use the SVG's even-odd fill rule, including holes and offshore islands.
function contains({path, label:[x,y]}) {
  let inside = false;
  for (const ring of path.split('Z').slice(0,-1)) {
    const points = ring.slice(1).split(' ').map(p => p.split(',').map(Number));
    let [a,b] = points.at(-1);
    for (const [u,v] of points) {
      assert(u >= 0 && u <= 1000 && v >= 0 && v <= 1100);
      if ((b > y) !== (v > y) && x < (u-a)*(y-b)/(v-b)+a) inside = !inside;
      [a,b] = [u,v];
    }
  }
  return inside;
}

for (const {id,name,short,kana,romaji} of prefectures) {
  const katakana = kana.replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0)+96));
  for (const guess of [name, short, kana, katakana, romaji.toUpperCase()]) {
    assert.equal(answers.get(normalize(guess)), id, guess);
  }
  assert(contains(map[id]), name);
}
for (const [guess,id] of Object.entries({
  '広島県':34, '沖縄':47, '鹿児島県':46, '静岡':22, '徳島':36,
  'ＴＯＫＹＯ':13, 'Tōkyō-to':13, 'おおさかふ':27, 'ﾎｯｶｲﾄﾞｳ':1, 'Kyōto':26,
})) assert.equal(answers.get(normalize(guess)), id, guess);
for (const guess of ['東京府','北海道道','北海','京都縣','大坂','']) {
  assert(!answers.has(normalize(guess)), guess);
}
