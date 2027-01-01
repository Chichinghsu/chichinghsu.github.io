// Engine for the 鄉鎮市區 map-filling challenge.
//
// The station quizzes (/projects/quiz/quiz.js) draw points; this one draws
// polygons, so it needs its own projection-free renderer — districts.json ships
// pre-projected SVG paths. Everything else deliberately mirrors quiz.js: the
// same layout, the same #rp* report card, the same 交卷 / 公布解答 flow, and the
// same quiz.css. Only the middle layer (dots -> paths) differs.
//
// The active city set is chosen on a pre-game picker and recorded in ?c=, and
// it drives everything downstream: the district filter, the viewBox fit, the
// type scale, the legend, the per-city score rows and the share text. Any
// combination of the six is playable, so nothing here may assume a fixed set —
// in particular the score is a percentage of whatever was selected, and the
// rank ladder is generic unless exactly one city is in play.

import { GAMES } from '/projects/quiz/quiz.js';
import { saveScore, setupLeaderboardOverlay } from '/projects/challenge.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs) => {
  const n = document.createElementNS(SVGNS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  return n;
};

// A short name for the chosen set, used in the heading and the share text so
// two different games don't post identical results: 六都 / 臺中+高雄 / 臺北.
const setLabel = (cfg, cities, all) => cities.length === all.length
  ? cfg.allLabel
  : cities.map(c => c.name).join('+');

