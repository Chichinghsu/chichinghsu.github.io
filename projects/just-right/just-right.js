import { flashShare, populateSwitcher, scheduleRollover } from '../challenge.js';
import { createGame, normalize, puzzleLabel } from './game.js';
import { renderPage } from './view.js';

export function mountJustRight(config) {
  const game = createGame(config);
  const { picks } = config;
  const { storageKey, puzzle, puzzleDate, dailyTarget, format, valid, summarize, shareText } = game;
  renderPage(config);

  const $ = id => document.getElementById(id);
  const input = $('search');
  const suggestions = $('suggestions');
  const dialog = document.querySelector('dialog.report');
  const archive = $('archive');
  const daily = puzzle(location.search);
  const label = p => p.county + p.town;
  let places, targets, codes, target, staged;
  let practice = false;
  let composing = false;
  let dailyCodes = [];

  populateSwitcher($, config);

  function track(event, method) {
    if (!practice && daily.preview) return;
    window.gtag?.('event', event, {
      game:config.id, mode:practice ? 'practice' : 'daily',
      puzzle_number:practice ? undefined : daily.number,
      shared_link:!practice && daily.shared, method
    });
  }

  async function load(path) {
    const response = await fetch(path);
    if (!response.ok) throw new Error(path);
    return response.json();
  }

  function storageWarning() {
    $('warning').textContent = '無法儲存進度，重新整理後可能會遺失。';
  }

  function savedCodes(number) {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey(number)));
      return valid(saved, places) ? saved : [];
    } catch {
      storageWarning();
      return [];
    }
  }

  async function start() {
    const [data, list] = await Promise.all([load(config.dataset), load(config.targets)]);
    ({ places, targets } = game.prepare(data, list));
    document.querySelector('.source').href = data.url;
    if (!daily.preview) dailyCodes = savedCodes(daily.number);
    if (daily.shared) track(config.id + '_shared_open');
    $('loading').hidden = true;
    document.querySelector('article').hidden = false;
    dialog.append(document.querySelector('footer').cloneNode(true));
    round(false);
    scheduleRollover(updateToday);
    document.addEventListener('visibilitychange', updateToday);
  }

  function updateToday() {
    const now = puzzle('');
    $('rpToday').hidden = $('today').hidden = !practice && daily.number === now.number && daily.preview === now.preview;
    return true;
  }

  function round(isPractice) {
    practice = isPractice;
    codes = practice ? [] : dailyCodes;
    if (practice) {
      const choices = targets.filter(n => n !== target && n !== dailyTarget(targets, daily.number));
      target = choices[Math.floor(Math.random() * choices.length)];
    } else {
      target = dailyTarget(targets, daily.number);
    }
    $('number').textContent = practice ? '練習' : puzzleLabel(daily.number);
    $('date').textContent = practice ? '練習' :
      (daily.preview ? '預覽・不儲存進度' : '每日挑戰') + '　' + daily.date;
    $('feedback').textContent = '';
    $('manual').hidden = true;
    $('share').textContent = '分享結果';
    updateToday();
    resetPicker();
    render();
  }

  function currentScore() {
    return summarize(codes, places, target);
  }

  function render() {
    const summary = currentScore();
    const { total, diff, result, error } = summary;
    const { done } = summary;
    const board = document.querySelector('.board');
    board.classList.toggle('over', diff > 0);
    board.classList.toggle('perfect', done && !diff);
    $('target').textContent = format(target);
    $('total').textContent = format(total);
    $('bar').style.width = Math.min(100, total / target * 100) + '%';
    $('count').textContent = '已選 ' + codes.length + ' / ' + picks;
    $('gap').textContent = game.hint(summary);
    $('result').textContent = done ? result : '';
    $('error').textContent = done ? '誤差 ' + error : '';
    $('picker').hidden = done;
    $('review').hidden = !done;
    if (done) {
      $('rpTitle').textContent = config.title + ' ' + $('number').textContent;
      $('rpDate').textContent = $('date').textContent;
      if (codes.length < picks) $('rpDate').textContent += '・第 ' + codes.length + ' 選超標';
      $('rpTarget').textContent = format(target);
      $('rpTotal').textContent = format(total);
      $('counties').replaceChildren(...codes.map(code => {
        const county = normalize(places.get(code).county);
        const tag = document.createElement('span');
        // Keep the suffix where a city and county share a name.
        tag.textContent = /^(新竹|嘉義)/.test(county) ? county : county.slice(0, -1);
        return tag;
      }));
      dialog.dataset.direction = diff > 0 ? 'over' : diff < 0 ? 'under' : 'exact';
      dialog.showModal();
    }
    $('practice').hidden = practice && !done;
    const slots = Array.from({length:done ? codes.length : picks}, (_, i) => {
      const li = document.createElement('li');
      const p = places.get(codes[i]);
      if (p) {
        const name = document.createElement('span');
        const count = document.createElement('b');
        name.textContent = label(p);
        count.textContent = format(p.value) + ' ' + config.unit;
        li.append(name, count);
      }
      return li;
    });
    document.querySelector('ol').replaceChildren(...slots);
    return done;
  }

  function resetPicker() {
    input.value = '';
    search();
  }

  let active = -1;
  function closeList() {
    active = -1;
    input.removeAttribute('aria-activedescendant');
    input.setAttribute('aria-expanded', 'false');
    suggestions.hidden = true;
    $('noMatch').hidden = true;
  }

  function search() {
    closeList();
    staged = null;
    $('staged').hidden = true;
    suggestions.replaceChildren();
    const query = normalize(input.value);
    if (!query) return;
    for (const p of places.values()) {
      if (codes.includes(p.code)) continue;
      const short = p.county.slice(0,-1) + p.town;
      if (![label(p),short].some(name => normalize(name).includes(query))) continue;
      const option = document.createElement('button');
      option.textContent = label(p);
      option.id = 'town-' + p.code;
      option.tabIndex = -1;
      option.setAttribute('role','option');
      option.setAttribute('aria-selected','false');
      option.onclick = () => {
        staged = p.code;
        closeList();
        $('choice').textContent = label(p);
        $('staged').hidden = false;
        $('confirm').focus();
        $('confirm').scrollIntoView({block:'nearest'});
      };
      suggestions.append(option);
    }
    if (!suggestions.childElementCount) {
      $('noMatch').hidden = false;
      return;
    }
    suggestions.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    suggestions.scrollTop = 0;
    if (window.visualViewport && document.activeElement === input) {
      const bottom = input.getBoundingClientRect().bottom + 110;
      const visible = visualViewport.height + visualViewport.offsetTop;
      if (bottom > visible) window.scrollBy(0, bottom - visible);
    }
  }

  input.addEventListener('compositionstart', () => { composing = true; closeList(); });
  input.addEventListener('compositionend', () => { composing = false; search(); });
  input.oninput = () => { if (!composing) search(); };
  input.onclick = () => { if (!composing && suggestions.hidden) search(); };
  document.addEventListener('pointerdown', e => {
    if (e.target !== input && !suggestions.contains(e.target)) closeList();
  });
  input.onkeydown = e => {
    if (composing || e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Tab') return closeList();
    if (e.key === 'Escape' && !suggestions.hidden) {
      e.preventDefault();
      closeList();
      return;
    }
    if (!['Enter','ArrowDown','ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    if (suggestions.hidden) search();
    const options = suggestions.children;
    if (!options.length) return;
    if (e.key === 'Enter') {
      if (!e.repeat) options[Math.max(0,active)].click();
      return;
    }
    options[active]?.setAttribute('aria-selected','false');
    active = e.key === 'ArrowDown' ? Math.min(active + 1, options.length - 1)
      : active < 0 ? options.length - 1 : Math.max(0, active - 1);
    const option = options[active];
    option.setAttribute('aria-selected','true');
    input.setAttribute('aria-activedescendant', option.id);
    option.scrollIntoView({block:'nearest'});
  };
  $('confirm').onkeydown = e => { if (e.repeat) e.preventDefault(); };
  $('confirm').onclick = e => {
    if (!staged || !valid([...codes, staged], places)) return;
    codes.push(staged);
    if (!practice && !daily.preview) {
      try { localStorage.setItem(storageKey(daily.number), JSON.stringify(codes)); }
      catch { storageWarning(); }
    }
    if (codes.length === 1) track(config.id + '_start');
    resetPicker();
    const done = render();
    if (done) {
      track(config.id + '_complete');
      window.scrollTo(0,0);
    } else if (e.detail === 0) input.focus();
    else document.querySelector('.board').scrollIntoView({block:'nearest'});
  };
  $('review').onclick = () => dialog.showModal();
  $('rpArchive').onclick = () => {
    const list = $('archiveList');
    const today = puzzle('').number;
    list.replaceChildren();
    for (let number = today - 1; number >= 1; number--) {
      const row = document.createElement('a');
      row.href = '?p=' + number + '&from=archive';
      row.textContent = puzzleLabel(number) + '　' + puzzleDate(number);
      const status = document.createElement('span');
      const { count, done } = summarize(savedCodes(number), places, dailyTarget(targets, number));
      status.textContent = done ? '已完成' : count ? '進行中 ' + count + '/' + picks : '未挑戰';
      if (!practice && daily.number === number) {
        row.removeAttribute('href');
        status.textContent = '目前題目';
      }
      row.append(status);
      list.append(row);
    }
    if (!list.childElementCount) list.textContent = '還沒有以前的題目，明天再來吧！';
    archive.showModal();
    list.scrollTop = 0;
  };
  $('archiveClose').onclick = () => archive.close();
  archive.onclick = dialog.onclick = event => {
    const card = event.currentTarget;
    if (event.target !== card) return;
    const { left, right, top, bottom } = card.getBoundingClientRect();
    const { clientX: x, clientY: y } = event;
    if (x < left || x > right || y < top || y > bottom) card.close();
  };
  dialog.onclose = () => { if (!$('review').hidden && !dialog.open) $('review').focus(); };
  $('again').onclick = $('practice').onclick = () => {
    dialog.close();
    round(true);
    window.scrollTo(0,0);
  };
  $('rpToday').onclick = $('today').onclick = e => {
    const now = puzzle('');
    if (practice && now.number === daily.number && now.preview === daily.preview) {
      e.preventDefault();
      dialog.close();
      round(false);
    }
  };

  async function share() {
    const text = shareText(currentScore(), practice ? null : daily.number);
    $('feedback').textContent = '';
    $('manual').hidden = true;
    if (navigator.share) {
      try {
        await navigator.share({text});
        track('share','native');
        return;
      } catch (e) { if (e.name === 'AbortError') return; }
    }
    try {
      await navigator.clipboard.writeText(text);
      flashShare($('share'), '已複製！貼到 Threads 吧');
      track('share','copy');
    } catch {
      $('feedback').textContent = '請長按文字，手動複製';
      $('manual').value = text;
      $('manual').hidden = false;
      $('manual').select();
      track('share','manual_preview');
    }
  }

  $('share').onclick = share;
  $('retry').onclick = () => location.reload();
  start().catch(error => {
    console.error(error);
    $('loading').textContent = config.metric + '資料載入失敗，請再試一次。';
    $('retry').hidden = false;
  });
}
