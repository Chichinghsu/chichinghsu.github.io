// JIS order. Each row gives the Traditional Chinese name, Japanese stem,
// reading and accepted romanizations. Keep 道 in 北海道.
const rows = `
北海道 北海道 ほっかいどう hokkaido hokkaidou
青森縣 青森 あおもり aomori
岩手縣 岩手 いわて iwate
宮城縣 宮城 みやぎ miyagi
秋田縣 秋田 あきた akita
山形縣 山形 やまがた yamagata
福島縣 福島 ふくしま fukushima
茨城縣 茨城 いばらき ibaraki
栃木縣 栃木 とちぎ tochigi
群馬縣 群馬 ぐんま gunma gumma
埼玉縣 埼玉 さいたま saitama
千葉縣 千葉 ちば chiba
東京都 東京 とうきょう tokyo toukyou
神奈川縣 神奈川 かながわ kanagawa
新潟縣 新潟 にいがた niigata
富山縣 富山 とやま toyama
石川縣 石川 いしかわ ishikawa
福井縣 福井 ふくい fukui
山梨縣 山梨 やまなし yamanashi
長野縣 長野 ながの nagano
岐阜縣 岐阜 ぎふ gifu
靜岡縣 静岡 しずおか shizuoka
愛知縣 愛知 あいち aichi
三重縣 三重 みえ mie
滋賀縣 滋賀 しが shiga
京都府 京都 きょうと kyoto kyouto
大阪府 大阪 おおさか osaka oosaka
兵庫縣 兵庫 ひょうご hyogo hyougo
奈良縣 奈良 なら nara
和歌山縣 和歌山 わかやま wakayama
鳥取縣 鳥取 とっとり tottori
島根縣 島根 しまね shimane
岡山縣 岡山 おかやま okayama
廣島縣 広島 ひろしま hiroshima
山口縣 山口 やまぐち yamaguchi
德島縣 徳島 とくしま tokushima
香川縣 香川 かがわ kagawa
愛媛縣 愛媛 えひめ ehime
高知縣 高知 こうち kochi kouchi
福岡縣 福岡 ふくおか fukuoka
佐賀縣 佐賀 さが saga
長崎縣 長崎 ながさき nagasaki
熊本縣 熊本 くまもと kumamoto
大分縣 大分 おおいた oita ooita
宮崎縣 宮崎 みやざき miyazaki
鹿兒島縣 鹿児島 かごしま kagoshima
沖繩縣 沖縄 おきなわ okinawa
`.trim().split('\n');

export const regions = [
  ['北海道', 1, '#3375ca'], ['東北', 7, '#118b99'],
  ['關東', 14, '#BC002D'], ['中部', 23, '#dd8b11'],
  ['近畿', 30, '#8257c7'], ['中國', 35, '#38935c'],
  ['四國', 39, '#c34b99'], ['九州・沖繩', 47, '#dc602f'],
].map(([name, last, color]) => ({ name, last, color }));

export function normalize(value) {
  return value.normalize('NFKC').toLowerCase()
    .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96))
    .normalize('NFD').replace(/[\u0302\u0304]/g, '').normalize('NFC')
    .replace(/[\s-]/g, '');
}

const suffixes = { 縣: ['県', 'けん', 'ken'], 都: ['都', 'と', 'to'], 府: ['府', 'ふ', 'fu'], 道: ['', '', ''] };
export const answers = new Map();
export const prefectures = rows.map((row, index) => {
  const [name, kanji, kana, ...romaji] = row.split(' ');
  const id = index + 1;
  const suffix = name.at(-1);
  const short = suffix === '道' ? name : name.slice(0, -1);
  const [jp, reading, latin] = suffixes[suffix];
  const aliases = [kana, kana + reading];
  for (const stem of [short, kanji]) aliases.push(stem, stem + jp, stem + (suffix === '道' ? '' : suffix));
  for (const stem of romaji) aliases.push(stem, stem + latin);
  for (const alias of aliases) {
    const key = normalize(alias);
    if (answers.has(key) && answers.get(key) !== id) throw Error(alias);
    answers.set(key, id);
  }
  return { id, name, short, kana, romaji: romaji[0], region: regions.find(r => id <= r.last) };
});