// -------------------------------------------------------------------- picker
// Shared URLs open a round directly. 再玩一次 returns to the mode picker.
function showPicker(cfg, DATA, onStart) {
  const allCities = DATA.cities;
  const sixCities = allCities.slice(0, 6); // The original 六都
  const allCounties = allCities.slice(6); // All other counties (for 其他縣市 menu)
  const allCount = DATA.districts.length;

  document.body.innerHTML = `
<game-banner></game-banner>
<div class="picker-area">
<div class="overlay show">
  <div class="report pick-card">
    <h2>${cfg.shareTitle}</h2>
    <div class="rp-sub">請選擇遊戲模式</div>
    <div class="mode-picker">
      <button type="button" value="classic">經典模式
        <small>自由輸入鄉鎮市區名稱</small></button>
      <button type="button" value="hard">困難模式
        <small>答出地圖裡面亮起來的那個鄉鎮市區</small></button>
    </div>
  </div>
</div>

<div class="overlay" id="cityPicker">
  <div class="report pick-card">
    <button type="button" id="modeBack">← 重選模式</button>
    <h2 id="selectedMode" tabindex="-1"></h2>
    <div class="rp-sub">選擇想挑戰的縣市，可以複選</div>
    <div class="pick-list">
      <label class="pick-item" id="pickAllTaiwan">
        <input type="checkbox" value="__all__"/>
        <span class="sw" style="background:#888"></span>
        <span class="nm" style="font-weight:bold">全台 368</span>
        <span class="ct">${allCount} 區</span>
      </label>${sixCities.map(c => `
      <label class="pick-item">
        <input type="checkbox" value="${c.id}"${cfg.defaultCities.includes(c.id) ? ' checked' : ''}/>
        <span class="sw" style="background:${c.accent}"></span>
        <span class="nm">${c.name}</span>
        <span class="ct">${c.count} 區</span>
      </label>`).join('')}
      <button type="button" id="pickOtherBtn" class="pick-item pick-other-btn">
        <span class="nm">其他縣市</span>
        <span class="go">→</span>
      </button>
    </div>
    <div class="pick-total">共 <b id="pickTotal">0</b> 區</div>
    <div class="pick-quick">
      <button type="button" id="pickAll">全選</button>
      <button type="button" id="pickNone">清除</button>
      <button type="button" id="pickRandom">隨機一縣市</button>
    </div>
    <div class="rp-actions"><button id="pickStart" class="primary">開始挑戰</button></div>
  </div>
</div>

<div class="overlay" id="otherCitiesOverlay">
  <div class="report pick-card">
    <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px;">
      <button type="button" id="otherBack" style="background:none; border:none; cursor:pointer; padding:0; font-size:20px;">←</button>
      <h3 style="margin:0; flex:1; font-size:18px;">其他縣市</h3>
    </div>
    <div class="pick-list">
      ${allCities.map(c => `
      <label class="pick-item">
        <input type="checkbox" value="${c.id}"/>
        <span class="sw" style="background:${c.accent}"></span>
        <span class="nm">${c.name}</span>
        <span class="ct">${c.count} 區</span>
      </label>`).join('')}
    </div>
    <div class="pick-quick">
      <button type="button" id="otherAll">全選</button>
      <button type="button" id="otherNone">清除</button>
    </div>
    <div class="rp-actions"><button id="otherDone" class="primary">開始挑戰</button></div>
  </div>
</div>
</div>`;

  const modePicker = document.querySelector('.mode-picker');
  const modeOverlay = modePicker.closest('.overlay');
  const cityPicker = document.getElementById('cityPicker');
  const selectedMode = document.getElementById('selectedMode');
  let modeButton;
  modePicker.querySelectorAll('button').forEach(button => {
    button.addEventListener('click', () => {
      modeButton = button;
      selectedMode.textContent = button.value === 'hard' ? '困難模式' : '經典模式';
      modeOverlay.classList.remove('show');
      cityPicker.classList.add('show');
      cityPicker.scrollTop = 0;
      selectedMode.focus({ preventScroll: true });
    });
  });
  document.getElementById('modeBack').addEventListener('click', () => {
    cityPicker.classList.remove('show');
    modeOverlay.classList.add('show');
    modeButton.focus();
  });

  const allTaiwanBox = document.getElementById('pickAllTaiwan').querySelector('input');
  const mainPickerList = cityPicker.querySelector('.pick-list');
  const sixCityBoxes = mainPickerList ? [...mainPickerList.querySelectorAll(':scope > .pick-item:not(#pickAllTaiwan):not(.pick-other-btn) input')] : [];
  const otherCityBoxes = [...document.querySelectorAll('#otherCitiesOverlay .pick-item input')];
  const allCityBoxes = [...sixCityBoxes, ...otherCityBoxes];
  const startBtn = document.getElementById('pickStart');
  const totalEl = document.getElementById('pickTotal');
  const countOf = id => DATA.cities.find(c => c.id === id).count;
  const chosen = () => {
    if (allTaiwanBox.checked) return allCities.map(c => c.id);
    return allCityBoxes.filter(b => b.checked).map(b => b.value);
  };

  function startSelection(ids) {
    const hard = modeButton.value === 'hard';
    gtag('event', hard ? 'hard_city_selected' : 'city_selected', {
      cities: ids.join(','),
      city_count: ids.length
    });
    onStart(ids, hard);
  }

  function sync() {
    const isAllChecked = allTaiwanBox.checked;
    sixCityBoxes.forEach(b => {
      b.disabled = isAllChecked;
      b.parentElement.style.opacity = isAllChecked ? '0.5' : '1';
    });
    otherCityBoxes.forEach(b => {
      b.disabled = isAllChecked;
      b.parentElement.style.opacity = isAllChecked ? '0.5' : '1';
    });
    const ids = chosen();
    totalEl.textContent = ids.reduce((n, id) => n + countOf(id), 0);
    startBtn.disabled = !ids.length;
  }

  allTaiwanBox.addEventListener('change', () => {
    if (allTaiwanBox.checked) {
      allCityBoxes.forEach(b => b.checked = false);
    }
    sync();
  });

  allCityBoxes.forEach(b => {
    b.addEventListener('change', () => {
      if (b.checked) allTaiwanBox.checked = false;
      sync();
    });
  });

  document.getElementById('pickAll').addEventListener('click', () => {
    allTaiwanBox.checked = true;
    allCityBoxes.forEach(b => b.checked = false);
    sync();
  });
  document.getElementById('pickNone').addEventListener('click', () => {
    allTaiwanBox.checked = false;
    allCityBoxes.forEach(b => b.checked = false);
    sync();
  });
  // One random city, not a random subset: "臺南+桃園" is an arbitrary pairing,
  // whereas "you got 高雄" is a challenge.
  document.getElementById('pickRandom').addEventListener('click', () => {
    allTaiwanBox.checked = false;
    const pick = Math.floor(Math.random() * allCityBoxes.length);
    allCityBoxes.forEach((b, i) => { b.checked = i === pick; });
    sync();
    const ids = chosen();
    if (ids.length) {
      startSelection(ids);
    }
  });

  const otherOverlay = document.getElementById('otherCitiesOverlay');
  document.getElementById('pickOtherBtn').addEventListener('click', () => {
    allTaiwanBox.checked = false;
    sixCityBoxes.forEach(b => b.checked = false);
    otherCityBoxes.forEach(b => b.checked = false);
    sync();
    otherOverlay.classList.add('show');
  });
  document.getElementById('otherBack').addEventListener('click', () => {
    otherOverlay.classList.remove('show');
  });
  otherOverlay.addEventListener('click', e => {
    if (e.target === otherOverlay) otherOverlay.classList.remove('show');
  });
  document.getElementById('otherAll').addEventListener('click', () => {
    otherCityBoxes.forEach(b => { b.checked = true; });
    allTaiwanBox.checked = false;
    sync();
  });
  document.getElementById('otherNone').addEventListener('click', () => {
    otherCityBoxes.forEach(b => { b.checked = false; });
    sync();
  });
  document.getElementById('otherDone').addEventListener('click', () => {
    const ids = chosen();
    if (ids.length) {
      startSelection(ids);
    }
  });

  startBtn.addEventListener('click', () => {
    const ids = chosen();
    startSelection(ids);
  });
  sync();
}

