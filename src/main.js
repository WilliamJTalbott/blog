import './styles.css';
import { POSTS, ABOUT_CONTENT } from './content/posts.js';
import { THEMES, BASE_RAIN_PHYSICS } from './rain/spikes.js';
import { RainEngine } from './rain/engine.js';
import { postPath, pageTitle } from './content/site.js';

const els = {
  canvas: document.getElementById('rain-canvas'),
  stage: document.getElementById('content-stage'),
  brandLink: document.getElementById('brand-link'),
  btnTheme: document.getElementById('btn-theme'),
  btnRain: document.getElementById('btn-rain'),
};

let activeThemeId = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';

/** Per-visitor settings. Storage can be blocked (private mode), so never let it throw. */
const prefs = {
  get(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* not saved; the setting still applies for this visit */
    }
  },
};
const systemLight = window.matchMedia('(prefers-color-scheme: light)');
let activeRoute = { view: 'writing', postId: null };
let engine = null;

function postCardHtml(post, { featured = false, extraClass = '' } = {}) {
  return `
    <article
      class="rain-card ${featured ? 'rain-card--featured' : 'rain-card--standard'} ${extraClass}"
      data-rain-block
      data-post-slug="${post.slug}"
      tabindex="0"
      role="link"
      aria-label="Read ${post.title}"
    >
      <div class="card-meta">
        <span>${post.date}</span>
      </div>
      <h2 class="card-title">${post.title}</h2>
      <p class="card-excerpt">${post.excerpt}</p>
    </article>
  `;
}

function updateNavActiveState(view) {
  document.body.dataset.view = view; // the phone header shows the intro on the home page only
  const isWriting = view === 'writing'; // not on a post: there the link is the way back
  const isAbout = view === 'about';

  document.querySelectorAll('[data-nav="writing"]').forEach((el) => {
    el.classList.toggle('is-current', isWriting);
    el.setAttribute('aria-current', isWriting ? 'page' : 'false');
  });

  document.querySelectorAll('[data-nav="about"]').forEach((el) => {
    el.classList.toggle('is-current', isAbout);
    el.setAttribute('aria-current', isAbout ? 'page' : 'false');
  });
}

function mountStage(innerHtml) {
  els.stage.innerHTML = `<div class="page-view">${innerHtml}</div>`;
  window.scrollTo({ top: 0, behavior: 'instant' });

  requestAnimationFrame(() => engine?.syncColliders());
  setTimeout(() => engine?.syncColliders(), 250);
}

function renderWriting() {
  activeRoute = { view: 'writing', postId: null };
  updateNavActiveState('writing');
  document.title = pageTitle();

  const [featured, ...rest] = POSTS;
  const restHtml =
    rest.length > 0
      ? `<div class="atrium-index">${rest
          .map((p) => postCardHtml(p, { extraClass: 'atrium-entry' }))
          .join('')}</div>`
      : '';

  mountStage(`
    ${featured ? postCardHtml(featured, { featured: true, extraClass: 'atrium-roof' }) : ''}
    ${restHtml}
  `);

  els.stage.querySelectorAll('[data-post-slug]').forEach((card) => {
    const path = postPath(card.getAttribute('data-post-slug'));
    card.addEventListener('click', (e) => {
      // Cmd/Ctrl/Shift-click opens the post in a new tab, like a normal link
      if (e.metaKey || e.ctrlKey || e.shiftKey) {
        window.open(path, '_blank', 'noopener');
      } else {
        navigate(path);
      }
    });
    card.addEventListener('auxclick', (e) => {
      if (e.button === 1) window.open(path, '_blank', 'noopener');
    });
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        navigate(path);
      }
    });
  });
}

function renderBlock(block) {
  if (block.type === 'heading') {
    return `<h2 class="article-subhead" data-rain-block>${block.html}</h2>`;
  }
  if (block.type === 'list') {
    return `<ul class="article-list">${block.items
      .map((item) => `<li class="article-list-item" data-rain-block>${item}</li>`)
      .join('')}</ul>`;
  }
  return `<p class="article-para" data-rain-block>${block.html}</p>`;
}

