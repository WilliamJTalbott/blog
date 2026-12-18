/**
 * Pixelated DOM-Collision Rain Engine (Honest Physics Edition)
 *
 * Zero phantom mid-air spawns: every splash on a card is caused by a visibly
 * falling sky raindrop or a visibly falling runoff drip from an upper card.
 *
 * Supports 3 occlusion modes:
 *  - 'depthPass'  : Multi-plane rain slips invisibly behind upper cards,
 *                   emerges cleanly from their bottom edge, and hits lower cards.
 *  - 'roofRunoff' : Strict 2D sky rain; upper cards shed visible gravity drips
 *                   from their bottom edges/corners that collide with lower cards.
 *  - 'pureShadow' : Strict 2D sky rain only; sheltered regions stay authentically dry.
 */

const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

// In the single-column layout text fills the screen, so there is no open air to
// rain through. There the rain is "layered" instead: the canvas sits behind the
// text with a sparse, faint backdrop. Bright drops fall in front of blocks that are
// fading out (on a second canvas above the text) and all break on the first block
// still being read, so the rain stops where the reader is. Matches the CSS breakpoint.
const layeredQuery = window.matchMedia('(max-width: 920px)');

// Layered mode: a block fades as its bottom edge rises from FADE_START to FADE_END (px from the top).
const FADE_START = 180;
const FADE_END = 110;

// What bright drops can land on in layered mode
const LEDGE_SELECTOR =
  '.card-title, .article-head h1, .article-subhead, .article-para, .article-list-item';

