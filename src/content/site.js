/**
 * Site-wide constants shared by the browser app and the build (link previews).
 */

export const SITE_URL = 'https://williamtalbott.com';
export const SITE_NAME = 'William J. Talbott';
export const SITE_DESCRIPTION =
  "Notes on software I'm building, tools and models I'm testing, and whatever else I've been thinking about lately.";

/** `2026-12-15-slowing-down-with-ai` → `slowing-down-with-ai` */
export function slugFromFilename(filename) {
  return filename.replace(/^\d{4}-\d{2}-\d{2}-/, '');
}

export function postPath(slug) {
  return `/posts/${slug}`;
}

export function pageTitle(title) {
  return title ? `${title} · ${SITE_NAME}` : SITE_NAME;
}