function renderPost(slug) {
  const post = POSTS.find((p) => p.slug === slug);
  if (!post) return false;

  activeRoute = { view: 'post', postId: post.id };
  updateNavActiveState('post');
  document.title = pageTitle(post.title);

  // The last block shares a wrapper with the footer so the scroll can end on it
  // (.article-close in styles.css).
  const blocks = post.blocks.map(renderBlock);
  const lastBlock = blocks.pop() ?? '';

  mountStage(`
    <article class="article-sheet">
      <header class="article-head" data-rain-block>
        <div class="article-eyebrow">
          <button type="button" class="article-back" data-back-writing>
            &larr; Back to writing
          </button>
          <span>${post.date}</span>
        </div>
        <div class="article-title">
          <button type="button" class="article-title-back" data-back-writing aria-label="Back to writing">
            <svg viewBox="0 0 9 9" aria-hidden="true"><path d="M4 0h1v1h-1zM3 1h2v1h-2zM2 2h2v1h-2zM1 3h2v1h-2zM0 4h9v1h-9zM1 5h2v1h-2zM2 6h2v1h-2zM3 7h2v1h-2zM4 8h1v1h-1z" /></svg>
          </button>
          <h1>${post.title}</h1>
        </div>
      </header>
      <div class="article-body">
        ${blocks.join('')}
        <div class="article-close">
          ${lastBlock}
          <footer class="article-end" data-article-end>
            <span>Thanks for reading!</span>
            <svg class="article-end-face" viewBox="0 0 11 11" aria-hidden="true">
              <path fill-rule="evenodd" d="M2 0h7v1h1v1h1v7h-1v1H9v1H2v-1H1V9H0V2h1V1h1zM3 3v2h1V3zM7 3v2h1V3zM2 6v1h1v1h5V7h1V6H8v1H3V6z" />
            </svg>
          </footer>
        </div>
      </div>
    </article>
  `);

  bindBackButton();
  return true;
}

function renderAbout() {
  activeRoute = { view: 'about', postId: null };
  updateNavActiveState('about');
  document.title = pageTitle(ABOUT_CONTENT.title);

  mountStage(`
    <article class="article-sheet">
      <header class="article-head" data-rain-block>
        <div class="article-eyebrow">
          <button type="button" class="article-back" data-back-writing>
            &larr; Back to writing
          </button>
        </div>
        <h1>${ABOUT_CONTENT.title}</h1>
      </header>
      <div class="article-body">
        ${ABOUT_CONTENT.paragraphs.map((para) => `<p class="article-para" data-rain-block>${para}</p>`).join('')}
      </div>
    </article>
  `);

  bindBackButton();
  revealEmail();
}

function bindBackButton() {
  els.stage.querySelectorAll('[data-back-writing]').forEach((button) => {
    button.addEventListener('click', () => navigate('/'));
  });
}

/**
 * The address never appears whole in the HTML or JS, so scrapers reading the
 * source don't find it; it's assembled only in the visitor's browser.
 */
function revealEmail() {
  els.stage.querySelectorAll('[data-email]').forEach((el) => {
    const [user, ...host] = el.getAttribute('data-email').split('|').reverse();
    const address = `${user}${String.fromCharCode(64)}${host.join('.')}`;
    el.textContent = address;
    el.setAttribute('href', `mai${'lto'}:${address}`);
  });
}

/** Render whatever the current URL points at. */
function route() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  const postMatch = path.match(/^\/posts\/([^/]+)$/);

  if (path === '/about') {
    renderAbout();
  } else if (postMatch && renderPost(decodeURIComponent(postMatch[1]))) {
    // rendered
  } else {
    if (path !== '/') history.replaceState(null, '', '/');
    renderWriting();
  }
}

function navigate(path) {
  if (path !== window.location.pathname) {
    history.pushState(null, '', path);
  }
  route();
}