// ---------------------------------------------------------------------- DOM
function buildLayout(cfg, label, hard) {
  const mode = cfg.singleMode ? '' : (hard ? '困難模式' : '經典模式');
  const related = GAMES.find(game => game.id === cfg.relatedGame);
  document.body.classList.toggle('hard', hard);
  document.body.innerHTML = `
<game-banner></game-banner>
<div class="topbar">
  <div class="brand">
    <h1>${label}${cfg.heading}${mode ? `<span class="heading-mode">（${mode}）</span>` : ''}</h1>
    <div class="switcher" id="switcher">更多挑戰：
      ${related ? `<a data-related="header" href="${related.path}" target="_blank" rel="noopener">${related.title} →</a>` : ''}
      <a href="https://apps.apple.com/ph/app/id6774146443" target="_blank" rel="nofollow noopener">日本車牌制霸 App (iOS) →</a>
    </div>
  </div>
  <div class="stats">
    ${hard ? `
    <span><b id="question"></b> / <span id="totalCount"></span></span>
    <span class="right">正確 <b id="foundCount"></b></span>
    <span class="wrong">錯誤 <b id="wrongCount"></b></span>
    <span>還剩 <b id="remaining"></b></span>` : `
    <span>解鎖 <b id="foundCount">0</b> / <span id="totalCount">0</span></span>
    <span class="pct"><b id="pctCount">0.0%</b></span>`}
    <span id="timerDisplay">計時 <b>00:00</b></span>
  </div>
</div>
<div class="progressWrap"><div class="progressBar" id="progressBar"></div></div>

<div class="main">
  <div class="mapArea" id="mapArea">
    <svg id="svg" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet">
      <g id="viewport">
        <g id="fillLayer"></g>
        <g id="labelsLayer"></g>
      </g>
    </svg>
    <div class="zoomctl">
      <button id="zoomIn" title="Zoom in">+</button>
      <button id="zoomOut" title="Zoom out">&minus;</button>
      <button id="zoomReset" title="Reset view">⤾</button>
    </div>
  </div>

  <div class="sidebar">
    ${hard ? '<label for="guessInput">請輸入地圖中亮起的鄉鎮市區名稱（後面不用加「鄉鎮市區」）</label>' : ''}
    <form id="guessForm" autocomplete="off">
      <input id="guessInput" type="text" aria-label="${cfg.unit || '鄉鎮市區'}名稱" placeholder="請輸入${cfg.unit || ' ...'}" />
      <button class="primary" type="submit">確定</button>
      ${hard ? '<button type="button" id="skipBtn">跳過</button>' : ''}
    </form>
    <div class="feedback" id="feedback" role="status"></div>
    <div class="hint">${hard ? '不確定的話可以先跳過，跳過的題目會最後會再出現。<br>如果答錯就錯了，只有一次機會。<br>放棄的話就按下方「交卷」，結算最後成績。' : cfg.hint + '<br>想不出來了就按「交卷」看成績單'}
      ${cfg.singleMode ? '' : `<br><a href="${location.pathname}">← 換其他縣市</a>`}</div>

    <div style="display:flex; gap:8px;">
      <button id="revealBtn" style="flex:1;">公布解答</button>
      <button id="submitBtn" class="primary" style="flex:1;">交卷</button>
    </div>

    <div class="legend" id="legend"></div>

    <div class="found-list" id="foundList">
      <h3>已找到的${cfg.unit || '區'}</h3>
      <div id="foundItems"></div>
    </div>

    <div class="footer-note">${cfg.footer}</div>
  </div>
</div>

<div class="overlay" id="reportOverlay">
  <div class="report" id="reportCard">
    <h2>${cfg.shareTitle}${mode ? `<br><span class="report-mode">${mode}</span>` : ''}</h2>
    <div class="rp-sub" id="rpDate"></div>
    ${hard ? '<div id="lastAnswer"></div>' : ''}
    <div class="rp-rank" id="rpRank">—</div>
    <div class="rp-quip" id="rpQuip"></div>
    <div class="rp-score" id="rpScore">0.0%</div>
    <div class="rp-time" id="rpTime"></div>
    <div class="rp-count" id="rpCount"></div>
    <div class="rp-bar"><i id="rpBar" style="width:0%"></i></div>
    <div class="rp-lines" id="rpLines"></div>
    <div class="rp-share"><span class="rp-tag">${cfg.hashtag} | ${cfg.brand}</span></div>
    <a class="rp-more" id="rpMore" href="#">看更多挑戰 →</a>
    <div class="rp-actions">
      <button id="rpReveal">公布解答</button>
      <button id="rpLeaderboard">我的戰績</button>
      <button id="rpRestart" class="primary">再玩一次</button>
    </div>
    <a class="rp-cta" href="https://www.threads.com/@jppro.tw" target="_blank" rel="nofollow noopener">
      <span class="rp-cta-main">👉 追蹤台灣大挑戰 Threads</span>
    </a>
    <p class="rp-donate">歡迎點<a href="https://buymeacoffee.com/jppro.tw" target="_blank" rel="nofollow noopener">這裡</a>贊助我，做更多無廣告的挑戰</p>
  </div>
</div>

<div class="overlay" id="leaderboard">
  <div class="report">
    <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:12px;">
      <h2 style="margin:0;">我的戰績${mode ? ' · ' + mode : ''}</h2>
      ${cfg.singleMode ? '' : `<button id="lbClose" style="background:none; border:none; font-size:20px; cursor:pointer; padding:0; color:#999;">✕</button>`}
    </div>
    <div id="lbList"></div>
  </div>
</div>

<div class="overlay" id="gamesOverlay">
  <div class="report games-card">
    <h2>更多挑戰</h2>
    <div class="rp-sub"></div>
    <div class="games-list">
      ${related ? `<a class="game-item" data-related="report" href="${related.path}" target="_blank" rel="noopener">
        <span class="sw" style="background:${related.accent}"></span>
        <span class="nm">${related.title}</span>
        <span class="go">→</span>
      </a>` : ''}
      <a class="game-item" href="https://cchsu.tw/projects/" target="_blank" rel="nofollow noopener">
        <span class="sw" style="background:#333"></span>
        <span class="nm">看所有挑戰</span>
        <span class="go">→</span>
      </a>
      <a class="game-item" href="https://apps.apple.com/ph/app/id6774146443" target="_blank" rel="nofollow noopener">
        <span class="sw" style="background:#333"></span>
        <span class="nm">日本車牌制霸 App (iOS)</span>
        <span class="go">→</span>
      </a>
    </div>
    <div class="rp-actions"><button id="gamesClose" class="primary">關閉</button></div>
  </div>
</div>`;

  if (!cfg.analyticsCity) document.querySelectorAll('[data-related]').forEach(link => {
    link.addEventListener('click', () => window.gtag?.('event', 'challenge_click', {
      game_id: cfg.id, destination_game: related.id, link_location: link.dataset.related,
    }));
  });

  const gamesOverlay = document.getElementById('gamesOverlay');
  document.getElementById('rpMore').addEventListener('click', e => {
    e.preventDefault();
    gamesOverlay.classList.add('show');
  });
  document.getElementById('gamesClose').addEventListener('click', () => gamesOverlay.classList.remove('show'));
  gamesOverlay.addEventListener('click', e => {
    if (e.target === gamesOverlay) gamesOverlay.classList.remove('show');
  });

  const me = GAMES.find(g => g.id === cfg.id);
  if (me) document.documentElement.style.setProperty('--accent', me.accent);
  if (cfg.label) {
    document.documentElement.style.setProperty('--lbl-zh', cfg.label.zh + 'px');
    document.documentElement.style.setProperty('--lbl-en', cfg.label.en + 'px');
  }
}

