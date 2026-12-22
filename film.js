// IRON ROW film: three chapters in normal page flow, each a plain looping <video> (hero autoplays; the rest preload just before they scroll in).
// Nothing is tied to the scroll position. The layout code only places each video box, the headline and the hero's named layers.
(function () {
  const F = window.FILM, I = window.I18N, html = document.documentElement;
  const motionOK = () => html.dataset.motion !== "off";
  const root = document.getElementById("film");
  const chs = [...root.querySelectorAll(".ch")], vids = chs.map((c) => c.querySelector("video"));
  const texts = chs.map((c) => c.querySelector(".stxt"));
  const leads = document.getElementById("leads"), calls = [...document.querySelectorAll("#calls li")];
  const RTL = I.rtl, portrait = matchMedia("(max-aspect-ratio: 1/1)");
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  let kind = portrait.matches ? "m" : "d";

  // reduced motion / motion switch off: no autoplay, the poster shows; the hero's play button turns motion on
  const heroPlay = root.querySelector(".hero-play"), motionBtn = document.getElementById("motionBtn");
  if (heroPlay && motionBtn) heroPlay.addEventListener("click", () => { if (!motionOK()) motionBtn.click(); });
  // a video starts only once it can play on (until then its poster shows), so it never starts and then stalls
  const play = (v) => {
    if (v.readyState >= 3) { const p = v.play(); if (p && p.catch) p.catch(() => {}); return; }
    if (v.dataset.wait) return;
    v.dataset.wait = "1";
    v.addEventListener("canplay", () => { delete v.dataset.wait; if (seen.has(v) && motionOK()) play(v); }, { once: true });
  };
  if (!motionOK()) vids.forEach((v) => { v.autoplay = false; v.pause(); });

  // ---------- video loading and playback: one shared observer preloads a screen ahead, a second plays on entry and pauses on exit ----------
  // preload once (load() would abort a play() already asked for, so play always comes after it)
  const prep = (v) => { if (v.preload !== "auto") { v.preload = "auto"; v.load(); } };
  const near = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting || !motionOK()) return;
    prep(e.target); near.unobserve(e.target);
  }), { rootMargin: "100% 0px" });
  const seen = new Set();
  const vis = new IntersectionObserver((es) => es.forEach((e) => {
    const v = e.target;
    if (e.isIntersecting) { seen.add(v); if (motionOK()) { prep(v); play(v); } } else { seen.delete(v); v.pause(); }
  }), { threshold: 0.01 });
  vids.forEach((v, i) => { if (i) near.observe(v); vis.observe(v); });
  // autoplay refused (data saver, low-power mode): the hero starts on the first touch, click or key
  const kick = () => { if (motionOK() && seen.has(vids[0]) && vids[0].paused) play(vids[0]); };
  ["pointerdown", "touchstart", "keydown"].forEach((ev) => window.addEventListener(ev, kick, { passive: true }));
  document.addEventListener("motionchange", () => {
    if (motionOK()) seen.forEach((v) => { prep(v); play(v); }); else vids.forEach((v) => v.pause());
    reveal();
  });

  // loader: the 0-100 counter shows how much of the hero film is buffered, until it plays
  const ldN = document.getElementById("ldN"), ldBar = document.getElementById("ldBar"), loader = document.getElementById("loader");
  const hv = vids[0];
  function ld() {
    let p = 0;
    try { if (hv.duration && hv.buffered.length) p = Math.round(clamp(hv.buffered.end(hv.buffered.length - 1) / hv.duration) * 100); } catch (e) {}
    ldN.textContent = String(p).padStart(3, "0"); ldBar.style.width = p + "%";
  }
  ["progress", "loadedmetadata"].forEach((ev) => hv.addEventListener(ev, ld));
  const ldDone = () => loader.classList.add("done");
  hv.addEventListener("playing", ldDone);
  if (!motionOK() || hv.readyState >= 3) ldDone();

  // ---------- camera: where the 16:9 video box sits in its chapter (from the subject box) ----------
  let vw = 0, vh = 0, rects = {};
  function camFor(k) {
    const [x0, y0, x1, y1] = F.subj[k], sw = x1 - x0, sh = (y1 - y0) * 9 / 16;
    let ax, ay, aw, ah;
    if (kind === "d") {
      const top = Math.max(76, vh * 0.09), bot = vh * 0.05;
      if (k === 1) { const lab = clamp(vw * 0.2, 230, 330); ax = vw * 0.37; aw = vw - lab - 56 - ax; ay = top; ah = vh - top - bot; }
      else { ax = vw * 0.46; aw = vw - 64 - ax; ay = top + vh * 0.04; ah = (vh - top - bot) * 0.86; }
    } else {
      const top = 70;
      if (k === 1) { const lab = clamp(vw * 0.31, 108, 200); ax = 10; aw = vw - lab - 18 - ax; ay = top; ah = vh * 0.5 - top; }
      else { ax = 14; aw = vw - 28; ay = top + 10; ah = vh * 0.56 - top - 10; }
    }
    const S = Math.min(aw / sw, ah / sh), H = S * 9 / 16;
    const scx = ax + aw / 2, scy = ay + ah / 2;
    let x = scx - ((x0 + x1) / 2) * S, y = scy - ((y0 + y1) / 2) * H;
    if (RTL) x = vw - (x + S);   // RTL mirrors the camera, never the image
    return { x, y, w: S, h: H };
  }
  function size() {
    kind = portrait.matches ? "m" : "d";
    vw = chs[0].clientWidth; vh = chs[0].clientHeight;
    rects = { 1: camFor(1), 2: camFor(2), 3: camFor(3) };
    vids.forEach((v, i) => { const r = rects[i + 1]; Object.assign(v.style, { left: r.x + "px", top: r.y + "px", width: r.w + "px", height: r.h + "px" }); });
    // phones: the hero film orbits the finished burger (a wider subject), so its box is centred and wide enough to keep it all on screen
    if (kind === "m") {
      const r = rects[1], w = Math.max(r.w, (vw - 28) / 0.64), h = w * 9 / 16;
      Object.assign(vids[0].style, { left: (vw - w) / 2 + "px", top: Math.max(66, r.y + r.h / 2 - h / 2 - 15) + "px", width: w + "px", height: h + "px" });
    }
    placeCalls(rects[1]); fitTexts(); placeTexts();
  }

  // ---------- headlines: split into words that fill one by one when the chapter comes into view ----------
  const wordsOf = texts.map((p) => {
    const s = p.textContent.trim().split(/\s+/);
    p.innerHTML = s.map((w, i) => `<span class="w" style="--i:${i}">${w.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]))}</span>`).join(" ");
    return [...p.querySelectorAll(".w")];
  });
  function textBox(k) {
    const r = rects[k], [x0, , x1, y1] = F.subj[k];
    if (kind === "d") {
      const subjL = RTL ? vw - (r.x + x1 * r.w) : r.x + x0 * r.w;
      const start = Math.max(28, vw * 0.05);
      return { start, width: Math.max(220, subjL - start - 36), bottom: vh * 0.12, maxH: vh * 0.62 };
    }
    const subjB = k === 1 && callsBottom ? callsBottom - 10 : r.y + y1 * r.h;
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
    texts.forEach((p, i) => { const b = textBox(i + 1); p.style.insetInlineStart = b.start + "px"; p.style.bottom = b.bottom + "px"; });
  }

  // ---------- the hero's named layers: leader lines from the stack to a label column ----------
  const SVGNS = "http://www.w3.org/2000/svg";
  const paths = F.callouts.map((c, i) => c.pts.map(() => { const p = document.createElementNS(SVGNS, "path"); p.setAttribute("pathLength", "1"); p.style.setProperty("--i", i); leads.appendChild(p); return p; }));
  const dotsSvg = F.callouts.map((c, i) => c.pts.map(() => { const d = document.createElementNS(SVGNS, "circle"); d.setAttribute("r", "4.5"); d.style.setProperty("--i", i); leads.appendChild(d); return d; }));
  calls.forEach((li, i) => li.style.setProperty("--i", i));
  let callsBottom = 0;
  function placeCalls(r) {
    const box = document.getElementById("calls");
    box.classList.toggle("grid", kind === "m"); leads.style.display = kind === "m" ? "none" : "";
    if (kind === "m") {
      // phones: the named layers sit as a two-column list in the band under the hero film (no room for a label column beside it)
      calls.forEach((li) => { li.style.top = li.style.left = li.style.right = li.style.width = ""; });
      const v = vids[0], vb = parseFloat(v.style.top) + parseFloat(v.style.height) * 0.93;
      box.style.top = Math.round(vb) + "px";
      callsBottom = vb + box.offsetHeight;
      return;
    }
    box.style.top = ""; callsBottom = 0;
    const [x0, , x1] = F.subj[1];
    const sR = r.x + x1 * r.w, sL = r.x + x0 * r.w, gap = kind === "d" ? 44 : 12;
    const colX = RTL ? sL - gap : sR + gap;
    const hts = calls.map((li) => li.offsetHeight);
    const ys = F.callouts.map((c) => { const yy = c.pts.map((p) => r.y + p[2] * r.h); return yy.reduce((a, b) => a + b, 0) / yy.length; });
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
  }

  // ---------- reveal: a chapter's headline fills and the hero's layers draw on once it is in view (time-based, not scroll-linked) ----------
  const inView = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); inView.unobserve(e.target); } }), { threshold: 0.3 });
  function reveal() { if (!motionOK()) chs.forEach((c) => c.classList.add("in")); }
  chs.forEach((c) => inView.observe(c));
  reveal();

  // ---------- chapter dots: jump to a chapter; the current one is marked; shown while the film is on screen ----------
  const dotsNav = document.getElementById("dots"), dotsOl = dotsNav.querySelector("ol");
  dotsOl.innerHTML = [1, 2, 3].map((k) => `<li><button type="button" data-k="${k}" aria-label="${I.t("stageN", { n: k, t: I.t("s" + k) }).replace(/"/g, "&quot;")}"></button></li>`).join("");
  const dotBtns = [...dotsOl.querySelectorAll("button")];
  dotsOl.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    chs[b.dataset.k - 1].scrollIntoView({ behavior: motionOK() ? "smooth" : "auto" });
  });
  const cur = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    const k = +e.target.dataset.k;
    dotBtns.forEach((b, i) => (i + 1 === k ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current")));
  }), { rootMargin: "-50% 0px -50% 0px" });
  chs.forEach((c) => cur.observe(c));
  new IntersectionObserver((es) => es.forEach((e) => dotsNav.classList.toggle("show", e.isIntersecting)), { rootMargin: "-40% 0px -40% 0px" }).observe(root);

  let rt;
  window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(size, 120); });
  if (document.fonts) document.fonts.ready.then(size);
  size();
  // test hook (read-only)
  window.IRON_FILM = { vids: () => vids.map((v) => ({ src: v.currentSrc, t: +v.currentTime.toFixed(2), paused: v.paused, rs: v.readyState })), rects: () => rects };
})();
