// IRON ROW scroll film: the exploded stack is named layer by layer (leader lines), collapses into the burger (k1), then the camera orbits it (k2).
// A pinned stage: a frame canvas for the two clips; each hold plays a living looping video on the frame box (its still underneath is poster and fallback).
// Timeline: hold1, k1, hold2, k2, hold3. One rAF loop; the canvas redraws only when its frame or camera changes.
(function () {
  const F = window.FILM, I = window.I18N, html = document.documentElement;

  // reduced motion: the play button on the hero's first frame turns motion on, and the hero film plays
  const heroPlay = document.querySelector(".hero-play"), motionBtn = document.getElementById("motionBtn");
  if (heroPlay && motionBtn) heroPlay.addEventListener("click", () => { if (html.dataset.motion === "off") motionBtn.click(); });
  const root = document.getElementById("film"), stage = document.getElementById("stage");
  const cv = document.getElementById("frames"), ctx = cv.getContext("2d", { alpha: false });
  const stills = [...root.querySelectorAll(".still")], loops = [...root.querySelectorAll("video.loop")], texts = [...root.querySelectorAll(".stxt")];
  const leads = document.getElementById("leads"), calls = [...document.querySelectorAll("#calls li")], hint = document.getElementById("hint");
  const N = F.frames, RTL = I.rtl;
  const portrait = matchMedia("(max-aspect-ratio: 1/1)");
  let kind = portrait.matches ? "m" : "d";
  // frames live in sprite atlases: 8 frames per webp (4 x 2), so a clip is 16 requests (GitHub Pages 503s on bursts of tiny files).
  // Atlases are fetched as compressed blobs and decoded off the main thread (createImageBitmap), only ±2 around the playhead.
  const PER = 8, COLS = 4, NA = Math.ceil(N / PER), FW = { d: 1920, m: 1280 }, FH = { d: 1080, m: 720 };
  // decode the whole current clip ahead (a wheel notch never waits for a decode); low-memory devices keep a ±4 window
  const WIN = (navigator.deviceMemory || 8) >= 8 ? NA : 4;
  const blobs = { d: { k1: [], k2: [] }, m: { k1: [], k2: [] } };
  const bmps = { d: { k1: [], k2: [] }, m: { k1: [], k2: [] } };
  const pad3 = (n) => String(n).padStart(3, "0");
  const url = (k, c, a) => `film/${k}/${c}_a${String(a).padStart(2, "0")}.webp`;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ss = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;

  // ---------- loading: k1 first (with the 0-100 loader), then k2; all after window load so the hero still paints first ----------
  const ldN = document.getElementById("ldN"), ldBar = document.getElementById("ldBar"), loader = document.getElementById("loader");
  let queue = [], active = 0, k1Done = 0, p2kind = "";
  async function fetchAtlas(k, c, a) {
    for (let t = 0; t < 4; t++) {
      try { const r = await fetch(url(k, c, a), { cache: "force-cache" }); if (r.ok) return await r.blob(); } catch (e) {}
      await new Promise((r) => setTimeout(r, 600 * (t + 1))); // a transient 503 gets retried
    }
    return null;
  }
  function pump() {
    while (active < 3 && queue.length) {
      const q = queue.shift();
      if (blobs[q.k][q.c][q.a]) continue;
      active++;
      fetchAtlas(q.k, q.c, q.a).then((bl) => {
        active--;
        if (bl) blobs[q.k][q.c][q.a] = bl;
        if (q.c === "k1" && q.k === kind) { k1Done++; progress(); }
        want(); pump();
      });
    }
  }
  function progress() {
    const p = Math.min(100, Math.round((k1Done / NA) * 100));
    ldN.textContent = pad3(p); ldBar.style.width = p + "%";
    if (p >= 100 && p2kind !== kind) { p2kind = kind; loader.classList.add("done"); phase2(); }
  }
  function phase1() {
    queue = []; k1Done = 0;
    for (let a = 0; a < NA; a++) { if (blobs[kind].k1[a]) k1Done++; else queue.push({ k: kind, c: "k1", a }); }
    progress(); pump();
  }
  function phase2() {
    preloadLoops();
    for (let a = 0; a < NA; a++) if (!blobs[kind].k2[a]) queue.push({ k: kind, c: "k2", a });
    pump();
  }
  let head = { c: "k1", f: 1 }, order = [], decoding = 0;
  // decode the atlases around the playhead, nearest first, two at a time; release the rest
  function want() {
    const ac = (head.f - 1) / PER | 0, list = [];
    for (let d = 0; d <= WIN; d++) for (const a of d ? [ac + d, ac - d] : [ac]) if (a >= 0 && a < NA) list.push([head.c, a]);
    if (head.c === "k1" && ac >= NA - 3) list.push(["k2", 0]);
    if (head.c === "k2" && ac <= 2) list.push(["k1", NA - 1]);
    const keep = new Set(list.map(([c, a]) => c + a));
    for (const c of ["k1", "k2"]) for (let a = 0; a < NA; a++) {
      const B = bmps[kind][c];
      if (!keep.has(c + a) && B[a] && B[a] !== "busy") { B[a].close(); B[a] = null; }
    }
    order = list; pumpDecode();
  }
  function pumpDecode() {
    for (const [c, a] of order) {
      if (decoding >= 2) return;
      const B = bmps[kind][c];
      if (B[a] || !blobs[kind][c][a]) continue;
      B[a] = "busy"; decoding++; const k = kind;
      createImageBitmap(blobs[k][c][a]).then((bm) => {
        if (bmps[k][c][a] === "busy" && order.some(([cc, aa]) => cc === c && aa === a)) { bmps[k][c][a] = bm; lastKey = ""; } else { bm.close(); bmps[k][c][a] = null; }
      }, () => (bmps[k][c][a] = null)).finally(() => { decoding--; pumpDecode(); });
    }
  }

  // ---------- stills: b1 is in the HTML (LCP); b2 and b3 are set after load and decoded before they are needed ----------
  function loadStills() {
    const set = (i, s1920, s3840) => {
      const im = stills[i]; if (im.dataset.set) return; im.dataset.set = "1";
      if (s3840) im.srcset = `${s1920} 1920w, ${s3840} 3840w`;
      im.src = s1920; im.dataset.ready = "0";
      (im.decode ? im.decode() : Promise.resolve()).then(() => (im.dataset.ready = "1"), () => (im.dataset.ready = "1"));
    };
    set(1, "img/b2-1920.webp", "img/b2-3840.webp");
    set(2, "img/b3-1920.webp", "");
  }

  // ---------- camera: where the 16:9 frame sits on the stage for each hold (computed from the subject box, never hand-tuned) ----------
  let vw = 0, vh = 0, dpr = 1, lastKey = "", rects = {};
  function camFor(k) {
    const [x0, y0, x1, y1] = F.subj[k], sw = x1 - x0, sh = (y1 - y0) * 9 / 16;
    let ax, ay, aw, ah;   // the area the subject must fit, in LTR
    if (kind === "d") {
      const top = Math.max(76, vh * 0.09), bot = vh * 0.05;
      if (k === 1) { const lab = clamp(vw * 0.2, 230, 330); ax = vw * 0.37; aw = vw - lab - 56 - ax; ay = top; ah = vh - top - bot; }
      else { ax = vw * 0.46; aw = vw - 64 - ax; ay = top + vh * 0.04; ah = (vh - top - bot) * 0.86; }
    } else {
      const top = 70;
      if (k === 1) { const lab = clamp(vw * 0.31, 108, 200); ax = 10; aw = vw - lab - 18 - ax; ay = top; ah = vh * 0.5 - top; }
      else { ax = 14; aw = vw - 28; ay = top + 10; ah = vh * 0.56 - top - 10; }
    }
    const S = Math.min(aw / sw, ah / sh);              // frame width in CSS px
    const H = S * 9 / 16;
    const scx = ax + aw / 2, scy = ay + ah / 2;       // the subject centre goes to the centre of its area
    let x = scx - ((x0 + x1) / 2) * S, y = scy - ((y0 + y1) / 2) * H;
    if (RTL) x = vw - (x + S);                         // RTL mirrors the camera, never the image
    return { x, y, w: S, h: H };
  }
  function size() {
    vw = stage.clientWidth; vh = stage.clientHeight;
    dpr = Math.min(window.devicePixelRatio || 1, kind === "m" ? 3 : 2);
    cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    rects = { 1: camFor(1), 2: camFor(2), 3: camFor(3) };
    stills.forEach((im, i) => { const r = rects[i + 1]; im.sizes = Math.round(r.w) + "px"; });
    loops.forEach((v, i) => { const r = rects[i + 1]; Object.assign(v.style, { left: r.x + "px", top: r.y + "px", width: r.w + "px", height: r.h + "px" }); });
    // phones: the hero film also orbits the finished burger (a wider subject), so its box is centred and wide enough that the whole burger stays on screen
    if (kind === "m") {
      const r = rects[1], w = Math.max(r.w, (vw - 28) / 0.64), h = w * 9 / 16;
      Object.assign(loops[0].style, { left: (vw - w) / 2 + "px", top: Math.max(66, r.y + r.h / 2 - h / 2 - 15) + "px", width: w + "px", height: h + "px" });
    }
    lastKey = ""; layout(); fitTexts(); placeTexts();
  }

  // the frame itself if its atlas is decoded, else the nearest decoded frame
  const ready = (c, a) => { const b = bmps[kind][c][a]; return b && b !== "busy"; };
  function nearest(c, f) {
    for (let d = 0; d < N; d++) { if (f - d >= 1 && ready(c, (f - d - 1) / PER | 0)) return f - d; if (f + d <= N && ready(c, (f + d - 1) / PER | 0)) return f + d; }
    return 0;
  }
  let drawn = "";
  function fade(r) {
    // the frame edge melts into the stage colour (the stills carry the same CSS mask)
    const fx = r.w * 0.13, fy = r.h * 0.085, X = r.x * dpr, Y = r.y * dpr, W = r.w * dpr, H = r.h * dpr;
    const side = (x0, y0, x1, y1, rx, ry, rw, rh) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, F.field); g.addColorStop(1, F.field + "00"); ctx.fillStyle = g; ctx.fillRect(rx, ry, rw, rh); };
    side(X, 0, X + fx * dpr, 0, X, Y, fx * dpr, H);
    side(X + W, 0, X + W - fx * dpr, 0, X + W - fx * dpr, Y, fx * dpr, H);
    side(0, Y, 0, Y + fy * dpr, X, Y, W, fy * dpr);
    side(0, Y + H, 0, Y + H - fy * dpr, X, Y + H - fy * dpr, W, fy * dpr);
  }
  function draw(c, f, r) {
    if (head.c !== c || ((head.f - 1) / PER | 0) !== ((f - 1) / PER | 0)) { head = { c, f }; want(); } else head.f = f;
    const ff = nearest(c, f); if (!ff) return;
    const key = kind + c + ff + "_" + vw + "x" + vh + "_" + r.x.toFixed(1) + "," + r.y.toFixed(1) + "," + r.w.toFixed(1);
    if (key === lastKey) return;
    lastKey = key; drawn = c + ":" + ff;
    const im = bmps[kind][c][(ff - 1) / PER | 0], j = (ff - 1) % PER, fw = FW[kind], fh = FH[kind];
    ctx.fillStyle = F.field; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.drawImage(im, (j % COLS) * fw, (j / COLS | 0) * fh, fw, fh, r.x * dpr, r.y * dpr, r.w * dpr, r.h * dpr);
    fade(r);
  }

  // ---------- timeline ----------
  let segs = [], total = 1, top0 = 0;
  const holdIdx = {};
  function layout() {
    top0 = root.getBoundingClientRect().top + window.scrollY;
    total = Math.max(1, root.offsetHeight - vh);
    const u = vh / 100, L = F.seg[kind].map((x) => x * u), sum = L.reduce((a, b) => a + b, 0), k = total / sum;
    segs = [{ t: "hold", k: 1 }, { t: "clip", c: "k1" }, { t: "hold", k: 2 }, { t: "clip", c: "k2" }, { t: "hold", k: 3 }];
    let s = 0; segs.forEach((g, i) => { g.len = L[i] * k; g.s = s; s += g.len; if (g.t === "hold") holdIdx[g.k] = i; });
  }
  function locate(y) {
    const t = clamp(y, 0, total);
    for (let i = 0; i < segs.length; i++) { const g = segs[i]; if (t < g.s + g.len || i === segs.length - 1) return { i, p: clamp((t - g.s) / g.len) }; }
  }

  // ---------- chapter dots ----------
  const dotsOl = root.querySelector(".dots ol");
  dotsOl.innerHTML = [1, 2, 3].map((k) => `<li><button type="button" data-k="${k}" aria-label="${I.t("stageN", { n: k, t: I.t("s" + k) }).replace(/"/g, "&quot;")}"></button></li>`).join("");
  const dotBtns = [...dotsOl.querySelectorAll("button")];
  dotsOl.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const g = segs[holdIdx[+b.dataset.k]];
    window.scrollTo({ top: top0 + g.s + g.len * (b.dataset.k === "1" ? 0.9 : 0.5), behavior: html.dataset.motion === "off" ? "auto" : "smooth" });
  });

  // ---------- headline: split into words that fill one by one; sized to the free column ----------
  const wordsOf = texts.map((p) => {
    const s = p.textContent.trim().split(/\s+/);
    p.innerHTML = s.map((w) => `<span class="w">${w.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]))}</span>`).join(" ");
    return [...p.querySelectorAll(".w")];
  });
  function textBox(k) {
    // the free column beside the subject (desktop) or the band under it (phone), in LTR terms
    const r = rects[k], [x0, , x1, y1] = F.subj[k];
    if (kind === "d") {
      const subjL = RTL ? vw - (r.x + x1 * r.w) : r.x + x0 * r.w;   // the subject's inline-start edge, measured from the inline start
      const start = Math.max(28, vw * 0.05);
      return { start, width: Math.max(220, subjL - start - 36), bottom: vh * 0.12, maxH: vh * 0.62 };
    }
    const subjB = r.y + y1 * r.h;
    return { start: 20, width: vw - 40, bottom: Math.max(40, vh * 0.07), maxH: vh - subjB - Math.max(40, vh * 0.07) - 28 };
  }
  function fitTexts() {
    texts.forEach((p, i) => {
      const b = textBox(i + 1);
      p.style.width = b.width + "px";
      let fs = kind === "d" ? Math.min(150, vw * 0.085) : Math.min(96, vw * 0.2);
      p.style.fontSize = fs + "px";
      for (let n = 0; n < 40; n++) {
        const wide = wordsOf[i].some((w) => w.offsetWidth > b.width + 1);
        const lines = Math.round(p.offsetHeight / (parseFloat(getComputedStyle(p).lineHeight) || fs));
        if (!wide && p.offsetHeight <= b.maxH && lines <= 3) break;
        fs *= 0.95; p.style.fontSize = fs + "px";
      }
    });
  }
  function placeTexts() {
    texts.forEach((p, i) => {
      const b = textBox(i + 1);
      p.style.insetInlineStart = b.start + "px"; p.style.bottom = b.bottom + "px";
    });
  }

  // ---------- leader-line callouts at hold 1 ----------
  const SVGNS = "http://www.w3.org/2000/svg";
  const paths = F.callouts.map((c) => c.pts.map(() => { const p = document.createElementNS(SVGNS, "path"); p.setAttribute("pathLength", "1"); leads.appendChild(p); return p; }));
  const dotsSvg = F.callouts.map((c) => c.pts.map(() => { const d = document.createElementNS(SVGNS, "circle"); d.setAttribute("r", "4.5"); leads.appendChild(d); return d; }));
  let callGeo = null;
  function placeCalls(r) {
    // anchor points on the frame (right edges in LTR, left edges in RTL); labels in a column beside the subject
    const [x0, y0, x1, y1] = F.subj[1];
    const sR = r.x + x1 * r.w, sL = r.x + x0 * r.w, gap = kind === "d" ? 44 : 12;
    const colX = RTL ? sL - gap : sR + gap;                // the label column's inline-start edge
    const hts = calls.map((li) => li.offsetHeight);
    let ys = F.callouts.map((c) => { const yy = c.pts.map((p) => r.y + p[2] * r.h); return yy.reduce((a, b) => a + b, 0) / yy.length; });
    // a stacked list: keep every label clear of the one above it
    for (let i = 1; i < ys.length; i++) { const min = ys[i - 1] + (hts[i - 1] + hts[i]) / 2 + (kind === "d" ? 14 : 6); if (ys[i] < min) ys[i] = min; }
    const colW = RTL ? colX - 10 : vw - colX - (kind === "d" ? 56 : 22);
    calls.forEach((li, i) => {
      li.style.width = Math.max(80, colW) + "px";
      li.style.top = ys[i] - hts[i] / 2 + "px";
      if (RTL) { li.style.left = ""; li.style.right = vw - colX + "px"; } else { li.style.right = ""; li.style.left = colX + "px"; }
    });
    const sgn = RTL ? -1 : 1;
    F.callouts.forEach((c, i) => c.pts.forEach((p, j) => {
      const ax = r.x + (RTL ? p[1] : p[0]) * r.w, ay = r.y + p[2] * r.h, ly = ys[i];
      const end = colX - sgn * 10, knee = end - sgn * Math.min(26, Math.abs(end - ax) * 0.35);
      paths[i][j].setAttribute("d", Math.abs(ly - ay) < 1 ? `M${ax.toFixed(1)} ${ay.toFixed(1)}H${end.toFixed(1)}` : `M${ax.toFixed(1)} ${ay.toFixed(1)}H${knee.toFixed(1)}L${end.toFixed(1)} ${ly.toFixed(1)}`);
      dotsSvg[i][j].setAttribute("cx", ax.toFixed(1)); dotsSvg[i][j].setAttribute("cy", ay.toFixed(1));
    }));
    leads.setAttribute("viewBox", `0 0 ${vw} ${vh}`);
    callGeo = { ys, colX };
  }
  function drawCalls(p, out) {
    // each line draws on in turn as the visitor scrolls through hold 1; its label follows the line
    const n = F.callouts.length;
    F.callouts.forEach((c, i) => {
      const q = ss((p - 0.04 - i * 0.13) / 0.13);
      paths[i].forEach((el) => (el.style.strokeDashoffset = (1 - q).toFixed(4)));
      dotsSvg[i].forEach((el) => (el.style.opacity = q > 0 ? "1" : "0"));
      const o = clamp((q - 0.55) / 0.45);
      calls[i].style.opacity = o.toFixed(3);
      calls[i].style.transform = `translateX(${((1 - o) * 8 * (RTL ? 1 : -1)).toFixed(1)}px)`;
    });
    leads.style.opacity = calls[0].parentNode.style.opacity = (1 - out).toFixed(3);
  }

  // ---------- living holds: a looping video of each hold's scene (every hold: a AI video image-to-video loop that starts and ends on the hold still) ----------
  // a hold's loop starts on the frame the scrub arrived at and crossfades in over the canvas; the still stays underneath
  let liveK = -1, loopKind = "";
  function loopSrc() {
    if (loopKind === kind) return;
    loopKind = kind;
    loops.forEach((v, i) => {
      v.dataset.ok = "0"; v.classList.remove("on");
      // hold 1 is the hero: the whole burger film (k1 + k2 + the finished burger), plays by itself from load, no scroll needed
      if (i === 0) { v.poster = `film/loop/hero-${kind}.jpg`; v.src = `film/loop/hero-${kind}.mp4?v=1`; }
      else v.src = `film/loop/h${i + 1}-${kind}.mp4?v=2`;
      if (i === 0 || v.preload === "auto") v.load();
    });
  }
  loops.forEach((v) => {
    v.addEventListener("playing", () => { v.dataset.ok = "1"; if (+v.dataset.k === liveK) v.classList.add("on"); });
    v.addEventListener("error", () => { v.dataset.ok = "0"; v.classList.remove("on"); });
  });
  // autoplay refused (data saver, low-power mode): the hero film starts on the first touch, click or key
  const kick = () => { if (liveK === 1 && loops[0].paused) { const pr = loops[0].play(); if (pr && pr.catch) pr.catch(() => {}); } };
  ["pointerdown", "touchstart", "keydown"].forEach((ev) => window.addEventListener(ev, kick, { passive: true }));
  function preloadLoops() { loops.forEach((v, i) => { if (i && v.preload !== "auto") { v.preload = "auto"; v.load(); } }); }
  let kickAt = 0;
  function living(on) {
    if (on === liveK) {
      // watchdog: a loop the browser refused or paused (media-player limits on phones) gets another play() every 0.7 s
      const v = loops[on - 1];
      if (!v) return;
      if (v.paused && performance.now() - kickAt > 700) { kickAt = performance.now(); const pr = v.play(); if (pr && pr.catch) pr.catch(() => {}); }
      else if (!v.paused && v.readyState >= 3 && !v.classList.contains("on")) v.classList.add("on");
      return;
    }
    liveK = on;
    loops.forEach((v, i) => {
      const k = i + 1;
      if (k === on) {
        if (k > 1) try { v.currentTime = 0; } catch (e) {}
        const pr = v.play(); if (pr && pr.catch) pr.catch(() => {});
        if (v.preload !== "auto") v.preload = "auto";
        if (v.dataset.ok === "1" && v.readyState >= 3) v.classList.add("on");
      } else {
        v.classList.remove("on");
        setTimeout(() => { if (liveK !== k) v.pause(); }, 500);
      }
    });
  }

  // ---------- render one scroll position ----------
  let shown = "", running = false, sy = -1, lastT = 0;
  function render(pos) {
    const g = segs[pos.i], p = pos.p;
    let on = 0, txt = 0, c = "k1", f = 1, r;
    if (g.t === "hold") { on = g.k; txt = g.k; c = g.k === 3 ? "k2" : "k1"; f = g.k === 1 ? 1 : g.k === 3 ? F.k2last : N; r = rects[g.k]; }
    else {
      c = g.c; const last = g.c === "k2" ? F.k2last : N; f = 1 + Math.round(ss(p) * (last - 1));
      const a = rects[g.c === "k1" ? 1 : 2], b = rects[g.c === "k1" ? 2 : 3], t = ss(p);
      r = { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t) }; r.h = r.w * 9 / 16;
    }
    const key = on + "|" + txt;
    if (key !== shown) {
      shown = key;
      stills.forEach((im, i) => im.classList.toggle("on", on === i + 1));
      texts.forEach((el, i) => el.classList.toggle("on", txt === i + 1));
      stage.classList.toggle("moving", !txt);
      stage.dataset.hold = txt;
    }
    living(on);
    // the hold's still sits exactly on the frame box
    if (on) { const im = stills[on - 1]; Object.assign(im.style, { left: r.x + "px", top: r.y + "px", width: r.w + "px", height: r.h + "px" }); }
    draw(c, f, r);

    // callouts: drawn through hold 1, gone in the first tenth of k1 (the layers start moving)
    if (pos.i === 0) drawCalls(p, 0);
    else if (pos.i === 1) drawCalls(1, clamp(p / 0.1));
    else drawCalls(1, 1);
    hint.style.opacity = pos.i === 0 ? (1 - clamp(p / 0.08)).toFixed(3) : "0";

    // the headline fills word by word through its hold
    if (txt) {
      const ws = wordsOf[txt - 1], n = ws.length, span = txt === 1 ? 0.78 : 0.6;
      const filled = 1 + Math.floor(clamp(p / span) * (n - 1) + 0.001);
      ws.forEach((w, i) => w.classList.toggle("fill", i < filled));
    }
    // active dot
    let act = g.t === "hold" ? g.k : (p < 0.5 ? (g.c === "k1" ? 1 : 2) : (g.c === "k1" ? 2 : 3));
    dotBtns.forEach((b, i) => (i + 1 === act ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current")));
  }

  function frame() {
    if (!running) return;
    const target = window.scrollY - top0;
    if (sy < 0 || Math.abs(target - sy) > vh * 1.5) sy = target; // a jump (dot, anchor, End key) lands at once
    const now = performance.now(), dt = Math.min(64, now - (lastT || now)); lastT = now;
    sy += (target - sy) * (1 - Math.exp(-dt / 120)); // time-based glide: same feel at 60 and 120 Hz, a wheel notch eases in
    if (Math.abs(target - sy) < 0.5) sy = target;
    render(locate(sy));
    requestAnimationFrame(frame);
  }
  function start() { if (running || html.dataset.motion === "off") return; running = true; sy = -1; lastT = 0; requestAnimationFrame(frame); }
  function stop() { running = false; liveK = -1; loops.forEach((v) => { v.pause(); v.classList.remove("on"); }); }
  new IntersectionObserver((es) => es.forEach((e) => (e.isIntersecting ? start() : stop())), { rootMargin: "200px 0px" }).observe(root);

  let inited = false, loaded = document.readyState === "complete";
  function init() {
    if (html.dataset.motion === "off") return;
    inited = true;
    size(); placeCalls(rects[1]); loopSrc();
    render(locate(window.scrollY - top0));
    if (loaded) { loadStills(); phase1(); }
  }
  let rt;
  window.addEventListener("resize", () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      if (html.dataset.motion === "off") return;
      const k = portrait.matches ? "m" : "d";
      if (k !== kind) { kind = k; lastKey = ""; liveK = -1; loopSrc(); if (loaded) phase1(); }
      size(); placeCalls(rects[1]); shown = ""; render(locate(window.scrollY - top0));
    }, 120);
  });
  // frames start after window load: the hero still (LCP) is never held back by 32 atlas requests
  window.addEventListener("load", () => { loaded = true; if (html.dataset.motion !== "off" && inited) { layout(); loadStills(); phase1(); } });
  if (document.fonts) document.fonts.ready.then(() => { if (html.dataset.motion !== "off" && inited) { fitTexts(); placeCalls(rects[1]); lastKey = ""; render(locate(window.scrollY - top0)); } });
  document.addEventListener("motionchange", () => { if (html.dataset.motion === "off") stop(); else { init(); start(); } });
  // test hook (read-only): where each hold sits, what is drawn, whether stills are decoded
  window.IRON_FILM = {
    segs: () => segs.map((g) => ({ t: g.t, k: g.k, c: g.c, s: g.s + top0, len: g.len })), drawn: () => drawn,
    stillReady: (k) => { const im = stills[k - 1]; return im.complete && im.naturalWidth > 0 && im.dataset.ready !== "0"; },
    loopOn: (k) => loops[k - 1].classList.contains("on"), loopTime: (k) => loops[k - 1].currentTime,
    loops: () => loops.map((v) => ({ on: v.classList.contains("on"), t: +v.currentTime.toFixed(2), paused: v.paused })),
    atlases: () => [blobs[kind].k1.filter(Boolean).length, blobs[kind].k2.filter(Boolean).length],
    rects: () => rects, calls: () => callGeo, subj: (k) => { const r = rects[k], s = F.subj[k]; return { x: r.x + s[0] * r.w, y: r.y + s[1] * r.h, w: (s[2] - s[0]) * r.w, h: (s[3] - s[1]) * r.h }; },
  };
  init();
})();