// -------------------------------------------------------------------- mount
export async function mountCities(cfg) {
  let DATA;
  try {
    const response = await fetch(cfg.data);
    if (!response.ok) throw Error('Map request failed: ' + response.status);
    const raw = await response.json();
    DATA = cfg.prepareData ? cfg.prepareData(raw) : raw;
  } catch (error) {
    console.error(error);
    document.body.innerHTML = '<p role="alert">地圖載入失敗，<a href="">重新載入</a></p>';
    return;
  }

  function start(ids, { push = false, hard = false } = {}) {
    // Filter DATA.cities rather than map the ids, so the legend and report card
    // always read north-to-south regardless of what order they were ticked in.
    const cities = DATA.cities.filter(c => ids.includes(c.id));
    if (push) history.replaceState(null, '', '?c=' + cities.map(c => c.id).join(',') + (hard ? '&mode=hard' : ''));
    const label = setLabel(cfg, cities, DATA.cities);
    buildLayout(cfg, label, hard);
    run(cfg, DATA, cities, label, hard);
  }

  if (cfg.singleMode) return start(DATA.cities.map(c => c.id));

  // ?c= skips the picker entirely — that's what makes a shared result replayable.
  const wanted = new URLSearchParams(location.search).get('c');
  if (wanted) {
    const ids = wanted.split(',').map(s => s.trim());
    const known = DATA.cities.filter(c => ids.includes(c.id)).map(c => c.id);
    start(known.length ? known : cfg.defaultCities, { hard: new URLSearchParams(location.search).get('mode') === 'hard' });
    return;
  }
  showPicker(cfg, DATA, (ids, hard) => start(ids, { push: true, hard }));
}

function fitDistricts(districts) {
  // ---- viewBox frame: the bbox of what's actually in play, plus a margin ----
  const bb = districts.reduce((a, d) => [
    Math.min(a[0], d.bbox[0]), Math.min(a[1], d.bbox[1]),
    Math.max(a[2], d.bbox[2]), Math.max(a[3], d.bbox[3]),
  ], [Infinity, Infinity, -Infinity, -Infinity]);
  const PAD = Math.max(bb[2] - bb[0], bb[3] - bb[1]) * 0.04;
  const HOME = { x: bb[0] - PAD, y: bb[1] - PAD, w: bb[2] - bb[0] + PAD * 2, h: bb[3] - bb[1] + PAD * 2 };

  // Type and border widths are anchored to the DISTRICTS, not the frame.
  // Frame width runs 191 units (臺北 alone) to 1809 (六都) — a 9x spread — but
  // 永和 is the same 16 units across either way. Sizing off the frame meant a
  // 六都 board drew 永和 with a label wider than the district and a border
  // thicker than it, i.e. it broke exactly where the map is densest. The median
  // minor-axis is stable (48-75) across every city combination, so use that.
  const minorAxis = d => Math.min(d.bbox[2] - d.bbox[0], d.bbox[3] - d.bbox[1]);
  const REF = [...districts].map(minorAxis).sort((a, b) => a - b)[districts.length >> 1];
  // Ratios chosen to reproduce the previous 雙北 rendering to within a hair.
  const clamp = (lo, v, hi) => Math.max(lo, Math.min(hi, v));
  return {
    home: HOME,
    stroke: REF * 0.05,
    fontFor: d => clamp(REF * 0.105, minorAxis(d) * 0.34, REF * 0.30),
  };
}

