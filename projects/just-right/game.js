import { taipeiToday, daysBetween } from '../challenge.js';

export const normalize = text => text.replace(/臺/g, '台').replace(/\s/g, '');
export const puzzleLabel = number => '#' + String(number).padStart(3, '0');

export function createGame(config) {
  const { launchDate, metric, unit, field, decimals, picks, targetSlot = day => day } = config;
  const storageKey = number => config.id + ':' + config.version + ':' + number;
  const scale = 10 ** decimals;
  const formatter = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals, maximumFractionDigits: decimals
  });
  const format = value => formatter.format(value / scale);

  // Convert once on input. All totals, comparisons and differences use integer units.
  function toUnits(value) {
    const units = Math.round(value * scale);
    if (!Number.isSafeInteger(units) || units <= 0 || units / scale !== value) {
      throw new Error('Invalid ' + field + ' value or precision');
    }
    return units;
  }

  function prepare(data, list) {
    if (!data.month || data.month !== list.dataset || data.townships.length !== 368 ||
        (config.targetCount && list.targets.length !== config.targetCount)) {
      throw new Error('資料不完整');
    }
    const places = new Map();
    for (const p of [...data.townships].sort((a,b) => a.code.localeCompare(b.code))) {
      places.set(p.code, { ...p, value: toUnits(p[field]) });
    }
    const targets = list.targets.map(toUnits);
    if (places.size !== data.townships.length || new Set(targets).size < 3) {
      throw new Error('資料重複或目標不足');
    }
    return { places, targets };
  }

  function puzzleDate(number) {
    return new Date(Date.parse(launchDate) + (number - 1) * 86400000).toISOString().slice(0, 10);
  }

  function puzzle(search, now = new Date()) {
    const today = daysBetween(launchDate, taipeiToday(now)) + 1;
    const query = new URLSearchParams(search);
    const params = query.getAll('p');
    const replay = params.length === 1 && /^[1-9]\d*$/.test(params[0]) && Number(params[0]) <= today;
    const number = replay ? Number(params[0]) : Math.max(1, today);
    const shared = replay && query.get('from') !== 'archive';
    return { number, shared, preview: today < 1, date: puzzleDate(number) };
  }

  function dailyTarget(targets, number) {
    const day = (number - 1) % targets.length + 1;
    return targets[targetSlot(day) - 1];
  }

  function valid(codes, places) {
    return Array.isArray(codes) && codes.length <= picks && new Set(codes).size === codes.length
      && codes.every(code => places.has(code));
  }

  function score(total, target) {
    const diff = total - target;
    const amount = format(Math.abs(diff)) + ' ' + unit;
    const result = diff === 0 ? '湊王！' : (diff > 0 ? '多了 ' : '少了 ') + amount;
    const sign = diff > 0 ? '+' : diff < 0 ? '-' : '';
    const error = sign + (Math.abs(diff) / target * 100).toFixed(2) + '%';
    return { total, target, diff, amount, result, error };
  }

  function summarize(codes, places, target) {
    const total = codes.reduce((sum, code) => sum + places.get(code).value, 0);
    const count = codes.length;
    const done = count === picks || (config.endOnOvershoot === true && total > target);
    return { ...score(total, target), count, done };
  }

  function hint({ diff, amount, count, done }) {
    if (done && count < picks) return '已超過 ' + amount + '，挑戰結束';
    if (done) return diff > 0 ? '已超過目標' : '挑戰完成';
    if (diff >= 0) {
      const advice = config.overshootAdvice ?? '剩下的選' + metric + '少一點！';
      return (diff ? '已超過 ' + amount : '已達目標') + '，' + advice;
    }
    return (count === picks - 1 ? '最後一選，' : '') + '還差 ' + amount;
  }

  function shareText({ target, diff, result, count = picks }, number) {
    const title = number ? puzzleLabel(number) : '練習';
    const message = diff === 0 ? '我湊得剛剛好！\n' + (config.exactQuestion ?? '你也能剛剛好嗎？')
      : '我' + (Math.abs(diff) <= target * 0.01 ? '只' : '') + result + '！\n你能比我更會湊嗎？';
    const goal = format(target) + ' ' + unit;
    const line = count < picks
      ? '目標 ' + goal + '，第 ' + count + ' 選就' + result + '！\n你能比我更會湊嗎？'
      : picks + ' 個鄉鎮市區湊 ' + goal + '，' + message;
    return config.title + ' ' + title + '\n' + line
      + '\n' + config.shareUrl + (number ? '?p=' + number : '');
  }

  return { storageKey, prepare, format, puzzleDate, puzzle, dailyTarget, valid, score, summarize, hint, shareText };
}
