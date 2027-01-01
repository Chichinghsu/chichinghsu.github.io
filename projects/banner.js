import './link-tracking.js';

// Keep game-specific header, link and typography rules outside the banner.
customElements.define('game-banner', class extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' }).innerHTML = `
      <style>
        :host {
          display:block;
          flex:none;
          color:#192e42;
          background:#faf8f2;
          border-bottom:1px solid currentColor;
          font:800 16px/1.3 "PingFang TC","Microsoft JhengHei",sans-serif;
        }
        :host([transparent]) {
          background:transparent;
          border-bottom-color:var(--line, currentColor);
        }
        nav, a {
          display:flex;
          align-items:center;
          gap:24px;
        }
        nav {
          max-width:1180px;
          margin:auto;
          padding:0 24px;
          min-height:59px;
          flex-wrap:wrap;
          row-gap:0;
        }
        a {
          color:inherit;
          text-decoration:none;
          min-height:44px;
          white-space:nowrap;
        }
        a:hover { color:#c83d24; }
        a:focus-visible { outline:2px solid #1467c3; }
        .brand {
          gap:9px;
          margin-right:auto;
          font-size:20px;
          letter-spacing:.05em;
        }
        img { border-radius:50%; }
        @media (max-width:760px) {
          nav { padding:0 12px; min-height:47px; column-gap:14px; font-size:14px; }
          .brand { gap:6px; font-size:17px; }
          img { width:30px; height:30px; }
        }
      </style>
      <nav aria-label="主選單">
        <a class="brand" href="/projects/"><img src="/projects/img/logo.png" width="36" height="36" alt="">台灣大挑戰</a>
        <a href="/projects/#collection">所有挑戰</a>
        <a href="https://buymeacoffee.com/jppro.tw" target="_blank" rel="nofollow noopener">支持我</a>
      </nav>`;
  }
});
