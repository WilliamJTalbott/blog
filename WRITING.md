# Writing Guide & Post Spec

This file defines how posts are written, sized, and formatted for **William J. Talbott**'s blog so every post feels consistent and fits the Atrium Wall layout cleanly.

---

## File Location & Naming

- Store posts in `posts/` as Markdown files.
- Name files `YYYY-MM-DD-short-slug.md` (for example: `posts/2026-12-15-building-this-site-with-neon.md`).
- Posts are automatically loaded and sorted newest-first by filename.
- A post lives at `/posts/<slug>`, the filename without its date (`/posts/building-this-site-with-neon`). Renaming the file changes the URL and breaks shared links.
- Each post gets a link-preview image built from its title and date (`build/og-image.js`); the excerpt is the preview description.

## Required Frontmatter

Every post starts with exactly three fields—no tags, no read-time estimates, no extra metadata:

```markdown
---
title: Building This Site With Neon
date: Dec 15, 2026
excerpt: A quick devlog on building a rain-silhouette blog, testing Gemini 4 Neon, and pairing it with Claude for layout spikes.
---
```

- **Title:** 4–8 words. Short enough that the featured `15ch` headline wraps in 2–3 balanced lines.
- **Date:** `Mon DD, YYYY` (e.g., `Dec 15, 2026`).
- **Excerpt:** 1–2 direct sentences (~110–160 characters). Summarizes the real point without clickbait.

## Sizing & Structure

- **Length:** Flexible—typically 300–750 words for devlogs and thoughts, longer only when the subject earns it.
- **Paragraphs:** Keep them short (2–4 sentences each). Because each paragraph is its own `data-rain-block`, shorter paragraphs make the scroll-linked rain handoff feel crisp and readable.
- **Subheadings:** Optional `##` headings are supported for longer posts; keep them brief and plain.
- **Supported Markdown:** Paragraphs, `##` subheadings, bullet lists (`- `), `**bold**`, `*italic*`, `` `inline code` ``, `[links](https://...)`, and opt-in AI model chips via `[[Model Name]]`.
- **Model chips:** Only chip a model's full name, maker or family plus model plus version: `[[Claude Opus 5.5]]`, `[[Gemini 4 Neon]]`. Never chip a short name like Claude, Opus, Opus 5.5, Neon or Codex; leave those as plain text. Chip a model once, on its first full-name mention.

## Voice & Style

Read `VOICE.md` first: it's William's own list of what he likes and doesn't in his writing, and it wins over this section.

- **First-person, plain, and honest.** Write the way William actually talks about what he's building—no hype, no corporate polish, no "In today's fast-paced world" intros.
- **Show concrete specifics** (what worked, what felt off, what changed) instead of vague summaries.
- **Skip internal jargon and meta wrap-ups.** Don't name internal layout/code concepts that don't mean anything to a reader, and end cleanly when the thought is done.
- **Keep openings tight.** Start with the thing itself in the first paragraph.

## Collaboration Workflow

When William brings a rough idea, voice dump, or bullet points:
1. Pull out the core angle and keep his actual opinions intact (don't invent takes he didn't express).
2. Draft the post following the frontmatter, sizing, and short-paragraph rules above.
3. Share the draft for review and tweaks before finalizing.
