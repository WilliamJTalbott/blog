import './styles.css';
import { POSTS, ABOUT_CONTENT } from './content/posts.js';
import { THEMES, BASE_RAIN_PHYSICS } from './rain/spikes.js';
import { RainEngine } from './rain/engine.js';

const els = {
  canvas: document.getElementById('rain-canvas'),
  stage: document.getElementById('content-stage'),
  brandLink: document.getElementById('brand-link'),
  btnTheme: document.getElementById('btn-theme'),
  btnRain: document.getElementById('btn-rain'),
};

let activeThemeId = 'dark';
let activeRoute = { view: 'writing', postId: null };
let engine = null;

function postCardHtml(post, { featured = false, extraClass = '' } = {}) {
  return `
    <article
      class="rain-card ${featured ? 'rain-card--featured' : 'rain-card--standard'} ${extraClass}"
      data-rain-block
      data-post-id="${post.id}"
      tabindex="0"
      role="button"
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
  const isWriting = view === 'writing' || view === 'post';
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

  els.stage.querySelectorAll('[data-post-id]').forEach((card) => {
    const id = card.getAttribute('data-post-id');
    card.addEventListener('click', () => renderPost(id));
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        renderPost(id);
      }
    });
  });
}

function renderPost(postId) {
  const post = POSTS.find((p) => p.id === postId);
  if (!post) return;

  activeRoute = { view: 'post', postId };
  updateNavActiveState('post');

  mountStage(`
    <article class="article-sheet">
      <header class="article-head" data-rain-block>
        <div class="article-eyebrow">
          <button type="button" class="article-back" data-back-writing>
            &larr; Back to writing
          </button>
          <span>${post.date}</span>
        </div>
        <h1>${post.title}</h1>
      </header>
      <div class="article-body">
        ${post.blocks
          .map((block) => {
            if (block.type === 'heading') {
              return `<h2 class="article-subhead" data-rain-block>${block.html}</h2>`;
            }
            if (block.type === 'list') {
              return `<ul class="article-list">${block.items
                .map((item) => `<li class="article-list-item" data-rain-block>${item}</li>`)
                .join('')}</ul>`;
            }
            return `<p class="article-para" data-rain-block>${block.html}</p>`;
          })
          .join('')}
      </div>
      <footer class="article-end" data-article-end>
        <span class="article-end-dot" aria-hidden="true"></span>
        <span>Thanks for reading.</span>
      </footer>
    </article>
  `);

  els.stage.querySelector('[data-back-writing]')?.addEventListener('click', renderWriting);
}

function renderAbout() {
  activeRoute = { view: 'about', postId: null };
  updateNavActiveState('about');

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

  els.stage.querySelector('[data-back-writing]')?.addEventListener('click', renderWriting);
}

function refreshControlButtons() {
  const isDark = activeThemeId === 'dark';
  const rainOn = engine ? engine.rainEnabled : true;
  const themeNext = isDark ? 'Light' : 'Dark';

  els.btnTheme.innerHTML = `<span class="px-dot px-dot--half" aria-hidden="true"></span><span>${themeNext}</span>`;
  els.btnRain.innerHTML = `<span class="px-dot ${rainOn ? 'px-dot--filled' : ''}" aria-hidden="true"></span><span>${rainOn ? 'Clear' : 'Rain'}</span>`;

  els.btnTheme.setAttribute('aria-label', `Switch to ${themeNext.toLowerCase()} theme`);
  els.btnRain.setAttribute('aria-pressed', String(rainOn));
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

  const root = document.documentElement.style;
  root.setProperty('--bg', theme.bg);
  root.setProperty('--text', theme.text);
  root.setProperty('--text-muted', theme.textMuted);
  root.setProperty('--text-faint', theme.textFaint);
  root.setProperty('--accent', theme.accent);
  root.setProperty('--accent-soft', theme.accentSoft);
  root.setProperty('--control-border', theme.controlBorder);
  root.setProperty('--control-hover', theme.controlHover);

  refreshControlButtons();

  if (engine) {
    engine.setConfig(buildRainConfig(), { debugStroke: theme.debugStroke });
  }
}

function bindEvents() {
  els.brandLink.addEventListener('click', (e) => {
    e.preventDefault();
    if (activeRoute.view !== 'writing') {
      renderWriting();
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });

  document.querySelectorAll('[data-nav="writing"]').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      if (activeRoute.view !== 'writing') {
        renderWriting();
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  });

  document.querySelectorAll('[data-nav="about"]').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      if (activeRoute.view !== 'about') {
        renderAbout();
      }
    });
  });

  els.btnTheme.addEventListener('click', () => {
    applyTheme(activeThemeId === 'dark' ? 'light' : 'dark');
  });

  els.btnRain.addEventListener('click', () => {
    if (!engine) return;
    engine.setRainEnabled(!engine.rainEnabled);
    refreshControlButtons();
  });

  // Shortcuts: T toggles theme, B toggles debug collider boxes
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    const key = e.key.toLowerCase();
    if (key === 't') {
      applyTheme(activeThemeId === 'dark' ? 'light' : 'dark');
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
  renderWriting();

  engine = new RainEngine(els.canvas, buildRainConfig());
  engine.debugStroke = THEMES[activeThemeId].debugStroke;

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
