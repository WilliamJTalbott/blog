/**
 * Automatic Markdown post loader (`posts/*.md`) + About page copy.
 * See WRITING.md in the project root for the post format and style rules.
 */

import { resolveModel } from './models.js';
import { slugFromFilename } from './site.js';

const rawModules = import.meta.glob('/posts/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
});

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatInline(text) {
  let out = escapeHtml(text);
  // Opt-in model references: [[Gemini 4 Neon]], [[Claude Opus 5.5]], [[Codex]]
  out = out.replace(/\[\[([^\]]+)\]\]/g, (_, rawLabel) => {
    const label = rawLabel.trim();
    const model = resolveModel(label);
    if (!model) return label;
    return (
      `<span class="model-ref" data-model="${model.id}" tabindex="0" title="${model.provider} · ${label}">` +
      `<span class="model-ref-glyph" aria-hidden="true">` +
      `<span class="model-ref-dot"></span>` +
      `<span class="model-ref-logo">${model.logo}</span>` +
      `</span>` +
      `<span class="model-ref-label">${label}</span>` +
      `</span>`
    );
  });
  // Inline code
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  // Links [label](url)
  out = out.replace(
    /\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
  );
  // Bold
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  // Italic
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  return out;
}

function parsePost(filePath, raw) {
  const filename = filePath.split('/').pop().replace(/\.md$/, '');
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);

  const meta = { title: filename, date: '', excerpt: '' };
  let bodyRaw = raw;

  if (match) {
    const frontmatter = match[1];
    bodyRaw = match[2].trim();
    frontmatter.split(/\r?\n/).forEach((line) => {
      const idx = line.indexOf(':');
      if (idx === -1) return;
      const key = line.slice(0, idx).trim();
      const val = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
      if (key in meta) meta[key] = val;
    });
  }

  const blocks = bodyRaw
    .split(/\r?\n\s*\r?\n/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => {
      if (chunk.startsWith('## ')) {
        return {
          type: 'heading',
          html: formatInline(chunk.slice(3).trim()),
        };
      }
      if (/^([-*•])\s+/.test(chunk)) {
        const items = chunk
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean)
          .map((line) => formatInline(line.replace(/^([-*•])\s+/, '')));
        return {
          type: 'list',
          items,
        };
      }
      return {
        type: 'paragraph',
        html: formatInline(chunk.replace(/\r?\n/g, ' ')),
      };
    });

  return {
    id: filename,
    slug: slugFromFilename(filename),
    sortKey: filename,
    title: meta.title,
    date: meta.date,
    excerpt: meta.excerpt,
    blocks,
  };
}

export const POSTS = Object.entries(rawModules)
  .map(([path, raw]) => parsePost(path, raw))
  .sort((a, b) => b.sortKey.localeCompare(a.sortKey));

export const ABOUT_CONTENT = {
  title: 'About',
  paragraphs: [
    "I'm William, a software developer early in my career. Most of my free time goes into side projects, and into testing new AI models and coding tools to see how they hold up on real work, not just demos.",
    "This is where I write that up: what I built, what worked, what didn't, and whatever I've been thinking about along the way. Posts are short on purpose.",
    'The rain is part of the site. Move your cursor through it and it will keep you dry, press <kbd>T</kbd> to switch themes, or turn it off with the Clear button.',
    // data-email holds the address reversed and split (tld|domain|user); main.js assembles it in the browser.
    'If you want to reach out, email me at <a data-email="ws|talbott|william">(enable JavaScript to see my email)</a>.',
  ],
};