function run(cfg, DATA, cities, label, hard) {
  const cityIds = new Set(cities.map(c => c.id));
  const cityById = Object.fromEntries(cities.map(c => [c.id, c]));

  const districts = DATA.districts.filter(d => cityIds.has(d.city));
  const byId = Object.fromEntries(districts.map(d => [d.id, d]));
  const TOTAL = districts.length;

  // Each city combination gets its own 戰績 bucket — a partial run isn't
  // comparable to the full 368, and mixing them together wouldn't mean anything.
  // The full set keeps the plain cfg.id so leaderboards saved before this existed
  // still show up.
  const baseId = cities.length === DATA.cities.length
    ? cfg.id
    : `${cfg.id}:${cities.map(c => c.id).sort().join(',')}`;

  const gameId = hard ? baseId + ':hard' : baseId;

  // ---- timer ----
  let startTime = null;
  let timerInterval = null;
  let elapsedSeconds = 0;
  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
  };
  const updateTimer = () => {
    elapsedSeconds = Math.floor((Date.now() - startTime) / 1000);
    document.querySelector('#timerDisplay b').textContent = formatTime(elapsedSeconds);
  };
  const trackRound = (event, details = {}) => window.gtag?.('event', event, {
    game_id: cfg.id,
    game_mode: hard ? 'hard' : 'classic',
    districts_total: TOTAL,
    ...details,
  });
  const startTimer = () => {
    if (startTime) return;
    startTime = Date.now();
    timerInterval = setInterval(updateTimer, 100);
    if (cfg.analyticsCity) {
      window.gtag?.('event', 'city_selected', { cities: cfg.analyticsCity });
    } else {
      trackRound('game_start');
    }
  };
  const stopTimer = () => {
    if (!timerInterval) return;
    clearInterval(timerInterval);
    updateTimer();
  };

  const { home: HOME, stroke: STROKE, fontFor } = cfg.map || fitDistricts(districts);

  // ---- normalization / matching ----
  // 臺 and 台 are interchangeable. Suffixes (區/市/鎮/鄉) are preserved because
  // d.short already provides the suffix-less version. This prevents false matches
  // like "鹿港鎮" matching "鹿港區".
  function norm(str) {
    if (cfg.normalize) return cfg.normalize(str);
    return str.toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/臺/g, '台')
      .replace(/[^a-z0-9\u4e00-\u9fff]/g, '')
  }
  // A guess maps to a LIST of ids: 中正/中山/信義 repeat across 縣市, so once
  // more cities are added one typed name should unlock all of them.
  const aliasMap = Object.create(null);
  function addAlias(alias, id) {
    const n = norm(alias);
    if (!n || !byId[id]) return;
    (aliasMap[n] ||= []).push(id);
    aliasMap[n] = [...new Set(aliasMap[n])];
  }
  // Fixed maps supply their own complete list of accepted names.
  if (!cfg.singleMode) districts.forEach(d => {
    const city = cityById[d.city].name;
    addAlias(d.name, d.id);
    addAlias(d.short, d.id);
    addAlias(d.en, d.id);
    // Both 臺中市東區 and 臺中東區: 東/南/北區 exist in two 都 each and 大安區
    // in two, so the qualified form is the only way to claim just one — and
    // nobody types the 市. norm() strips the trailing 區, not an internal 市.
    addAlias(city + d.name, d.id);
    addAlias(city.replace(/[市縣]$/, '') + d.name, d.id);
  });
  Object.entries(cfg.aliases || {}).forEach(([k, v]) => {
    (Array.isArray(v) ? v : [v]).forEach(id => addAlias(k, id));
  });

  // ---- draw ----
  const fillLayer = document.getElementById('fillLayer');
  const labelsLayer = document.getElementById('labelsLayer');
  if (cfg.map?.divider) {
    fillLayer.before(el('path', {
      d: cfg.map.divider, fill: 'none', stroke: '#b6bec9',
      'stroke-width': 2, 'stroke-dasharray': '9 7',
    }));
  }
  const pathEls = {};
  districts.forEach(d => {
    // Unsolved districts are tinted towards their city's accent — barely
    // saturated, but enough that the 臺北 / 新北 split reads on a blank board
    // without drawing a boundary. (A true union outline would need real polygon
    // geometry; per-district strokes just thicken every internal border.)
    // Fill goes through style, not the `fill` attribute: .dist in cities.css
    // sets a fill, and a stylesheet rule always beats a presentation attribute.
    const p = el('path', { d: d.d, class: 'dist', 'stroke-width': STROKE });
    p.style.fill = `color-mix(in srgb, ${cityById[d.city].accent} 12%, #dfe3e9)`;
    fillLayer.appendChild(p);
    pathEls[d.id] = p;
  });

  function drawLabel(d, { muted = false } = {}) {
    const size = fontFor(d);
    // Dark ink with a white halo: labels sit on top of the white district
    // borders, so light-on-light was disappearing exactly where the outlines run.
    const zh = el('text', {
      x: d.lx, y: d.ly + size * 0.34, 'text-anchor': 'middle', class: 'dist-label',
      'font-size': size, 'stroke-width': size * 0.22,
    });
    if (muted) zh.setAttribute('fill', '#6c7480');
    zh.textContent = d.short;
    labelsLayer.appendChild(zh);
  }

  // ---- reveal ----
  const found = new Set();
  function revealDistrict(id, { isGuess = false } = {}) {
    const d = byId[id];
    if (!d) return false;
    if (found.has(id)) return null; // already found
    found.add(id);
    const p = pathEls[id];
    p.setAttribute('class', 'dist found pop-anim');
    p.style.fill = hard ? 'var(--good)' : cityById[d.city].accent;
    drawLabel(d);
    updateStats();
    addFoundListItem(d, isGuess);
    return true;
  }

  // Protect an unfinished round on Back, reload, and tab close.
  function warnBeforeLeaving(event) {
    event.preventDefault();
    event.returnValue = true;
  }
  if (!cfg.singleMode) window.addEventListener('beforeunload', warnBeforeLeaving);

  let submitted = false;
  let finalScore = null; // frozen at 交卷 or 公布解答, whichever comes first
  let scoreSaved = false; // prevent duplicate score entries

  function endGame(reason = 'submitted') {
    if (submitted) return;
    submitted = true;
    window.removeEventListener('beforeunload', warnBeforeLeaving);
    stopTimer();
    if (hard) {
      skip.disabled = true;
      if (queue.length) pathEls[queue[0]].classList.remove('target');
      vb = { ...HOME };
      applyVB();
      updateStats();
      saveResult();
    }
    const score = Math.round(finalScore.count / TOTAL * 1000) / 10;
    if (cfg.analyticsCity) {
      window.gtag?.('event', 'game_complete', { cities_played: cfg.analyticsCity, score });
    } else {
      trackRound(hard ? 'hard_game_complete' : 'game_complete', {
        cities_played: [...cityIds].join(','),
        score,
        districts_found: finalScore.count,
        time_seconds: elapsedSeconds,
        completion_type: reason,
        ...(hard ? {
          districts_incorrect: wrong.size,
          districts_unanswered: queue.length,
          skip_count: skips,
        } : {}),
      });
    }
    input.disabled = true;
    input.placeholder = '已交卷';
    form.querySelector('button[type=submit]').disabled = true;
    document.getElementById('submitBtn').textContent = '看成績單';
    feedback.textContent = '已交卷 — 成績已結算';
    feedback.className = 'feedback ok';
  }

  // 公布解答 fills the map in, so the score has to be frozen *before* that —
  // otherwise 交卷 afterwards reads the revealed districts back as 100%.
  function revealAllRemaining() {
    if (!finalScore) finalScore = snapshotScore();
    endGame('revealed');
    if (cfg.singleMode) {
      saveResult();
      document.getElementById('revealBtn').disabled = true;
      document.querySelector('.found-list h3').textContent = '全部' + cfg.unit + '（灰色為未答出）';
      document.getElementById('zoomReset').click();
    }
    districts.forEach(d => {
      if (found.has(d.id) || wrong.has(d.id)) return;
      found.add(d.id);
      pathEls[d.id].setAttribute('class', 'dist revealed');
      pathEls[d.id].style.fill = '#c7ccd4';
      drawLabel(d, { muted: true });
      addFoundListItem(d, false, true);
    });
    updateStats();
  }

  function snapshotScore() {
    return {
      count: found.size,
      perCity: Object.fromEntries(cities.map(c =>
        [c.id, districts.filter(d => d.city === c.id && found.has(d.id)).length])),
    };
  }

  // Once the score is frozen the counters keep showing it, so the header never
  // contradicts the report card.
  function updateStats() {
    const count = finalScore ? finalScore.count : found.size;
    document.getElementById('foundCount').textContent = count;
    document.getElementById('totalCount').textContent = TOTAL;
    if (hard) {
      const active = submitted || !queue.length ? 0 : 1;
      document.getElementById('question').textContent = count + wrong.size + active;
      document.getElementById('wrongCount').textContent = wrong.size;
      document.getElementById('remaining').textContent = queue.length - active;
      const bar = document.getElementById('progressBar');
      bar.style.setProperty('--correct', count / TOTAL * 100 + '%');
      bar.style.setProperty('--answered', (count + wrong.size) / TOTAL * 100 + '%');
      bar.style.setProperty('--current', (count + wrong.size + active) / TOTAL * 100 + '%');
      updateLegendProgress();
      return;
    }
    const pct = (count / TOTAL * 100).toFixed(1);
    document.getElementById('pctCount').textContent = pct + '%';
    document.getElementById('progressBar').style.width = pct + '%';
    updateLegendProgress();
  }

  const foundItemsEl = document.getElementById('foundItems');
  function addFoundListItem(d, isGuess, isReveal = false) {
    const c = cityById[d.city];
    const row = document.createElement('div');
    row.className = 'found-item' + (isReveal ? ' reveal' : '');
    row.innerHTML = '<span class="fi-name"><span class="line-badge" style="background:' + c.accent +
      '">' + c.name.slice(0, 1) + '</span>' + d.name + '</span><span class="zh">' + d.en + '</span>';
    foundItemsEl.prepend(row);
  }

  // ---- form handling ----
  const form = document.getElementById('guessForm');
  const input = document.getElementById('guessInput');
  const feedback = document.getElementById('feedback');
  const skip = document.getElementById('skipBtn');
  const wrong = new Set();
  const queue = hard ? districts.map(d => d.id) : [];
  let skips = 0;

  function showTarget() {
    const id = queue[0];
    const path = pathEls[id];
    fillLayer.appendChild(path);
    path.classList.add('target');
    const [left, top, right, bottom] = byId[id].bbox;
    const scale = Math.min(1, 4 * Math.max((right - left) / HOME.w, (bottom - top) / HOME.h));
    const w = HOME.w * scale, h = HOME.h * scale;
    // Keep edge districts centered too, even when the frame extends past HOME.
    vb = { x: (left + right - w) / 2, y: (top + bottom - h) / 2, w, h };
    applyVB();
    skip.disabled = queue.length < 2;
    input.readOnly = false;
    updateStats();
  }

  function answerTarget(ids) {
    const id = queue.shift();
    const d = byId[id];
    const correct = ids?.includes(id);
    if (correct) {
      revealDistrict(id, { isGuess: true });
    } else {
      wrong.add(id);
      pathEls[id].setAttribute('class', 'dist incorrect');
      drawLabel(d);
    }
    input.value = '';
    feedback.className = 'feedback ' + (correct ? 'ok' : 'no');
    feedback.textContent = (correct ? '✓ 正確！' : '✗ 錯誤，答案是') + cityById[d.city].name + d.name;
    if (!queue.length) {
      finalScore = snapshotScore();
      const last = document.getElementById('lastAnswer');
      last.className = feedback.className;
      last.textContent = '最後一題 ' + feedback.textContent;
      endGame('completed');
      showReport();
    } else {
      showTarget();
    }
    if (!submitted) input.focus();
  }

  if (hard) {
    skip.addEventListener('click', () => {
      pathEls[queue[0]].classList.remove('target');
      queue.push(queue.shift());
      skips++;
      input.value = '';
      feedback.textContent = '已跳過，稍後再答';
      feedback.className = 'feedback';
      showTarget();
      input.focus();
    });
  } else {
    input.addEventListener('input', startTimer);
  }
  const answerName = d => cfg.singleMode ? d.name : cityById[d.city].name + d.name;
  let composing = false;
  input.addEventListener('compositionstart', () => { composing = true; });
  input.addEventListener('compositionend', () => { composing = false; });
  form.addEventListener('submit', e => {
    e.preventDefault();
    if (submitted || composing) return;
    const raw = input.value.trim();
    if (!raw) return;
    const ids = aliasMap[norm(raw)];
    if (hard) return answerTarget(ids);
    if (!ids || !ids.length) {
      feedback.textContent = '"' + raw + '" — 沒有這個 QQ';
      feedback.className = 'feedback no';
      input.select();
      return;
    }
    const newly = [];
    ids.forEach(id => { if (revealDistrict(id, { isGuess: true }) === true) newly.push(byId[id]); });
    if (newly.length) {
      feedback.textContent = '✓ ' + newly.map(answerName).join('  +  ');
      feedback.className = 'feedback ok';
      input.value = '';
      if (found.size >= TOTAL && !submitted) {
        finalScore = snapshotScore();
        endGame('completed');
        showReport();
        return;
      }
    } else {
      feedback.textContent = '已解鎖: ' +
        ids.map(id => answerName(byId[id])).join(', ');
      feedback.className = 'feedback no';
    }
    input.focus();
  });

  document.getElementById('revealBtn').addEventListener('click', () => {
    if (confirm(`公布所有還沒解鎖的${cfg.unit || '鄉鎮市區'}？成績會以目前的進度結算，之後不能再作答。`)) revealAllRemaining();
  });

  // ---- 交卷 / report card ----
  // Ranks are checked top-down; the first threshold the score clears wins.
  // cfg.ranks is a generic percentage ladder, because an arbitrary combination
  // of 都 can't have a themed one. A single city can, and single-city is the
  // common case, so it gets its own set when one is supplied. Use generic ladder
  // if any counties from 其他縣市 (outside the six cities) are selected.
  const sixCitiesIds = new Set(DATA.cities.slice(0, 6).map(c => c.id));
  const hasCountiesOutsideSix = cities.some(c => !sixCitiesIds.has(c.id));
  const ranks = (cities.length === DATA.cities.length && cfg.rankSets?.['__all__'])
    ? cfg.rankSets['__all__']
    : ((cities.length === 1 && !hasCountiesOutsideSix && cfg.rankSets?.[cities[0].id]) || cfg.ranks);
  const rankFor = pct => ranks.find(r => pct >= r.min) || ranks[ranks.length - 1];
  const overlay = document.getElementById('reportOverlay');
  function showReport() {
    if (!finalScore) finalScore = snapshotScore();
    const pctNum = finalScore.count / TOTAL * 100;
    const rank = rankFor(pctNum);
    const dt = new Date();
    document.getElementById('rpDate').textContent =
      dt.getFullYear() + '.' + String(dt.getMonth() + 1).padStart(2, '0') + '.' + String(dt.getDate()).padStart(2, '0') +
      (label ? ' · ' + label : '');
    document.getElementById('rpRank').textContent = rank.title;
    document.getElementById('rpQuip').textContent = rank.quip;
    document.getElementById('rpScore').textContent = pctNum.toFixed(1) + '%';
    document.getElementById('rpTime').textContent = '耗時 ' + formatTime(elapsedSeconds);
    document.getElementById('rpCount').textContent = finalScore.count + ' / ' + TOTAL + ' ' + (cfg.unit || '區');
    document.getElementById('rpBar').style.width = Math.max(pctNum, 0.8) + '%';
    document.getElementById('rpLines').innerHTML = cities.map(c => {
      const f = finalScore.perCity[c.id] || 0;
      return '<div class="rp-line"><span class="sw" style="background:' + c.accent + '"></span>' +
        c.name + '<span class="v">' + f + '/' + c.count + '</span></div>';
    }).join('');
    if (hard) {
      document.getElementById('rpScore').textContent = '正確率 ' + pctNum.toFixed(1) + '%';
      document.getElementById('rpCount').textContent =
        `正確 ${finalScore.count}　錯誤 ${wrong.size}　未作答 ${queue.length}`;
    }
    saveResult();
    overlay.classList.add('show');
  }

  function saveResult() {
    if (!scoreSaved) {
      saveScore(gameId, { count: finalScore.count, total: TOTAL, time: elapsedSeconds });
      scoreSaved = true;
    }
  }

  document.getElementById('submitBtn').addEventListener('click', () => {
    if (!submitted && !confirm('確定交卷？交卷後就不能再作答了。')) return;
    if (!finalScore) finalScore = snapshotScore();
    endGame();
    showReport();
  });
  document.getElementById('rpRestart').addEventListener('click', () => location.assign(location.pathname));
  document.getElementById('rpReveal').addEventListener('click', () => {
    overlay.classList.remove('show');
    revealAllRemaining();
  });
  const leaderboardEl = document.getElementById('leaderboard');
  document.getElementById('rpLeaderboard').addEventListener('click', () => {
    const $ = id => document.getElementById(id);
    setupLeaderboardOverlay($, gameId);
    leaderboardEl.classList.add('show');
  });
  document.getElementById('lbClose')?.addEventListener('click', () => leaderboardEl.classList.remove('show'));
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.classList.remove('show'); });
  leaderboardEl.addEventListener('click', e => { if (e.target === leaderboardEl) leaderboardEl.classList.remove('show'); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') {
    if (leaderboardEl.classList.contains('show')) leaderboardEl.classList.remove('show');
    else if (overlay.classList.contains('show')) overlay.classList.remove('show');
  }});

  // ---- legend: one row per city in play ----
  const legendEl = document.getElementById('legend');
  const legendProgEls = {};
  cities.forEach(c => {
    const row = document.createElement('div');
    row.className = 'legend-row';
    row.innerHTML = '<span class="swatch" style="background:' + c.accent + '"></span><b>' +
      c.name + '</b><span class="legend-prog"></span>';
    legendEl.appendChild(row);
    legendProgEls[c.id] = row.querySelector('.legend-prog');
  });
  function updateLegendProgress() {
    cities.forEach(c => {
      const f = finalScore
        ? (finalScore.perCity[c.id] || 0)
        : districts.filter(d => d.city === c.id && found.has(d.id)).length;
      legendProgEls[c.id].textContent = f + '/' + c.count + ' · ' + (f / c.count * 100).toFixed(0) + '%';
    });
  }

  // ---- viewBox / pan & zoom (same interaction model as quiz.js) ----
  const svg = document.getElementById('svg');
  let vb = { ...HOME };
  const applyVB = () => svg.setAttribute('viewBox', vb.x + ' ' + vb.y + ' ' + vb.w + ' ' + vb.h);
  applyVB();

  const mapArea = document.getElementById('mapArea');
  let isPanning = false, start = { x: 0, y: 0 }, startVB = null;
  const pointers = new Map();
  let pinch = null;
  function pinchState() {
    const pts = [...pointers.values()];
    const dx = pts[0].x - pts[1].x, dy = pts[0].y - pts[1].y;
    return { dist: Math.hypot(dx, dy), cx: (pts[0].x + pts[1].x) / 2, cy: (pts[0].y + pts[1].y) / 2 };
  }
  mapArea.addEventListener('pointerdown', e => {
    // The zoom buttons live inside mapArea; capturing the pointer here would
    // retarget the click and they'd never fire.
    if (e.target.closest('.zoomctl')) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    mapArea.setPointerCapture(e.pointerId);
    if (pointers.size === 1) {
      isPanning = true; start = { x: e.clientX, y: e.clientY }; startVB = { ...vb };
    } else if (pointers.size === 2) {
      isPanning = false;
      pinch = pinchState();
    }
  });
  mapArea.addEventListener('pointermove', e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const rect = mapArea.getBoundingClientRect();
    if (pointers.size >= 2 && pinch) {
      const now = pinchState();
      if (now.dist > 0) {
        const cx = vb.x + (now.cx - rect.left) / rect.width * vb.w;
        const cy = vb.y + (now.cy - rect.top) / rect.height * vb.h;
        zoomAt(pinch.dist / now.dist, cx, cy);
      }
      pinch = now;
      return;
    }
    if (!isPanning) return;
    vb.x = startVB.x - (e.clientX - start.x) * (vb.w / rect.width);
    vb.y = startVB.y - (e.clientY - start.y) * (vb.h / rect.height);
    applyVB();
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => {
    mapArea.addEventListener(ev, e => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (pointers.size === 1) {
        const p = [...pointers.values()][0];
        isPanning = true; start = { x: p.x, y: p.y }; startVB = { ...vb };
      } else if (pointers.size === 0) {
        isPanning = false;
      }
    });
  });
  function zoomAt(factor, cx, cy) {
    const nw = Math.max(HOME.w * 0.06, Math.min(HOME.w * 2.2, vb.w * factor));
    const nh = nw * (vb.h / vb.w);
    const relX = (cx - vb.x) / vb.w, relY = (cy - vb.y) / vb.h;
    vb.x = cx - relX * nw; vb.y = cy - relY * nh;
    vb.w = nw; vb.h = nh;
    applyVB();
  }
  mapArea.addEventListener('wheel', e => {
    e.preventDefault();
    const rect = mapArea.getBoundingClientRect();
    const cx = vb.x + (e.clientX - rect.left) / rect.width * vb.w;
    const cy = vb.y + (e.clientY - rect.top) / rect.height * vb.h;
    zoomAt(e.deltaY > 0 ? 1.12 : 0.89, cx, cy);
  }, { passive: false });
  document.getElementById('zoomIn').addEventListener('click', () => zoomAt(0.8, vb.x + vb.w / 2, vb.y + vb.h / 2));
  document.getElementById('zoomOut').addEventListener('click', () => zoomAt(1.25, vb.x + vb.w / 2, vb.y + vb.h / 2));
  document.getElementById('zoomReset').addEventListener('click', () => { vb = { ...HOME }; applyVB(); });

  if (hard) {
    for (let i = queue.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [queue[i], queue[j]] = [queue[j], queue[i]];
    }
    showTarget();
    startTimer();
  } else {
    updateStats();
  }
  if (!cfg.singleMode || matchMedia('(pointer:fine)').matches) input.focus({ preventScroll: true });
}
