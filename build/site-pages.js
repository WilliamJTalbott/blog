/**
 * Vite build plugin: gives every page a real HTML file with its own link-preview tags.
 *
 * Crawlers (iMessage, Discord, Slack, X…) don't run JavaScript, so each post gets
 * `dist/posts/<slug>/index.html`, a copy of the app shell whose <head> carries that
 * post's title, description and generated preview image (`/og/<slug>.png`).
 * The app itself still boots and routes client-side from any of these files.
 */

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { SITE_URL, SITE_NAME, SITE_DESCRIPTION, slugFromFilename, postPath, pageTitle } from '../src/content/site.js';
import { renderOgImage, svgToPng } from './og-image.js';

// Cloudflare Pages preview deploys (any branch but main) point previews at their own
// *.pages.dev address, so share cards can be tested before a change hits the real domain.
const BASE_URL =
  process.env.CF_PAGES_BRANCH && process.env.CF_PAGES_BRANCH !== 'main' && process.env.CF_PAGES_URL
    ? process.env.CF_PAGES_URL.replace(/\/$/, '')
    : SITE_URL;

const attr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function readPosts(root) {
  const dir = join(root, 'posts');
  return readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .map((f) => {
      const raw = readFileSync(join(dir, f), 'utf8');
      const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
      const meta = {};
      for (const line of fm.split(/\r?\n/)) {
        const i = line.indexOf(':');
        if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^["']|["']$/g, '');
      }
      const slug = slugFromFilename(f.replace(/\.md$/, ''));
      return { slug, title: meta.title || slug, date: meta.date || '', excerpt: meta.excerpt || '' };
    });
}

function headTags({ title, description, path, image, type = 'website' }) {
  const url = `${BASE_URL}${path}`;
  const img = `${BASE_URL}${image}`;
  return [
    `<title>${attr(pageTitle(title))}</title>`,
    `<meta name="description" content="${attr(description)}" />`,
    `<link rel="canonical" href="${url}" />`,
    `<meta property="og:site_name" content="${attr(SITE_NAME)}" />`,
    `<meta property="og:type" content="${type}" />`,
    `<meta property="og:title" content="${attr(title || SITE_NAME)}" />`,
    `<meta property="og:description" content="${attr(description)}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${img}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${attr(title || SITE_NAME)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${attr(title || SITE_NAME)}" />`,
    `<meta name="twitter:description" content="${attr(description)}" />`,
    `<meta name="twitter:image" content="${img}" />`,
  ].join('\n    ');
}

const withHead = (html, tags) => html.replace(/<!-- head:start -->[\s\S]*?<!-- head:end -->/, `<!-- head:start -->\n    ${tags}\n    <!-- head:end -->`);

export function sitePages() {
  let root;
  return {
    name: 'site-pages',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      root = config.root;
    },
    async generateBundle(_, bundle) {
      const shell = bundle['index.html'];
      if (!shell) return;
      const template = String(shell.source);
      const emit = (fileName, source) => this.emitFile({ type: 'asset', fileName, source });

      const pages = [
        { file: 'index.html', path: '/', title: '', description: SITE_DESCRIPTION, image: '/og/home.png', og: { title: SITE_NAME, eyebrow: 'Notes · Builds · Experiments' } },
        { file: 'about/index.html', path: '/about', title: 'About', description: `About ${SITE_NAME}. ${SITE_DESCRIPTION}`, image: '/og/home.png' },
        ...readPosts(root).map((p) => ({
          file: `posts/${p.slug}/index.html`,
          path: postPath(p.slug),
          title: p.title,
          description: p.excerpt || SITE_DESCRIPTION,
          image: `/og/${p.slug}.png`,
          type: 'article',
          og: { title: p.title, eyebrow: p.date || SITE_NAME },
        })),
      ];

      for (const page of pages) {
        const html = withHead(template, headTags(page));
        if (page.file === 'index.html') shell.source = html;
        else emit(page.file, html);
        if (page.og) emit(page.image.slice(1), await renderOgImage(page.og));
      }

      emit('apple-touch-icon.png', svgToPng(readFileSync(join(root, 'public/favicon.svg'), 'utf8'), 180));
    },
  };
}