function refreshControlButtons() {
  const isDark = activeThemeId === 'dark';
  const rainOn = engine ? engine.rainEnabled : true;
  const themeNext = isDark ? 'Light' : 'Dark';

  els.btnTheme.innerHTML = `<span class="px-dot px-dot--half" aria-hidden="true"></span><span>${themeNext}</span>`;
  els.btnRain.innerHTML = `<span class="px-dot ${rainOn ? 'px-dot--filled' : ''}" aria-hidden="true"></span><span>${rainOn ? 'Clear' : 'Rain'}</span>`;

  els.btnTheme.setAttribute('aria-label', `Switch to ${themeNext.toLowerCase()} theme`);
  els.btnRain.setAttribute('aria-label', rainOn ? 'Turn rain off' : 'Turn rain on');
}

function buildRainConfig() {
  const theme = THEMES[activeThemeId];
  return {
    ...BASE_RAIN_PHYSICS,
    ...theme.rainColors,
  };
}

function applyTheme(themeId) {
  const theme = THEMES[themeId];
  if (!theme) return;
  activeThemeId = themeId;
  document.documentElement.dataset.theme = themeId;

  const root = document.documentElement.style;
  root.setProperty('--bg', theme.bg);
  root.setProperty('--text', theme.text);
  root.setProperty('--text-muted', theme.textMuted);
  root.setProperty('--text-faint', theme.textFaint);
  root.setProperty('--accent', theme.accent);
  root.setProperty('--accent-soft', theme.accentSoft);
  root.setProperty('--control-border', theme.controlBorder);
  root.setProperty('--control-hover', theme.controlHover);

  // Phone browsers tint their toolbar with this; follow the chosen theme, not just the system's
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    meta.setAttribute('content', theme.bg);
  });

  refreshControlButtons();

  if (engine) {
    engine.setConfig(buildRainConfig(), { debugStroke: theme.debugStroke });
  }
}

function toggleTheme() {
  const next = activeThemeId === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  // Picking the system's own mode clears the override, so the site follows the system again
  const systemTheme = systemLight.matches ? 'light' : 'dark';
  if (next === systemTheme) {
    try {
      localStorage.removeItem('theme');
    } catch {
      /* ignore */
    }
  } else {
    prefs.set('theme', next);
  }
}

function bindEvents() {
  els.brandLink.addEventListener('click', (e) => {
    e.preventDefault();
    if (activeRoute.view !== 'writing') {
      navigate('/');
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });

  document.querySelectorAll('[data-nav="writing"]').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      if (activeRoute.view !== 'writing') {
        navigate('/');
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  });

  document.querySelectorAll('[data-nav="about"]').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      if (activeRoute.view !== 'about') {
        navigate('/about');
      }
    });
  });

  els.btnTheme.addEventListener('click', toggleTheme);

  els.btnRain.addEventListener('click', () => {
    if (!engine) return;
    engine.setRainEnabled(!engine.rainEnabled);
    prefs.set('rain', engine.rainEnabled ? 'on' : 'off');
    refreshControlButtons();
  });

  // Follow the system's light/dark mode until the visitor picks one themselves
  systemLight.addEventListener('change', (e) => {
    if (!prefs.get('theme')) applyTheme(e.matches ? 'light' : 'dark');
  });

  window.addEventListener('popstate', route);

  // Shortcuts: T toggles theme, B toggles debug collider boxes
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    const key = e.key.toLowerCase();
    if (key === 't') {
      toggleTheme();
    } else if (key === 'b' && engine) {
      engine.setDebug(!engine.showDebug);
    }
  });
}

function init() {
  if ('scrollRestoration' in history) {
    history.scrollRestoration = 'manual';
  }
  window.scrollTo(0, 0);

  applyTheme(activeThemeId);
  route();

  engine = new RainEngine(els.canvas, buildRainConfig());
  engine.debugStroke = THEMES[activeThemeId].debugStroke;
  if (prefs.get('rain') === 'off') engine.setRainEnabled(false);

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reducedMotion.matches) {
    engine.setConfig({ density: 0.5, speed: 240 });
  }

  refreshControlButtons();
  bindEvents();
  engine.start();

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => engine.syncColliders());
  }
}

init();
