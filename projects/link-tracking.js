// Use the composed path to see links inside <game-banner>'s shadow root
// and delegation to include links rendered after a game finishes.
function trackProjectLink(event) {
  if (event.type === 'auxclick' && event.button !== 1) return;
  const path = event.composedPath();
  const link = path.find(node => node instanceof HTMLAnchorElement);
  if (!link) return;

  const banner = path.some(node => node.localName === 'game-banner') ||
    link.closest('body > header nav');
  const about = link.closest('#about');
  let action;
  if (link.hostname === 'www.threads.com') action = 'threads';
  else if (link.hostname === 'buymeacoffee.com') action = 'support';
  else if (link.origin === location.origin) {
    if (link.hash === '#collection') action = 'collection';
    else if (banner && link.hash === '#about') action = 'about';
    else if (about) action = link.pathname === '/' ? 'blog' : 'research';
  }
  if (!action) return;

  const section = banner ? 'banner' : about ? 'about' :
    link.closest('footer, .footer-note') ? 'footer' : 'content';
  window.gtag?.('event', `project_${section}_${action}`, { link_url: link.href });
}

document.addEventListener('click', trackProjectLink, true);
document.addEventListener('auxclick', trackProjectLink, true);
