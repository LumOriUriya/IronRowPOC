// IRON ROW page behaviour: wording, header, motion switch, menu + item dialog, order (cart, sticky bar, pickup slots, send form).
(function () {
  const I = window.I18N, t = I.t, html = document.documentElement, $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const txt = (o) => { const r = I.pick(o); return r.l === I.lang ? esc(r.v) : `<span lang="${r.l}" dir="ltr">${esc(r.v)}</span>`; };
  const motionOK = () => html.dataset.motion !== "off";
  I.apply(); I.selects();
  document.title = t("title");
  document.querySelector('meta[name="description"]').content = t("desc");

  // ---------- header: transparent over the film, solid black after it; phone menu ----------
  const hdr = $("hdr"), film = $("film"), burger = $("burger"), nav = $("nav");
  function hdrState() {
    hdr.classList.toggle("solid", !motionOK() ? window.scrollY > 40 : film.getBoundingClientRect().bottom <= 72);
    obarState();
  }
  window.addEventListener("scroll", hdrState, { passive: true });
  function menu(open) { burger.setAttribute("aria-expanded", String(open)); nav.classList.toggle("open", open); hdr.classList.toggle("menu-open", open); burger.setAttribute("aria-label", t(open ? "close" : "menu")); }
  burger.onclick = () => menu(burger.getAttribute("aria-expanded") !== "true");
  nav.addEventListener("click", (e) => { if (e.target.closest("a")) menu(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && nav.classList.contains("open")) { menu(false); burger.focus(); } });

  // ---------- motion switch ----------
  const mb = $("motionBtn");
  const mLabel = () => (mb.textContent = t(motionOK() ? "motionOff" : "motionOn"));
  mb.onclick = () => {
    html.dataset.motion = motionOK() ? "off" : "on";
    try { localStorage.setItem("siteMotion", html.dataset.motion); } catch (e) {}
    mLabel(); hdrState(); document.dispatchEvent(new Event("motionchange"));
  };
  mLabel();

  // ---------- money ----------
  const money = new Intl.NumberFormat(I.locale, { style: "currency", currency: "ILS", maximumFractionDigits: 0 });
  const cur = (n) => money.format(n);
  const DB = window.DB, H = { apikey: DB.key, Authorization: "Bearer " + DB.key, "Accept-Profile": DB.schema };
  const get = (path) => fetch(`${DB.url}/rest/v1/${path}`, { headers: H }).then((r) => (r.ok ? r.json() : null)).catch(() => null);

  // ---------- menu (ironrow.menu, fallback data.js) ----------
  let MENU = window.MENU.slice();
  const bySlug = (s) => MENU.find((m) => m.slug === s);
  function renderMenu() {
    const ok = MENU.filter((m) => m.available !== false).sort((a, b) => a.sort - b.sort);
    const li = (m) => `<li class="item">
        <h4 class="i-name"><button type="button" class="item-btn" data-slug="${esc(m.slug)}">${txt(m.name)}</button></h4>
        <p class="i-desc">${txt(m.line)}</p>
        <p class="i-price"><bdi>${esc(cur(m.price))}</bdi></p>
      </li>`;
    $("mBurger").innerHTML = ok.filter((m) => m.category === "burger").map(li).join("");
    $("mFries").innerHTML = ok.filter((m) => m.category === "fries").map(li).join("");
    $("mShake").innerHTML = ok.filter((m) => m.category === "shake").map(li).join("");
  }
  renderMenu();
  get("menu?select=*&available=eq.true&order=sort").then((rows) => { if (Array.isArray(rows) && rows.length) { MENU = rows; renderMenu(); renderCart(); } });

  // ---------- item dialog ----------
  const dlg = $("itemDlg");
  let cur_item = null, qty = 1, opener = null;
  $("iAllergy").innerHTML = window.ALLERGENS.map((a) => `<label class="chip"><input type="checkbox" name="al" value="${a}" /> <span>${esc(t("al_" + a))}</span></label>`).join("");
  $("iExtraList").innerHTML = window.EXTRAS.map((x) => `<label class="opt"><input type="checkbox" name="ex" value="${x.id}" /> <span>${esc(t("extra_" + x.id))}</span> <span class="opt-price"><bdi>+${esc(cur(x.price))}</bdi></span></label>`).join("");
  function unitPrice() {
    const ex = [...dlg.querySelectorAll('input[name="ex"]:checked')].map((i) => window.EXTRAS.find((x) => x.id === i.value));
    return (cur_item ? +cur_item.price : 0) + (cur_item && cur_item.category === "burger" ? ex.reduce((a, x) => a + x.price, 0) : 0);
  }
  function dlgPrice() { $("qVal").textContent = qty; $("iAdd").textContent = t("add", { price: cur(unitPrice() * qty) }); }
  function openItem(slug, from) {
    const m = bySlug(slug); if (!m) return;
    cur_item = m; qty = 1; opener = from;
    $("itemForm").reset();
    $("iName").innerHTML = txt(m.name); $("iLine").innerHTML = txt(m.line);
    const al = (m.allergens || []).map((a) => t("al_" + a));
    $("iContains").textContent = al.length ? t("contains", { list: al.join(", ") }) : t("containsNone");
    const isB = m.category === "burger";
    $("iDone").hidden = !isB; $("iExtras").hidden = !isB;
    dlgPrice(); dlg.showModal();
  }
  $("menu").addEventListener("click", (e) => { const b = e.target.closest(".item-btn"); if (b) openItem(b.dataset.slug, b); });
  dlg.addEventListener("change", dlgPrice);
  $("qMinus").onclick = () => { qty = Math.max(1, qty - 1); dlgPrice(); };
  $("qPlus").onclick = () => { qty = Math.min(20, qty + 1); dlgPrice(); };
  $("iClose").onclick = () => dlg.close();
  dlg.addEventListener("close", () => { if (opener) opener.focus(); });
  $("itemForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const m = cur_item, isB = m.category === "burger";
    const line = {
      slug: m.slug, qty,
      extras: isB ? [...dlg.querySelectorAll('input[name="ex"]:checked')].map((i) => i.value) : [],
      done: isB ? dlg.querySelector('input[name="done"]:checked').value : null,
      allergies: [...dlg.querySelectorAll('input[name="al"]:checked')].map((i) => i.value),
    };
    // the same item set up the same way stacks into one line
    const same = cart.find((l) => l.slug === line.slug && l.done === line.done && l.extras.join() === line.extras.join() && l.allergies.join() === line.allergies.join());
    if (same) same.qty = Math.min(20, same.qty + qty); else cart.push(line);
    save(); renderCart();
    announce(t("added", { name: I.pick(m.name).v }));
    dlg.close();
  });

  // ---------- the order (kept in this browser until sent) ----------
  let cart = [];
  try { cart = JSON.parse(localStorage.getItem("ironrowCart") || "[]").filter((l) => l && l.slug && l.qty > 0); } catch (e) { cart = []; }
  const save = () => { try { localStorage.setItem("ironrowCart", JSON.stringify(cart)); } catch (e) {} };
  const exPrice = (id) => (window.EXTRAS.find((x) => x.id === id) || { price: 0 }).price;
  // a line's unit price = item + extras (extras only on burgers); the total is the sum over lines of unit x quantity
  const lineUnit = (l) => { const m = bySlug(l.slug); return m ? +m.price + (m.category === "burger" ? l.extras.reduce((a, x) => a + exPrice(x), 0) : 0) : 0; };
  const totalOf = () => cart.reduce((a, l) => a + lineUnit(l) * l.qty, 0);
  const countOf = () => cart.reduce((a, l) => a + l.qty, 0);
  const countTxt = (n) => (n === 1 ? t("items1") : t("itemsN", { n }));
  function renderCart() {
    cart = cart.filter((l) => bySlug(l.slug));
    const n = countOf(), tot = totalOf();
    $("lines").innerHTML = cart.map((l, i) => {
      const m = bySlug(l.slug), nm = I.pick(m.name).v;
      const bits = [];
      l.extras.forEach((x) => bits.push(`+ ${esc(t("extra_" + x))} <bdi>${esc(cur(exPrice(x)))}</bdi>`));
      if (l.done) bits.push(`${esc(t("noteDone"))}: ${esc(t({ classic: "dClassic", crispy: "dCrispy", juicy: "dJuicy" }[l.done]))}`);
      if (l.allergies.length) bits.push(`${esc(t("noteAll"))}: ${esc(l.allergies.map((a) => t("al_" + a)).join(", "))}`);
      return `<li class="line">
        <div class="l-main"><p class="l-name">${txt(m.name)}</p>${bits.length ? `<p class="l-bits">${bits.join("<br />")}</p>` : ""}</div>
        <div class="qty sm" role="group" aria-label="${esc(t("lineQty", { name: nm }))}">
          <button type="button" data-dec="${i}" aria-label="${esc(t("less"))}">−</button><output>${l.qty}</output><button type="button" data-inc="${i}" aria-label="${esc(t("more"))}">+</button>
        </div>
        <p class="l-price"><bdi>${esc(cur(lineUnit(l) * l.qty))}</bdi></p>
        <button class="linkbtn l-rm" type="button" data-rm="${i}">${esc(t("remove"))}<span class="sr-only"> ${esc(nm)}</span></button>
      </li>`;
    }).join("");
    $("empty").hidden = n > 0; $("cartSum").hidden = n === 0;
    $("cartTotal").textContent = cur(tot);
    $("obarCount").textContent = countTxt(n); $("obarTotal").textContent = cur(tot);
    obarState();
  }
  $("lines").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.inc) cart[+b.dataset.inc].qty = Math.min(20, cart[+b.dataset.inc].qty + 1);
    if (b.dataset.dec) { const l = cart[+b.dataset.dec]; l.qty--; if (l.qty < 1) cart.splice(+b.dataset.dec, 1); }
    if (b.dataset.rm) cart.splice(+b.dataset.rm, 1);
    save(); renderCart();
    $("order").querySelector("h2").focus?.();
  });
  // a polite live region for "added to your order"
  const live = document.createElement("p"); live.className = "sr-only"; live.setAttribute("role", "status"); live.setAttribute("aria-live", "polite"); document.body.appendChild(live);
  function announce(s) { live.textContent = ""; setTimeout(() => (live.textContent = s), 50); }

  // ---------- the sticky bar: shown once there is something in the order and the film is behind ----------
  const obar = $("obar");
  function obarState() {
    const show = countOf() > 0 && (!motionOK() || film.getBoundingClientRect().bottom < window.innerHeight * 0.6);
    if (obar.hidden === show) { obar.hidden = !show; document.body.classList.toggle("has-bar", show); }
  }

  // ---------- pickup slots: every 15 minutes, from 20 minutes from now until closing (tomorrow's if today is over) ----------
  function slots() {
    const out = [], now = new Date(), H = window.HOURS;
    for (let d = 0; d < 2 && out.length < 40; d++) {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d), [o, c] = H[day.getDay()];
      const startMin = Math.max(o * 60, d === 0 ? Math.ceil((now.getHours() * 60 + now.getMinutes() + 20) / 15) * 15 : 0);
      for (let m = startMin; m <= c * 60 - 15 && out.length < 40; m += 15) {
        const at = new Date(day.getTime() + m * 60000), hh = String(at.getHours()).padStart(2, "0"), mm = String(at.getMinutes()).padStart(2, "0");
        out.push({ iso: at.toISOString(), label: `${t(d === 0 ? "today" : "tomorrow")} ${hh}:${mm}` });
      }
    }
    return out;
  }
  function fillSlots() {
    const list = slots(), keep = $("slot").value;
    const opts = list.map((s) => `<option value="${s.iso}">${esc(s.label)}</option>`).join("");
    $("slot").innerHTML = opts; $("fSlot").innerHTML = opts;
    if (keep && list.some((s) => s.iso === keep)) $("slot").value = keep;
  }
  fillSlots(); setInterval(fillSlots, 60000);

  // ---------- send: the form dialog → ironrow.orders (anon insert only) ----------
  const sdlg = $("sendDlg"), form = $("form"), st = $("fStatus");
  $("consentLabel").innerHTML = esc(t("fConsent")).replace("{privacy}", `<a href="privacy.html">${esc(t("privacyLink"))}</a>`);
  $("sendBtn").onclick = () => {
    fillSlots(); $("fSlot").value = $("slot").value;
    $("sSum").textContent = t("sendSum", { count: countTxt(countOf()), total: cur(totalOf()), slot: $("slot").selectedOptions[0]?.textContent || "" });
    st.textContent = ""; st.className = "status";
    sdlg.showModal();
  };
  $("sClose").onclick = () => sdlg.close();
  sdlg.addEventListener("close", () => $("sendBtn").focus());
  $("fSlot").onchange = () => { $("slot").value = $("fSlot").value; };
  function fieldErr(input, errId, msg) { input.setAttribute("aria-invalid", msg ? "true" : "false"); $(errId).textContent = msg || ""; return !msg; }
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    st.textContent = ""; st.className = "status";
    const nameV = $("fName").value.trim(), email = $("fEmail").value.trim();
    const ok = [
      fieldErr($("fName"), "eName", nameV ? "" : t("fReq")),
      fieldErr($("fEmail"), "eEmail", !email ? t("fReq") : /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? "" : t("fBadEmail")),
      fieldErr($("fConsent"), "eConsent", $("fConsent").checked ? "" : t("fNeedConsent")),
    ];
    if (ok.includes(false)) { form.querySelector('[aria-invalid="true"]').focus(); return; }
    if (!cart.length) return;
    const btn = $("fSend");
    btn.disabled = true; btn.textContent = t("fSending");
    try {
      const items = cart.map((l) => ({ slug: l.slug, qty: l.qty, extras: l.extras, done: l.done, allergies: l.allergies, unit: lineUnit(l) }));
      const r = await fetch(`${DB.url}/rest/v1/orders`, {
        method: "POST",
        headers: { apikey: DB.key, Authorization: "Bearer " + DB.key, "Content-Profile": DB.schema, "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({ name: nameV, email, pickup_at: $("fSlot").value, items, total: totalOf(), note: $("fNote").value.trim() || null, consent: true, lang: I.lang }),
      });
      if (!r.ok) throw new Error(r.status);
      cart = []; save(); renderCart(); form.reset();
      st.textContent = t("fOk"); st.classList.add("ok");
    } catch (err) {
      st.textContent = t("fErr"); st.classList.add("bad");
    } finally { btn.disabled = false; btn.textContent = t("fSend"); }
  });

  renderCart(); hdrState();
  // test hook (read-only)
  window.IRON_ORDER = { total: totalOf, count: countOf, cart: () => JSON.parse(JSON.stringify(cart)) };
})();
