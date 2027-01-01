import { esc } from '../challenge.js';

export function renderPage(config) {
  const title = esc(config.title);
  const metric = esc(config.metric);
  const source = esc(config.source);
  const picks = config.picks;
  document.body.innerHTML = `
<header>
  <h1><a href="./">${title}</a> <span id="number"></span></h1>
  <nav id="switcher" aria-label="其他挑戰"><a href="/projects/">所有挑戰 →</a></nav>
</header>
<main>
  <div id="loading" role="status">載入中…</div>
  <button id="retry" hidden>重新載入</button>
  <article hidden>
    <div class="row"><span id="date"></span><a id="today" href="./" hidden>今天的挑戰 →</a></div>
    <p id="warning" role="status"></p>
    <section class="board" aria-label="${metric}進度">
      <div class="row numbers">
        <div>目標${metric}<strong id="target"></strong></div>
        <div>累計${metric}<strong id="total"></strong></div>
      </div>
      <div class="track"><div id="bar"></div></div>
      <div class="row"><b id="gap" aria-live="polite"></b><span id="count"></span></div>
    </section>
    <section id="picker">
      <p>${config.endOnOvershoot ? `選 ${picks} 個鄉鎮市區湊數，超過就提前結束。` : `從全台 368 個鄉鎮市區選 ${picks} 個，越接近目標越好。`}選了就不能改。</p>
      <input type="search" id="search" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="suggestions" placeholder="搜尋鄉鎮市區或縣市" aria-label="搜尋鄉鎮市區或縣市" autocomplete="off" enterkeyhint="search">
      <div id="staged" class="row" hidden><b id="choice"></b><button id="confirm" class="primary">確認選擇</button></div>
      <div id="suggestions" role="listbox" aria-label="搜尋結果" hidden></div>
      <p id="noMatch" role="status" hidden>沒有符合的選項，試試其他地名。</p>
    </section>
    <button id="review" class="primary" hidden>查看戰績</button>
    <ol aria-label="已選鄉鎮市區"></ol>
    <div class="buttons">
      <button id="practice">練習一局</button>
      <a href="/projects/">其他挑戰 →</a>
    </div>
  </article>
</main>
<dialog class="report" aria-labelledby="rpTitle" aria-describedby="result error">
  <h2 id="rpTitle" tabindex="-1" autofocus></h2>
  <div class="rp-sub" id="rpDate"></div>
  <div id="result"></div>
  <div class="rp-sub" id="error"></div>
  <div class="rp-lines">
    <div>目標${metric}<b id="rpTarget"></b></div>
    <div>累計${metric}<b id="rpTotal"></b></div>
  </div>
  <div id="counties" role="group" aria-label="依選擇順序排列的縣市"></div>
  <div class="rp-tag">#${title.split("：")[0]} | 台灣大挑戰</div>
  <button class="primary" id="share">分享結果</button>
  <p id="feedback" role="status"></p>
  <textarea id="manual" aria-label="戰績文字" rows="5" readonly hidden></textarea>
  <div class="buttons">
    <button id="rpArchive">玩以前的題目</button>
    <button id="again">練習一局</button>
    <a href="/projects/">其他挑戰</a>
  </div>
  <a id="rpToday" href="./" hidden>今天的挑戰 →</a>
</dialog>
<dialog id="archive" class="report" aria-labelledby="archiveTitle">
  <h2 id="archiveTitle">玩以前的題目</h2>
  <div id="archiveList"></div>
  <button id="archiveClose">關閉</button>
</dialog>
<footer class="footer-note">
  資料來源：<a class="source" target="_blank" rel="nofollow noopener">${source}</a><br>
  純屬好玩，歡迎追蹤 <a href="https://www.threads.com/@jppro.tw" target="_blank" rel="nofollow noopener">Threads</a><br>
  或點<a href="https://buymeacoffee.com/jppro.tw" target="_blank" rel="nofollow noopener">這裡</a>贊助我，做更多無廣告的挑戰
</footer>
`;
}
