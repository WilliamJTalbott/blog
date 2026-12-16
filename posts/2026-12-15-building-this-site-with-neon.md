---
title: Building This Site With Neon
date: Dec 15, 2026
excerpt: Notes on building this site, testing Gemini 4 Neon, and pairing it with Claude for layout design.
---

I saw a blog recently with a plain black background and diagonal red pixelated rain. None of the cards had backgrounds or borders, so you could only make them out because the rain hit their edges and splashed off. I wanted my own take on the idea, just easier on the eyes and more top-down, and it was the perfect excuse to put [[Gemini 4 Neon]] through its paces.

## Working with Neon

Neon has been a joy to build with. The code it writes is simple and clean, and it shines in a tight iteration loop. It feels a little slower than some models, which I actually appreciate, because it gives me what I asked for instead of over-elaborating or rewriting half the project the way [[Claude]] sometimes does.

That said, pairing the two ended up being my favorite workflow. When I hit a wall on layouts, I spun up a [[Claude Opus 5.5]] thread to explore a few design directions, which is where this layout came from, and then had Neon build off that and handle all the iterative tuning. Claude draws the blueprints, Neon swings the hammer.

Honestly, it's wild how good Neon is. It feels like the first really strong Google coding model, and it seemed to come out of nowhere. Next I'm curious how it holds up on heavier math and 3D code, and whether it could be a primary coding agent that other models delegate to when they're weaker at implementation.

## The subscription angle

Having a second subscription has also been a breath of fresh air, with more headroom overall and usage limits on Neon that feel generous so far.

The fun part is that the Antigravity subscription bundles [[Claude]] and even some [[Codex]] usage alongside Neon. So Neon can hand design work off to [[Opus 5.5]] without draining my personal [[Claude]] subscription, which is a pretty nice trick to keep in my pocket.

So far, so good. If Neon stays this steady when the problems get harder, it's going to earn a permanent spot in my daily workflow. But you don't have to take my word for it. You're reading this on a site Neon built, so judge it for yourself.
