---
title: Building This Site With Neon
date: Dec 15, 2026
excerpt: Notes on building this site, testing Gemini 4 Neon, and pairing it with Claude for layout design.
---

I saw a blog recently with a plain black background and diagonal red pixelated rain. None of the cards had backgrounds or borders—you could only make them out because the rain hit their edges and splashed off. I wanted to build my own take on that idea, just easier on the eyes and more top-down, and use it as a real excuse to test out [[Gemini 4 Neon]].

## Working with Neon

Neon has been a joy to build in. The code it writes is simple and clean, and it works well in a tight iteration loop. It feels a little slower than some models, which I actually appreciate—it gives me what I asked for instead of over-elaborating or rewriting half the project the way Claude sometimes does.

That said, pairing the two ended up being my favorite workflow. When I hit a wall on layouts, I spun up a [[Claude Opus 5.5]] thread to explore a few design directions—which is where this layout came from—and then had Neon build off that and handle all the iterative tuning.

Honestly, it's wild how good Neon is. To me it feels like the first really strong Google coding model, and it seemed to come out of nowhere. I'm curious to see how it holds up on heavier math and 3D code next, and whether it makes sense to use it as a primary coding agent that other models can delegate to when they're weaker at implementation.

## The subscription angle

Having a second subscription has also been a breath of fresh air—more headroom overall, and the usage limits on Neon feel generous so far.

What's especially interesting is that the Antigravity subscription bundles Claude and even some [[Codex]] usage alongside Neon. That means I can have Neon delegate design work to [[Claude Opus 5.5]] without draining my personal Claude subscription, which is a pretty nice setup to have in my pocket.

All in all, this was a fun first run. If Neon stays this steady when the problems get harder, it's going to earn a permanent spot in my daily workflow.
