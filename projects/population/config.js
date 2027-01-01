export default {
  id: 'population',
  version: 'v1',
  title: '台挑湊湊王：人口',
  launchDate: '2027-01-01',
  metric: '人口',
  unit: '人',
  field: 'population',
  decimals: 0,
  picks: 5,
  endOnOvershoot: true,
  dataset: './taiwan-368-202611.json',
  targets: './population-targets-v1.json',
  targetCount: 365,
  source: '內政部戶政司，2026 年 11 月戶籍人口',
  shareUrl: 'https://cchsu.tw/projects/population/',
  exactQuestion: '你也能一人不差嗎？',
  // Keep the v1 cycle stable and every adjacent gap above 100,000.
  targetSlot(day) {
    return day === 281 ? 283 : day === 283 ? 281 : day;
  },
  links: [
    { href:'/projects/', text:'所有挑戰 →' },
    { href:'/projects/taipei-cities/', text:'全台行政區 →' },
    { href:'/projects/north-vs-south/', text:'戰南北 →' },
    { href:'/projects/slide-and-guess/', text:'台挑估估王 →' }
  ]
};
