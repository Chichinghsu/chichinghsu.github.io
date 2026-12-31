// Keep seed versions and draw order stable so archived answers stay comparable.
function xmur3(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return function () {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
}

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomFor(seed) {
  return mulberry32(xmur3(seed)());
}

// Match the offline slider generator's indicator order and latest-year rules.
export function sliderSchedule(puzzles, values, counties, indicators, count) {
  const schedule = new Map(puzzles.map(p => [p.date, p.rounds]));
  const latest = new Map();
  for (const row of values) {
    if (!counties.has(row.county) || !indicators.has(row.indicator)) continue;
    const rows = latest.get(row.indicator);
    if (!rows || row.year > rows[0].year) latest.set(row.indicator, [row]);
    else if (row.year === rows[0].year) rows.push(row);
  }
  const playable = [...latest.values()].filter(rows =>
    rows.length >= 18 && rows.some(r => r.value !== rows[0].value));

  return function roundsForDate(date) {
    if (schedule.has(date)) return schedule.get(date);
    const rng = randomFor(`slide:v1:${date}`);
    const used = new Set();
    const rounds = [];
    for (let tries = 0; tries < 5000 && rounds.length < count; tries++) {
      const rows = playable[Math.floor(rng() * playable.length)];
      if (!rows || used.has(rows)) continue;
      const candidates = rows.filter(r => !rounds.some(q => q.countyId === r.county));
      if (!candidates.length) continue;
      const row = candidates[Math.floor(rng() * candidates.length)];
      used.add(rows);
      rounds.push({ indicatorId: row.indicator, year: row.year, countyId: row.county });
    }
    if (rounds.length !== count) throw new Error('Insufficient slider data for ' + date);
    schedule.set(date, rounds);
    return rounds;
  };
}

function shuffle(items, rng) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

// Extend the consecutive archive in ten-day batches, with three tie days
// and no repeated matchup per batch. Only expose dates through today.
export function olderSchedule(puzzles, pool, parseDob, count) {
  const ids = pool.filter(p => !/PLACEHOLDER/i.test(p.name)).map(p => p.id);
  const birthdays = new Map();
  const ties = [];
  const sameDay = new Map();
  for (const p of pool) {
    const dob = parseDob(p.properties.birthday);
    birthdays.set(p.id, Date.UTC(Math.floor(dob / 10000), Math.floor(dob / 100) % 100 - 1, dob % 100));
  }
  for (const id of ids) {
    const dob = birthdays.get(id);
    if (!sameDay.has(dob)) sameDay.set(dob, []);
    for (const other of sameDay.get(dob)) ties.push([other, id]);
    sameDay.get(dob).push(id);
  }

  const start = Date.parse(puzzles[puzzles.length - 1].date) + 86400000;
  const authored = puzzles.length;
  const used = new Set();
  let tieDays;
  return function through(today) {
    const end = Date.parse(today);
    for (let i = puzzles.length - authored; start + i * 86400000 <= end; i++) {
      const date = new Date(start + i * 86400000).toISOString().slice(0, 10);
      const rng = randomFor(`older:v1:${date}`);
      if (i % 10 === 0) {
        used.clear();
        tieDays = shuffle([...Array(10).keys()], rng).slice(0, Math.min(3, ties.length));
      }
      const people = new Set();
      const pairs = [];
      function take(a, b) {
        if (a === b || people.has(a) || people.has(b)) return false;
        const key = [a, b].sort().join('|');
        if (used.has(key)) return false;
        used.add(key);
        people.add(a);
        people.add(b);
        pairs.push(rng() < 0.5 ? [a, b] : [b, a]);
        return true;
      }
      if (tieDays.includes(i % 10)) {
        for (const [a, b] of shuffle(ties.slice(), rng)) if (take(a, b)) break;
      }
      // Sample pairs directly instead of building a quadratic list in the browser.
      const pick = () => ids[Math.floor(rng() * ids.length)];
      for (let tries = 0; pairs.length < count && tries < 20000; tries++) {
        const a = pick(), b = pick();
        const gap = Math.abs(birthdays.get(a) - birthdays.get(b));
        if (!gap || (pairs.length < 4 && gap > 8 * 365.2425 * 86400000)) continue;
        take(a, b);
      }
      if (pairs.length !== count) throw new Error('Insufficient birthday data for ' + date);
      puzzles.push({ id: puzzles.length + 1, date, pairs: shuffle(pairs, rng) });
    }
  };
}