export class RainEngine {
  constructor(canvas, initialConfig) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true });
    this.frontCanvas = document.createElement('canvas');
    this.frontCanvas.className = 'rain-front';
    this.frontCanvas.setAttribute('aria-hidden', 'true');
    canvas.after(this.frontCanvas);
    this.frontCtx = this.frontCanvas.getContext('2d', { alpha: true });
    this.config = { ...initialConfig };

    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.layered = layeredQuery.matches;
    this.canvasHeight = this.height;
    this.colliders = [];
    this.textRects = []; // layered mode: where text is, so rain dims behind it
    this.drops = [];
    this.splashes = [];
    this.rimSpots = [];
    this.drips = [];

    this.pointer = { x: -9999, y: -9999, active: false };
    this.paused = false;
    this.rainEnabled = true;
    this.showDebug = false;
    this._tintTarget = null; // { drop: [r,g,b], splash: [r,g,b] } | null
    this._curDrop = [...(initialConfig.dropColor || [132, 174, 206])];
    this._curSplash = [...(initialConfig.splashColor || [192, 224, 248])];
    this.debugStroke = 'rgba(140, 184, 216, 0.35)';

    this._rafId = null;
    this._lastTime = 0;
    this._needsColliderSync = true;

    this._onResize = this._onResize.bind(this);
    this._onScroll = this._onScroll.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerLeave = this._onPointerLeave.bind(this);
    this._tick = this._tick.bind(this);

    this._setupListeners();
    this._resize();
    this.syncColliders();
    this._seedAndWarmup();
  }

  _setupListeners() {
    window.addEventListener('resize', this._onResize, { passive: true });
    window.addEventListener('scroll', this._onScroll, { passive: true });
    window.addEventListener('pointermove', this._onPointerMove, { passive: true });
    window.addEventListener('pointerleave', this._onPointerLeave, { passive: true });
  }

  destroy() {
    if (this._rafId) cancelAnimationFrame(this._rafId);
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('scroll', this._onScroll);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerleave', this._onPointerLeave);
  }

  _onResize() {
    this._resize();
    this._needsColliderSync = true;
  }

  _onScroll() {
    this._needsColliderSync = true;
  }

  _onPointerMove(e) {
    // A finger has no resting position, so a tap must not leave a hover behind
    if (e.pointerType === 'touch') return;
    this.pointer.x = e.clientX;
    this.pointer.y = e.clientY;
    this.pointer.active = true;
  }

  _onPointerLeave() {
    this.pointer.active = false;
    this.pointer.x = -9999;
    this.pointer.y = -9999;
  }

  _resize() {
    const sameWidth = this.width === window.innerWidth;
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    // Phone browsers grow and shrink the viewport as their toolbar hides. Keep the
    // tallest size seen, so the rain always reaches the bottom of the screen.
    this.canvasHeight =
      layeredQuery.matches && sameWidth ? Math.max(this.canvasHeight, this.height) : this.height;
    if (this.layered !== layeredQuery.matches) {
      this.layered = layeredQuery.matches;
      this.splashes = [];
      if (this.rainEnabled) this._seedDrops();
    }
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const canvas of [this.canvas, this.frontCanvas]) {
      const inUse = canvas === this.canvas || this.layered;
      canvas.width = inUse ? Math.floor(this.width * this.dpr) : 0;
      canvas.height = inUse ? Math.floor(this.canvasHeight * this.dpr) : 0;
      canvas.style.width = `${this.width}px`;
      canvas.style.height = `${this.canvasHeight}px`;
      const ctx = canvas.getContext('2d');
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
    }
  }

  setConfig(nextConfig, { debugStroke, resetWeather = false } = {}) {
    const modeChanged = nextConfig.mode && nextConfig.mode !== this.config.mode;
    this.config = { ...this.config, ...nextConfig };
    if (debugStroke) this.debugStroke = debugStroke;
    this._adjustDropPopulation();

    if (resetWeather || modeChanged) {
      this.splashes = [];
      this.rimSpots = [];
      this.drips = [];
      for (let i = 0; i < this.drops.length; i++) {
        this.drops[i].skipped.clear();
        this.drops[i].passed.clear();
      }
    }
  }

  setColorTint(tint) {
    this._tintTarget = tint || null;
  }

  setPaused(paused) {
    this.paused = paused;
    if (!paused) {
      this._lastTime = performance.now();
    }
  }

  setRainEnabled(enabled) {
    this.rainEnabled = enabled;
    if (enabled) {
      this._adjustDropPopulation();
      this.syncColliders();
    } else {
      // Restore full opacity on all blocks when rain is turned off
      document.querySelectorAll('[data-rain-block]').forEach((el) => {
        el.style.opacity = '1';
      });
    }
  }

  setDebug(show) {
    this.showDebug = show;
  }

  syncColliders() {
    const nodes = document.querySelectorAll('[data-rain-block], [data-rain-collider]');
    const next = [];
    const transitionMode = this.config.transitionMode || 'porosity';
    const blocks = [];

    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      const r = el.getBoundingClientRect();
      const isPermanent = el.hasAttribute('data-rain-collider') && !el.hasAttribute('data-rain-block');

      if (r.width < 4 || r.height < 4) continue;

      let shelter = 1;
      // The scroll ends on a post's last block, so it has nothing to make way for
      const isLast = !isPermanent && el.parentElement.classList.contains('article-close');
      if (!isPermanent) {
        if (!this.rainEnabled) {
          el.style.opacity = '1';
        } else {
          // Continuous reading-zone shelter: 1.0 in active reading space, smoothly ramping to 0.0 near edges
          // On phones a paragraph can fill the screen, so it fades by its last line, not its first
          const topShelter = this.layered
            ? isLast
              ? 1
              : smoothstep(FADE_END, FADE_START, r.bottom)
            : smoothstep(-24, 50, r.top);
          const bottomShelter = smoothstep(this.height - 6, this.height - 96, r.top);
          shelter = Math.min(topShelter, bottomShelter);
          el.style.opacity = (0.34 + 0.66 * shelter).toFixed(3);
        }
        blocks.push({ el, top: r.top, bottom: r.bottom, shelter, isLast });
        if (this.rainEnabled) {
          if (shelter <= 0.015) continue;
        }
      }

      if (r.bottom < -12 || r.top > this.height + 12) continue;

      const hovered =
        this.pointer.active &&
        this.pointer.x >= r.left &&
        this.pointer.x <= r.right &&
        this.pointer.y >= r.top &&
        this.pointer.y <= r.bottom;

      const effectiveRight =
        !isPermanent && transitionMode === 'curtain'
          ? r.left + r.width * shelter
          : r.right;

      next.push({
        id: i,
        el,
        isPermanent,
        shelter,
        left: r.left,
        right: r.right,
        effectiveRight,
        top: r.top,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
        hovered,
      });
    }
    // Pick the active reading lead symmetrically for both down- and up-scrolling:
    // the first block that hasn't started fading out at the top (top past the
    // shelter fade's midpoint), so the lead always matches what looks un-dimmed.
    // A block taller than the reading band falls back to the first block still
    // reaching into it (bottom >= 90px from top).
    const nextLeads = new Set();
    const LEAD_TOP = 13; // midpoint of the top shelter fade, smoothstep(-24, 50)
    let leadIndex = this.layered
      ? blocks.findIndex(
          (b) => (b.isLast || b.bottom >= (FADE_START + FADE_END) / 2) && b.top <= this.height - 48
        )
      : blocks.findIndex((b) => b.top >= LEAD_TOP && b.top <= this.height - 48);
    if (leadIndex === -1) {
      leadIndex = blocks.findIndex((b) => b.bottom >= 90 && b.top <= this.height - 48);
    }
    if (leadIndex !== -1) {
      const leadEl = blocks[leadIndex].el;
      nextLeads.add(leadEl);
      if (
        (leadEl.classList.contains('article-head') || leadEl.classList.contains('article-subhead')) &&
        blocks[leadIndex + 1]
      ) {
        nextLeads.add(blocks[leadIndex + 1].el);
      }
    }

    for (let i = 0; i < blocks.length; i++) {
      blocks[i].el.classList.toggle('is-rain-lead', nextLeads.has(blocks[i].el));
    }

    if (this.layered) this._syncLayered(blocks, next);

    // Reveal the quiet "Thanks for reading!" footer once the reader reaches the final paragraph or bottom of scroll
    const articleEnd = document.querySelector('[data-article-end]');
    if (articleEnd) {
      const bodyBlocks = document.querySelectorAll('.article-body [data-rain-block]');
      const lastBlock = bodyBlocks[bodyBlocks.length - 1];
      const atLastBlock = lastBlock && lastBlock.classList.contains('is-rain-lead');
      const nearBottom =
        window.scrollY > 40 &&
        window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 72;
      articleEnd.classList.toggle('is-visible', Boolean(atLastBlock || nearBottom));
    }

    // Shift active splashes with the exact DOM element they struck (zero floating during scroll)
    if (this.splashes.length > 0) {
      const topCache = new Map();
      for (let i = 0; i < this.splashes.length; i++) {
        const s = this.splashes[i];
        if (!s.anchorEl || !s.anchorEl.isConnected) continue;
        let curTop = topCache.get(s.anchorEl);
        if (curTop === undefined) {
          curTop = s.anchorEl.getBoundingClientRect().top;
          topCache.set(s.anchorEl, curTop);
        }
        const dy = curTop - s.anchorTop;
        if (dy !== 0) {
          s.y += dy;
          if (s.surfaceY !== null) s.surfaceY += dy;
          s.anchorTop = curTop;
        }
      }
    }

    this.colliders = next;
    this._needsColliderSync = false;
  }

  /** Layered mode: swap the block colliders for text-dimming rects and thin ledges. */
  _syncLayered(blocks, next) {
    next.length = 0;
    this.textRects = [];

    // Trim each block's padding so the gaps between paragraphs stay brighter
    const addText = (r, shelter) => {
      if (r.bottom < 0 || r.top > this.canvasHeight) return;
      this.textRects.push({ left: r.left + 12, right: r.right - 12, top: r.top + 9, bottom: r.bottom - 9, shelter });
    };
    for (const b of blocks) addText(b.el.getBoundingClientRect(), b.shelter);

    const header = document.querySelector('[data-rain-collider]');
    if (header) {
      const r = header.getBoundingClientRect();
      addText(r, 1);
    }

    const shelters = new Map(blocks.map((b) => [b.el, b.shelter]));
    const range = document.createRange();
    for (const el of document.querySelectorAll(LEDGE_SELECTOR)) {
      const box = el.getBoundingClientRect();
      if (box.bottom < 0 || box.top > this.height) continue;

      // The ledge is the first line of text itself, not the padded block around it
      range.selectNodeContents(el);
      let top = Infinity;
      let left = Infinity;
      let right = -Infinity;
      for (const line of range.getClientRects()) {
        if (line.width < 1) continue;
        if (top === Infinity) top = line.top;
        if (line.top > top + line.height * 0.5) break;
        left = Math.min(left, line.left);
        right = Math.max(right, line.right);
      }
      if (top === Infinity) continue;
      // Titles catch rain only where their text is. Paragraphs catch all of it, even
      // off-screen, or slanted drops would drift in from the side below the roof.
      if (el.matches('.article-para, .article-list-item')) {
        left = -Infinity;
        right = Infinity;
        // Still the roof once its first line has scrolled off: the rain stops out of sight
        top = Math.max(top, -9);
      }
      const shelter = shelters.get(el.closest('[data-rain-block]')) ?? 1;
      next.push(this._ledge(el, box.top, left, right, top + 1, shelter));
    }
  }

  _ledge(el, anchorTop, left, right, top, shelter) {
    return {
      id: el,
      el,
      anchorTop,
      left,
      right,
      effectiveRight: right,
      top,
      bottom: top + 1,
      width: right - left,
      height: 1,
      shelter,
      isPermanent: true,
      hovered: false,
    };
  }

  _textRectAt(x, y) {
    for (const r of this.textRects) {
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return r;
    }
    return null;
  }

  _targetDropCount() {
    if (this.layered) {
      const area = (this.width * this.canvasHeight) / (390 * 844);
      const scale = clamp(area, 0.7, 2.6) * (this.config.density / 1.3);
      this._brightTarget = Math.round(this.config.layered.bright * scale);
      return this._brightTarget + Math.round(this.config.layered.backdrop * scale);
    }
    const areaFactor = (this.width * this.height) / (1280 * 800);
    const base = 185 * clamp(areaFactor, 0.55, 2.2);
    return Math.round(base * clamp(this.config.density, 0.2, 2.5));
  }

  _seedDrops() {
    const target = this._targetDropCount();
    this.drops = [];
    for (let i = 0; i < target; i++) {
      // Stagger initial spawn heights above the sky so warmup fills the viewport organically
      const d = this._createSkyDrop();
      d.y = -Math.random() * (this.height * 1.15);
      this.drops.push(d);
    }
  }

  _seedAndWarmup() {
    this._seedDrops();

    // Pre-simulate ~1.6s of real sky rain so frame 1 is already physically authentic
    const step = 1 / 60;
    for (let f = 0; f < 96; f++) {
      this._update(step);
    }
  }

  _adjustDropPopulation() {
    if (!this.rainEnabled) return;
    const target = this._targetDropCount();
    while (this.drops.length < target) {
      this.drops.push(this._createSkyDrop());
    }
    if (this.drops.length > target) {
      this.drops.length = target;
    }
  }

  _brightCount() {
    return this.drops.reduce((n, d) => n + (d.backdrop ? 0 : 1), 0);
  }

  _recycleDrop(index) {
    if (this.rainEnabled) {
      // Keep the layer: bright drops live shorter, so a fresh pick would thin them out
      this.drops[index] = this._createSkyDrop(this.drops[index].backdrop);
    } else {
      this.drops.splice(index, 1);
    }
  }

  _isInsideCollider(x, y, pad = 0) {
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (
        x >= c.left - pad &&
        x <= c.effectiveRight + pad &&
        y >= c.top - pad &&
        y <= c.bottom + pad
      ) {
        return true;
      }
    }
    return false;
  }

  _isOccludedForDrop(x, y, drop) {
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (drop.passed.has(c.id)) continue;
      if (
        x >= c.left &&
        x <= c.effectiveRight &&
        y >= c.top &&
        y <= c.bottom
      ) {
        return true;
      }
    }
    return false;
  }

  _createSkyDrop(backdrop = this.layered && this._brightCount() >= this._brightTarget) {
    const slantRad = (this.config.slantDeg * Math.PI) / 180;
    const speedJitter = 0.8 + Math.random() * 0.4;
    const speedScale = backdrop ? this.config.layered.backdropSpeed : 1;
    const lengthScale = backdrop ? this.config.layered.backdropLength : 1;
    const vy = this.config.speed * speedJitter * speedScale;
    const vx = -Math.tan(slantRad) * vy;

    // Wide horizontal spawn span so slanted rain enters cleanly from top & windward side
    const slantSpan = Math.abs(Math.tan(slantRad) * this.height) + 140;
    const x =
      this.config.slantDeg >= 0
        ? -60 + Math.random() * (this.width + slantSpan)
        : -slantSpan + Math.random() * (this.width + slantSpan + 60);

    const y = -this.config.dropLength - Math.random() * 140;
    const depth = 0.72 + Math.random() * 0.36;

    return {
      x,
      y,
      vx,
      vy,
      backdrop,
      frontness: Math.random(), // falls in front of blocks whose shelter is below this
      speedScale,
      len: this.config.dropLength * lengthScale * (0.78 + Math.random() * 0.48),
      depth,
      mistFade: 1,
      skipped: new Set(),
      passed: new Set(),
    };
  }

  _spawnSplash(x, y, normalX, normalY, collider = null, scale = 1, alphaScale = 1) {
    const px = this.config.pixelSize;
    const hovered = Boolean(collider?.hovered);
    const bounce = this.config.splashBounciness * scale;
    const snappedSurfaceY = Math.floor(y / px) * px;

    const anchorEl = collider?.el || null;
    const anchorTop = collider?.anchorTop ?? collider?.top ?? null;

    // Ultra-brief 1-cell contact glint at the exact split point
    this.splashes.push({
      x,
      y: snappedSurfaceY,
      vx: 0,
      vy: 0,
      surfaceY: snappedSurfaceY,
      surfaceLeft: collider ? collider.left : -Infinity,
      surfaceRight: collider ? (collider.effectiveRight ?? collider.right) : Infinity,
      anchorEl,
      anchorTop,
      landed: true,
      life: 0,
      maxLife: 0.09,
      hovered,
      alphaScale,
      isOrigin: true,
    });

    if (normalY < 0) {
      // Top edge: clean pixel-separated twin split (1 cell left/right, 1 cell up)
      // that arcs 2–4 pixel rows high, lands on the ledge (or spills off the corner!), and fades
      const spread = (34 + Math.random() * 22) * bounce;
      const lift = -(58 + Math.random() * 28) * bounce;
      const slantBias = -Math.sin((this.config.slantDeg * Math.PI) / 180) * 10;

      for (const dir of [-1, 1]) {
        this.splashes.push({
          x: x + dir * px,
          y: snappedSurfaceY - px,
          vx: dir * (spread * (0.88 + Math.random() * 0.24)) + slantBias,
          vy: lift * (0.9 + Math.random() * 0.2),
          surfaceY: snappedSurfaceY,
          surfaceLeft: collider ? collider.left : -Infinity,
          surfaceRight: collider ? (collider.effectiveRight ?? collider.right) : Infinity,
          anchorEl,
          anchorTop,
          landed: false,
          life: 0,
          maxLife: 0.44,
          landLife: 0,
          maxLandLife: hovered ? 0.22 : 0.15,
          hovered,
          alphaScale,
          isOrigin: false,
        });
      }
    } else {
      // Windward side wall: clean 1-cell separated outward split (upper arc + lower graze)
      const snappedX = Math.floor(x / px) * px + normalX * px;
      this.splashes.push({
        x: snappedX,
        y: snappedSurfaceY - px,
        vx: normalX * (32 + Math.random() * 20) * bounce,
        vy: -(38 + Math.random() * 22) * bounce,
        surfaceY: null,
        surfaceLeft: -Infinity,
        surfaceRight: Infinity,
        anchorEl,
        anchorTop,
        landed: false,
        life: 0,
        maxLife: 0.24,
        hovered,
        alphaScale,
        isOrigin: false,
      });
      this.splashes.push({
        x: snappedX,
        y: snappedSurfaceY + px,
        vx: normalX * (18 + Math.random() * 14) * bounce,
        vy: (14 + Math.random() * 22) * bounce,
        surfaceY: null,
        surfaceLeft: -Infinity,
        surfaceRight: Infinity,
        anchorEl,
        anchorTop,
        landed: false,
        life: 0,
        maxLife: 0.2,
        hovered,
        alphaScale,
        isOrigin: false,
      });
    }

    if (this.splashes.length > 480) {
      this.splashes.splice(0, this.splashes.length - 480);
    }
  }

  _addRimSpot(x, y, side, hovered = false) {
    const px = this.config.pixelSize;
    const snappedX = Math.round(x / px) * px;
    const snappedY = Math.round(y / px) * px;

    this.rimSpots.push({
      x: snappedX,
      y: snappedY,
      side,
      life: 0,
      maxLife: this.config.rimDecay * (hovered ? 1.35 : 0.78 + Math.random() * 0.44),
      hovered,
    });

    if (this.rimSpots.length > 560) {
      this.rimSpots.splice(0, this.rimSpots.length - 560);
    }
  }

  _maybeSpawnRunoffDrip(hitX, collider) {
    if (!this.config.enableRunoffDrips) return;
    if (this.drips.length > 90) return;
    if (Math.random() > (this.config.runoffDripChance ?? 0.2)) return;

    // Drip falls visibly from the bottom edge of the upper collider.
    // In roofRunoff mode, distribute drips mostly across the bottom rim (biased toward downwind half)
    // so cards directly underneath receive natural, visible falling drops!
    let dripX;
    if (this.config.mode === 'roofRunoff') {
      // Blend between where the rain hit and the downwind side of the card's bottom edge
      const downwindBias = this.config.slantDeg >= 0 ? 0.35 : 0.65;
      const randomAlongBottom = collider.left + collider.width * (0.06 + Math.random() * 0.88);
      dripX = hitX * 0.35 + randomAlongBottom * 0.65;
      if (Math.random() < 0.28) {
        // Extra corner drips
        dripX =
          this.config.slantDeg >= 0
            ? collider.left + Math.random() * 14
            : collider.right - Math.random() * 14;
      }
      dripX = clamp(dripX, collider.left + 2, collider.right - 2);
      void downwindBias;
    } else {
      // Subtle corner drip in depthPass mode
      dripX =
        this.config.slantDeg >= 0
          ? collider.left + Math.random() * 10
          : collider.right - Math.random() * 10;
    }

    this.drips.push({
      sourceId: collider.id,
      x: dripX,
      y: collider.bottom + 1,
      vx: -Math.tan((this.config.slantDeg * Math.PI) / 180) * 32,
      vy: 68 + Math.random() * 55,
      gravity: 420,
      life: 0,
      maxLife: 2.2,
      hovered: collider.hovered,
    });
  }

  start() {
    this._lastTime = performance.now();
    this._rafId = requestAnimationFrame(this._tick);
  }

  _tick(now) {
    this._rafId = requestAnimationFrame(this._tick);

    const rawDt = (now - this._lastTime) / 1000;
    this._lastTime = now;
    const dt = Math.min(rawDt, 0.05);

    if (this._needsColliderSync) {
      this.syncColliders();
    } else if (this.pointer.active) {
      for (let i = 0; i < this.colliders.length; i++) {
        const c = this.colliders[i];
        c.hovered =
          this.pointer.x >= c.left &&
          this.pointer.x <= c.right &&
          this.pointer.y >= c.top &&
          this.pointer.y <= c.bottom;
      }
    }

    if (!this.paused) {
      this._update(dt);
    }
    this._render();
  }

  _update(dt) {
    const slantRad = (this.config.slantDeg * Math.PI) / 180;
    const tanSlant = Math.tan(slantRad);
    const windwardRight = this.config.slantDeg >= 0;
    const passChance = this.config.mode === 'depthPass' ? this.config.passThroughChance ?? 0.4 : 0;
    const transitionMode = this.config.transitionMode || 'porosity';

    // Smoothly interpolate active rain colors toward hovered model tint (or back to theme base)
    const targetDrop = this._tintTarget ? this._tintTarget.drop : this.config.dropColor;
    const targetSplash = this._tintTarget ? this._tintTarget.splash : this.config.splashColor;
    const lerpRate = Math.min(1, dt * 7);
    for (let c = 0; c < 3; c++) {
      this._curDrop[c] += (targetDrop[c] - this._curDrop[c]) * lerpRate;
      this._curSplash[c] += (targetSplash[c] - this._curSplash[c]) * lerpRate;
    }

    // 1. Update sky raindrops (iterate backwards so storm-clearing splice is safe)
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      const targetVy = this.config.speed * d.speedScale * (0.8 + (d.depth - 0.72) * 0.9);
      d.vy += (targetVy - d.vy) * 0.15;
      d.vx = -tanSlant * d.vy;
      if (d.mistFade < 1) {
        d.mistFade = Math.min(1, d.mistFade + dt * 5.2);
      }

      const x0 = d.x;
      const y0 = d.y;
      const x1 = x0 + d.vx * dt;
      const y1 = y0 + d.vy * dt;

      let hit = false;

      if (this.layered) {
        for (const c of d.backdrop ? [] : this.colliders) {
          if (y0 > c.top || y1 < c.top || d.frontness > c.shelter) continue;
          const ix = x0 + (x1 - x0) * ((c.top - y0) / (y1 - y0 || 1));
          if (ix < c.left || ix > c.right) continue;
          this._spawnSplash(ix, c.top, 0, -1, c, this.config.layered.splashScale);
          hit = true;
          break;
        }
        if (hit || y1 > this.canvasHeight + 60 || x1 < -180 || x1 > this.width + 180) {
          this._recycleDrop(i);
        } else {
          d.x = x1;
          d.y = y1;
        }
        continue;
      }

      // Optional cursor umbrella collision (only in open air)
      if (
        this.config.cursorUmbrella &&
        this.pointer.active &&
        !this._isInsideCollider(this.pointer.x, this.pointer.y, 0)
      ) {
        const uy = this.pointer.y - 10;
        const halfW = 18;
        if (y0 <= uy && y1 >= uy) {
          const t = (uy - y0) / (y1 - y0 || 1);
          const ix = x0 + (x1 - x0) * t;
          if (ix >= this.pointer.x - halfW && ix <= this.pointer.x + halfW) {
            this._spawnSplash(
              ix,
              uy,
              0,
              -1,
              { left: this.pointer.x - halfW, right: this.pointer.x + halfW, hovered: true },
              0.9
            );
            this._recycleDrop(i);
            hit = true;
          }
        }
      }

      if (hit) continue;

      // Check DOM colliders
      for (let j = 0; j < this.colliders.length; j++) {
        const c = this.colliders[j];

        if (d.skipped.has(c.id) || d.passed.has(c.id)) {
          continue;
        }

        // If drop is already inside an active collider (e.g. from fast scroll), recycle silently
        if (x0 > c.left && x0 < c.effectiveRight && y0 > c.top && y0 < c.bottom) {
          this._recycleDrop(i);
          hit = true;
          break;
        }

        // Top edge intersection
        if (y0 <= c.top && y1 >= c.top) {
          const t = (c.top - y0) / (y1 - y0 || 1);
          const ix = x0 + (x1 - x0) * t;
          if (ix >= c.left && ix <= c.effectiveRight) {
            // Gradual Porosity / Soft Mist: transitioning blocks (shelter < 1) let a fraction of rain pass in front
            if (
              !c.isPermanent &&
              c.shelter < 0.99 &&
              (transitionMode === 'porosity' || transitionMode === 'mist')
            ) {
              if (Math.random() > c.shelter) {
                d.passed.add(c.id);
                if (transitionMode === 'mist') d.mistFade = 0.22;
                continue;
              }
            }

            if (passChance > 0 && Math.random() < passChance) {
              d.skipped.add(c.id);
              continue;
            }
            const splashAlpha = transitionMode === 'mist' ? Math.max(0.25, c.shelter) : 1;
            this._spawnSplash(ix, c.top, 0, -1, c, 1, splashAlpha);
            this._maybeSpawnRunoffDrip(ix, c);
            this._recycleDrop(i);
            hit = true;
            break;
          }
        }

        // Windward side edge intersection
        if (windwardRight && x0 >= c.effectiveRight && x1 <= c.effectiveRight) {
          const t = (c.effectiveRight - x0) / (x1 - x0 || 1);
          const iy = y0 + (y1 - y0) * t;
          if (iy >= c.top && iy <= c.bottom) {
            if (
              !c.isPermanent &&
              c.shelter < 0.99 &&
              (transitionMode === 'porosity' || transitionMode === 'mist')
            ) {
              if (Math.random() > c.shelter) {
                d.passed.add(c.id);
                if (transitionMode === 'mist') d.mistFade = 0.22;
                continue;
              }
            }
            if (passChance > 0 && Math.random() < passChance) {
              d.skipped.add(c.id);
              continue;
            }
            const splashAlpha = transitionMode === 'mist' ? Math.max(0.25, c.shelter) : 1;
            this._spawnSplash(c.effectiveRight, iy, 1, 0, c, 1, splashAlpha);
            this._recycleDrop(i);
            hit = true;
            break;
          }
        } else if (!windwardRight && x0 <= c.left && x1 >= c.left) {
          const t = (c.left - x0) / (x1 - x0 || 1);
          const iy = y0 + (y1 - y0) * t;
          if (iy >= c.top && iy <= c.bottom) {
            if (passChance > 0 && Math.random() < passChance) {
              d.skipped.add(c.id);
              continue;
            }
            const splashAlpha = transitionMode === 'mist' ? Math.max(0.25, c.shelter) : 1;
            this._spawnSplash(c.left, iy, -1, 0, c, 1, splashAlpha);
            this._recycleDrop(i);
            hit = true;
            break;
          }
        }
      }

      if (hit) continue;

      d.x = x1;
      d.y = y1;

      if (d.y > this.height + 40 || d.x < -180 || d.x > this.width + 180) {
        this._recycleDrop(i);
      }
    }

    // 2. Update runoff drips — AND collide them physically with lower cards!
    for (let i = this.drips.length - 1; i >= 0; i--) {
      const dr = this.drips[i];
      dr.life += dt;
      if (dr.life >= dr.maxLife) {
        this.drips.splice(i, 1);
        continue;
      }

      const x0 = dr.x;
      const y0 = dr.y;
      dr.vy += dr.gravity * dt;
      const x1 = x0 + dr.vx * dt;
      const y1 = y0 + dr.vy * dt;

      let collided = false;
      for (let j = 0; j < this.colliders.length; j++) {
        const c = this.colliders[j];
        if (c.id === dr.sourceId) continue;

        if (y0 <= c.top && y1 >= c.top) {
          const t = (c.top - y0) / (y1 - y0 || 1);
          const ix = x0 + (x1 - x0) * t;
          if (ix >= c.left && ix <= c.right) {
            this._spawnSplash(ix, c.top, 0, -1, c, 0.92);
            this._addRimSpot(ix, c.top, 'top', c.hovered);
            // Cascade runoff down another level if in roofRunoff mode
            if (this.config.mode === 'roofRunoff' && Math.random() < 0.35) {
              this._maybeSpawnRunoffDrip(ix, c);
            }
            this.drips.splice(i, 1);
            collided = true;
            break;
          }
        }
      }

      if (collided) continue;

      dr.x = x1;
      dr.y = y1;
      if (dr.y > this.height + 24) {
        this.drips.splice(i, 1);
      }
    }

    // 3. Update split water droplets: arc -> land on surface (or spill past corner) -> rest & fade
    const gravity = 560;
    for (let i = this.splashes.length - 1; i >= 0; i--) {
      const s = this.splashes[i];

      if (s.isOrigin) {
        s.life += dt;
        if (s.life >= s.maxLife) this.splashes.splice(i, 1);
        continue;
      }

      if (s.landed) {
        s.landLife += dt;
        if (s.landLife >= s.maxLandLife) this.splashes.splice(i, 1);
        continue;
      }

      s.life += dt;
      if (s.life >= s.maxLife) {
        this.splashes.splice(i, 1);
        continue;
      }

      s.vy += gravity * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;

      // Only land if still horizontally over the card's top ledge; otherwise spill cleanly off the corner!
      if (
        s.surfaceY !== null &&
        s.vy > 0 &&
        s.y >= s.surfaceY &&
        s.x >= s.surfaceLeft &&
        s.x <= s.surfaceRight
      ) {
        s.y = s.surfaceY;
        s.vx = 0;
        s.vy = 0;
        s.landed = true;
        s.landLife = 0;
      }
    }

    // 4. Update rim wetness spots
    for (let i = this.rimSpots.length - 1; i >= 0; i--) {
      const r = this.rimSpots[i];
      r.life += dt;
      if (r.life >= r.maxLife) {
        this.rimSpots.splice(i, 1);
      }
    }
  }

  _render() {
    let ctx = this.ctx;
    if (this.layered) this.frontCtx.clearRect(0, 0, this.width, this.canvasHeight);
    ctx.clearRect(0, 0, this.width, this.canvasHeight);

    const px = this.config.pixelSize;
    const dr = Math.round(this._curDrop[0]);
    const dg = Math.round(this._curDrop[1]);
    const db = Math.round(this._curDrop[2]);
    const sr = Math.round(this._curSplash[0]);
    const sg = Math.round(this._curSplash[1]);
    const sb = Math.round(this._curSplash[2]);
    const [rr, rg, rb] = this.config.rimColor;
    const [shr, shg, shb] = this.config.shadowColor || [4, 7, 11];
    const shadowStrength = this.config.shadowStrength ?? 0.65;
    const shadowStyle = this.config.shadowStyle || 'none';

    // Determine hard pixel shadow offset if using a pixel-shadow style
    let shDx = 0;
    let shDy = 0;
    let shScale = 1;
    const useHardShadow =
      shadowStyle === 'harshPixel' || shadowStyle === 'deepOffset' || shadowStyle === 'castLeft';
    if (shadowStyle === 'harshPixel') {
      shDx = px;
      shDy = px;
      shScale = 1.0;
    } else if (shadowStyle === 'deepOffset') {
      shDx = px * 2;
      shDy = px * 2;
      shScale = 0.85;
    } else if (shadowStyle === 'castLeft') {
      shDx = -px;
      shDy = px * 2;
      shScale = 0.78;
    }

    const useSoftShadow = shadowStyle === 'softBlur';

    // 1. Optional debug outlines
    if (this.showDebug) {
      ctx.save();
      ctx.strokeStyle = this.debugStroke;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      for (let i = 0; i < this.colliders.length; i++) {
        const c = this.colliders[i];
        ctx.strokeRect(
          Math.round(c.left) + 0.5,
          Math.round(c.top) + 0.5,
          Math.round((c.effectiveRight ?? c.right) - c.left),
          Math.round(c.height)
        );
      }
      ctx.restore();
    }

    if (useSoftShadow) {
      ctx.save();
      ctx.shadowColor = `rgba(${shr}, ${shg}, ${shb}, ${(shadowStrength * 0.95).toFixed(3)})`;
      ctx.shadowBlur = px * 2.2;
      ctx.shadowOffsetX = px * 0.8;
      ctx.shadowOffsetY = px * 1.1;
    }

    // 2. Render falling pixelated rain drops (classic per-segment quantized shimmer)
    const slantRad = (this.config.slantDeg * Math.PI) / 180;
    const tanSlant = Math.tan(slantRad);

    for (let i = 0; i < this.drops.length; i++) {
      const d = this.drops[i];
      const layerAlpha = this.layered
        ? d.backdrop
          ? this.config.layeredAlpha.backdrop
          : this.config.layeredAlpha.bright
        : this.config.dropAlpha;
      const baseAlpha = layerAlpha * d.depth * (d.mistFade ?? 1);
      const steps = Math.max(2, Math.round(d.len / px));

      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        const sy = d.y - s * px;
        const sx = d.x + s * px * tanSlant;

        // Guarantee 100% dry active interiors, while letting passed-through drops fall visibly in front
        if (!this.layered && this._isOccludedForDrop(sx, sy, d)) continue;

        const gx = Math.floor(sx / px) * px;
        const gy = Math.floor(sy / px) * px;
        let tailAlpha = baseAlpha * (1 - t * 0.8);
        if (this.layered) {
          ctx = this.ctx;
          const text = this._textRectAt(gx, gy);
          if (text && !d.backdrop && d.frontness > text.shelter) {
            ctx = this.frontCtx;
          } else if (text) {
            tailAlpha *= d.backdrop
              ? this.config.layeredAlpha.backdropBehindText
              : this.config.layeredAlpha.brightBehindText;
          }
        }
        if (tailAlpha <= 0.02) continue;

        if (useHardShadow && (!this.layered || !d.backdrop)) {
          const sgx = gx + shDx;
          const sgy = gy + shDy;
          if (this.layered || !this._isOccludedForDrop(sgx + px * 0.5, sgy + px * 0.5, d)) {
            const sa = Math.min(0.9, tailAlpha * shadowStrength * shScale * 1.45);
            ctx.fillStyle = `rgba(${shr}, ${shg}, ${shb}, ${sa.toFixed(3)})`;
            ctx.fillRect(sgx, sgy, px, px);
          }
        }

        ctx.fillStyle = `rgba(${dr}, ${dg}, ${db}, ${tailAlpha.toFixed(3)})`;
        ctx.fillRect(gx, gy, px, px);
      }
    }

    // 3. Render wet rim cells along card edges
    for (let i = 0; i < this.rimSpots.length; i++) {
      const r = this.rimSpots[i];
      const progress = r.life / r.maxLife;
      const easeOut = (1 - progress) * (1 - progress);
      const alpha = easeOut * (r.hovered ? 0.68 : 0.44);
      if (alpha <= 0.02) continue;

      const color = r.hovered ? [sr, sg, sb] : [rr, rg, rb];
      ctx.fillStyle = `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${alpha.toFixed(3)})`;
      ctx.fillRect(r.x, r.y, px, px);
    }

    // 4. Render falling runoff drips
    for (let i = 0; i < this.drips.length; i++) {
      const drp = this.drips[i];
      if (this._isInsideCollider(drp.x, drp.y, 0)) continue;

      const alpha = (1 - drp.life / drp.maxLife) * (drp.hovered ? 0.92 : 0.75);
      if (alpha <= 0.02) continue;

      const gx = Math.floor(drp.x / px) * px;
      const gy = Math.floor(drp.y / px) * px;
      ctx.fillStyle = `rgba(${sr}, ${sg}, ${sb}, ${alpha.toFixed(3)})`;
      ctx.fillRect(gx, gy, px, px);

      if (!this._isInsideCollider(drp.x, drp.y - px, 0)) {
        ctx.fillStyle = `rgba(${rr}, ${rg}, ${rb}, ${(alpha * 0.45).toFixed(3)})`;
        ctx.fillRect(gx, gy - px, px, px);
      }
    }

    if (this.layered) ctx = this.frontCtx;

    // 5. Render split water droplets (strictly locked to the same `px` pixel grid at all times)
    for (let i = 0; i < this.splashes.length; i++) {
      const s = this.splashes[i];
      const gx = Math.floor(s.x / px) * px;
      const gy = Math.floor(s.y / px) * px;

      let alpha = 0;
      if (s.isOrigin) {
        const p = s.life / s.maxLife;
        alpha = (1 - p) * (1 - p) * this.config.splashAlpha * 0.72;
      } else if (s.landed) {
        const p = s.landLife / s.maxLandLife;
        alpha = (1 - p) * (1 - p) * this.config.splashAlpha * (s.hovered ? 0.92 : 0.72);
      } else {
        const p = s.life / s.maxLife;
        alpha = Math.min(1, (1 - p * 0.55) * this.config.splashAlpha * (s.hovered ? 1.0 : 0.88));
      }

      alpha *= s.alphaScale ?? 1;
      if (alpha <= 0.02) continue;

      if (useHardShadow) {
        const sgx = gx + shDx;
        const sgy = gy + shDy;
        const sa = Math.min(0.9, alpha * shadowStrength * shScale);
        ctx.fillStyle = `rgba(${shr}, ${shg}, ${shb}, ${sa.toFixed(3)})`;
        ctx.fillRect(sgx, sgy, px, px);
      }

      ctx.fillStyle = `rgba(${sr}, ${sg}, ${sb}, ${alpha.toFixed(3)})`;
      ctx.fillRect(gx, gy, px, px);
    }

    if (useSoftShadow) {
      ctx.restore();
    }
  }
}
