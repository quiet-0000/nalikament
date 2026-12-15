(() => {
  const html = document.documentElement;
  const ROOT = (document.currentScript?.getAttribute('src') || '').split('js/site.js')[0];
  const pdpId = document.querySelector('[data-pdp]')?.dataset.pdp;
  const I18N = window.NK_I18N || {};
  const LOCALES = { de: 'de-DE', en: 'en-IE', fr: 'fr-FR', es: 'es-ES', it: 'it-IT', ar: 'ar-u-nu-latn' };
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {  } },
  };
  let lang = html.lang in LOCALES ? html.lang : 'de';
  const langMenu = document.querySelector('[data-lang-menu]');
  const langBtn = langMenu?.querySelector('.lang__btn');
  const origText = new Map();
  const origAttr = new Map();
  const t = (k) => (I18N[lang] && I18N[lang][k]) ?? (I18N.de && I18N.de[k]) ?? k;
  const fmt = (n) => new Intl.NumberFormat(LOCALES[lang], { style: 'currency', currency: 'EUR' }).format(n);
  const round2 = (n) => Math.round(n * 100) / 100;
  function applyLang(next) {
    lang = next in LOCALES ? next : 'de';
    const dict = I18N[lang] || {};
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      if (!origText.has(el)) origText.set(el, el.textContent);
      const k = el.dataset.i18n;
      el.textContent = lang === 'de' ? (I18N.de?.[k] ?? origText.get(el)) : (dict[k] ?? origText.get(el));
    });
    document.querySelectorAll('[data-i18n-attr]').forEach((el) => {
      if (!origAttr.has(el)) origAttr.set(el, {});
      const o = origAttr.get(el);
      el.dataset.i18nAttr.split(';').forEach((pair) => {
        const [attr, k] = pair.split(':');
        if (!(attr in o)) o[attr] = el.getAttribute(attr);
        el.setAttribute(attr, lang === 'de' ? (I18N.de?.[k] ?? o[attr]) : (dict[k] ?? o[attr]));
      });
    });
    html.lang = lang;
    html.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.querySelectorAll('[data-set-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setLang === lang)));
    document.querySelectorAll('[data-lang-current]').forEach((el) => { el.textContent = lang.toUpperCase(); });
    langBtn?.setAttribute('aria-label', `${t('nav.lang')}: ${document.querySelector(`[data-set-lang="${lang}"] span`)?.textContent || lang}`);
    document.querySelectorAll('[data-price]').forEach((el) => { el.textContent = fmt(Number(el.dataset.price)); });
    document.querySelectorAll('[data-add]').forEach((b) => {
      const p = CATALOG[b.dataset.add];
      if (p) b.setAttribute('aria-label', `${t('cta.add')}: ${pname(b.dataset.add)}`);
    });
    document.querySelectorAll('.card[id^="p-"] .card__img img').forEach((img) => { img.alt = `Nalikament ${pname(img.closest('.card').id.slice(2))}`; });
    setMenuLabel();
    renderCart();
    updatePdp();
    renderSummary();
  }
  const CATALOG = {
    opc: { name: 'OPC', price: 24, img: 'img/opc.webp' },
    q10: { name: 'Q10', price: 29.5, img: 'img/q10.webp' },
    d3: { name: 'Vitamin D3', price: 24.5, img: 'img/vitamind3.webp' },
    c: { name: 'Vitamin C', price: 12, img: 'img/vitaminc.webp' },
    k2: { name: 'Vitamin K2', price: 26.5, img: 'img/vitamink2.webp' },
    arg: { name: 'L-Arginin', price: 14.5, img: 'img/larginin.webp' },
    car: { name: 'L-Carnitin', price: 26, img: 'img/lcarnitin.webp' },
    camg: { name: 'Calcium + Magnesium', price: 19, img: 'img/calciummagnesium.webp' },
    b: { name: 'Vitamin B Complex', price: 23, img: 'img/vitaminb.webp' },
    glu: { name: 'Glucosamin Complex', price: 29.5, img: 'img/glucosamin.webp' },
    fe: { name: 'Eisen Complex', price: 12, img: 'img/eisen.webp' },
    'duo-c': { name: 'OPC + Vitamin C', price: 32.4, img: 'img/opc.webp', bundle: true },
    'duo-q10': { name: 'OPC + Q10', price: 48.15, img: 'img/opc.webp', bundle: true },
    'duo-dk': { name: 'Vitamin D3 + K2', price: 45.9, img: 'img/vitamind3.webp', bundle: true },
  };
  const PACK_DISCOUNT = { 1: 0, 3: 0.10, 6: 0.15 };
  const SUB_DISCOUNT = 0.10;
  const SHIPPING = 4.9;
  const FREE_FROM = 50;
  const unitPrice = (id, pack, mode) => round2(CATALOG[id].price * pack * (1 - PACK_DISCOUNT[pack]) * (mode === 'sub' ? 1 - SUB_DISCOUNT : 1));
  console.assert(unitPrice('opc', 1, 'once') === 24 && unitPrice('opc', 3, 'once') === 64.8 && unitPrice('opc', 6, 'sub') === 110.16 && unitPrice('duo-c', 1, 'sub') === 29.16, 'Preise stimmen nicht');
  const pname = (id) => t(`n.${id}`);
  const linePrice = (l) => unitPrice(l.id, l.pack, l.mode);
  const lineMeta = (l) => {
    if (l.id === 'opc') return `${t('pdp.p' + l.pack)} · ${l.mode === 'sub' ? t('cart.sub') : t('cart.once')}`;
    return [CATALOG[l.id].bundle && t('cart.bundle'), l.pack > 1 && `${l.pack} ×`, l.mode === 'sub' && t('cart.sub')].filter(Boolean).join(' · ');
  };
  let cart = store.get('nk-cart', []).filter((l) => CATALOG[l.id] && l.qty > 0 && PACK_DISCOUNT[l.pack] !== undefined && ['once', 'sub'].includes(l.mode));
  const save = () => store.set('nk-cart', cart);
  const subtotal = () => round2(cart.reduce((s, l) => s + linePrice(l) * l.qty, 0));
  function addLine(id, pack = 1, mode = 'once') {
    const key = `${id}|${pack}|${mode}`;
    const found = cart.find((l) => l.key === key);
    if (found) found.qty = Math.min(found.qty + 1, 20);
    else cart.push({ key, id, pack, mode, qty: 1 });
    save();
    renderCart();
    openCart();
  }
  function changeQty(key, d) {
    const l = cart.find((x) => x.key === key);
    if (!l) return;
    l.qty = Math.max(0, Math.min(l.qty + d, 20));
    cart = cart.filter((x) => x.qty > 0);
    save();
    renderCart();
    renderSummary();
  }
  const itemsEl = document.querySelector('[data-cart-items]');
  function lineHtml(l, withQty) {
    const p = { ...CATALOG[l.id], name: pname(l.id) };
    const meta = lineMeta(l);
    return `<div class="line">
      <div class="line__img"><img src="${ROOT}${p.img}" alt=""></div>
      <div><p class="line__name">${p.name}</p>${meta ? `<p class="line__meta">${meta}</p>` : ''}</div>
      <div class="line__end"><span class="num">${fmt(linePrice(l) * l.qty)}</span>${withQty ? `
        <span class="qty"><button type="button" data-dec="${l.key}" aria-label="${t('cart.dec')}: ${p.name}">−</button><span>${l.qty}</span><button type="button" data-inc="${l.key}" aria-label="${t('cart.inc')}: ${p.name}">+</button></span>` : `<span class="line__meta">× ${l.qty}</span>`}</div>
    </div>`;
  }
  function renderCart() {
    const count = cart.reduce((s, l) => s + l.qty, 0);
    document.querySelectorAll('[data-cart-count]').forEach((b) => { b.textContent = count ? String(count) : ''; });
    if (!itemsEl) return;
    itemsEl.innerHTML = cart.length ? cart.map((l) => lineHtml(l, true)).join('') : `<p class="empty">${t('cart.empty')}</p>`;
    const sub = document.querySelector('[data-cart-subtotal]');
    if (sub) sub.textContent = fmt(subtotal());
    const go = document.querySelector('[data-cart-checkout]');
    if (go) go.toggleAttribute('aria-disabled', !cart.length);
  }
  itemsEl?.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.inc) changeQty(b.dataset.inc, 1);
    if (b.dataset.dec) changeQty(b.dataset.dec, -1);
  });
  const drawer = document.getElementById('cart');
  const drawerBg = document.querySelector('.drawer-bg');
  let opener = null;
  function openCart() {
    if (!drawer) return;
    opener = document.activeElement;
    drawer.inert = false;
    drawer.classList.add('is-open');
    drawerBg.classList.add('is-open');
    document.body.style.overflow = 'hidden';
    drawer.querySelector('[data-cart-close]')?.focus();
  }
  function closeCart() {
    if (!drawer?.classList.contains('is-open')) return;
    drawer.classList.remove('is-open');
    drawerBg.classList.remove('is-open');
    drawer.inert = true;
    document.body.style.overflow = '';
    opener?.focus?.();
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-cart-open]')) openCart();
    if (e.target.closest('[data-cart-close]')) closeCart();
    const add = e.target.closest('[data-add]');
    if (add) addLine(add.dataset.add);
    if (e.target.closest('[data-add-pdp]')) addLine(pdpId, pdpState().pack, pdpState().mode);
    const go = e.target.closest('[data-cart-checkout][aria-disabled]');
    if (go) e.preventDefault();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeCart(); setMenu(false); closeDrops(); setLangMenu(false); } });
  const nav = document.querySelector('[data-nav]');
  const hero = document.querySelector('.hero');
  const toggle = nav?.querySelector('[data-toggle]');
  if (nav && hero) {
    const onScroll = () => nav.classList.toggle('is-solid', window.scrollY > hero.offsetHeight - 90);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }
  function setMenu(open) {
    if (!toggle) return;
    nav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    document.body.style.overflow = open ? 'hidden' : '';
    setMenuLabel();
  }
  function setMenuLabel() {
    if (toggle) toggle.setAttribute('aria-label', t(toggle.getAttribute('aria-expanded') === 'true' ? 'nav.menuClose' : 'nav.menuOpen'));
  }
  toggle?.addEventListener('click', () => setMenu(!nav.classList.contains('is-open')));
  const setDrop = (item, open) => {
    item.classList.toggle('is-open', open);
    item.querySelector('[data-drop]').setAttribute('aria-expanded', String(open));
  };
  const closeDrops = () => document.querySelectorAll('.has-drop.is-open').forEach((it) => setDrop(it, false));
  document.querySelectorAll('[data-drop]').forEach((b) => b.addEventListener('click', () => {
    const item = b.closest('.has-drop');
    setDrop(item, !item.classList.contains('is-open'));
  }));
  document.addEventListener('click', (e) => {
    document.querySelectorAll('.has-drop.is-open').forEach((it) => { if (!it.contains(e.target) || e.target.closest('.drop a, .drop [data-add]')) setDrop(it, false); });
  });
  nav?.querySelectorAll('#menu a').forEach((a) => a.addEventListener('click', () => setMenu(false)));
  const moreBtn = document.querySelector('[data-more]');
  const lessBtn = document.querySelector('[data-less]');
  const extras = [...document.querySelectorAll('[data-extra]')];
  function setMore(open) {
    extras.forEach((c, i) => { c.hidden = !open; c.style.setProperty('--i', i % 3); c.classList.toggle('pop', open); });
    moreBtn.hidden = open;
    lessBtn.hidden = !open;
    (open ? extras[0].querySelector('button') : moreBtn).focus({ preventScroll: open });
  }
  moreBtn?.addEventListener('click', () => setMore(true));
  lessBtn?.addEventListener('click', () => setMore(false));
  const themeBtn = document.querySelector('[data-theme-toggle]');
  const syncTheme = () => themeBtn?.setAttribute('aria-pressed', String(html.dataset.theme === 'dark'));
  syncTheme();
  themeBtn?.addEventListener('click', () => {
    html.dataset.theme = html.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('nk-theme', html.dataset.theme); } catch {  }
    syncTheme();
  });
  function setLangMenu(open, focusBtn) {
    if (!langMenu) return;
    langMenu.classList.toggle('is-open', open);
    langBtn.setAttribute('aria-expanded', String(open));
    if (open) langMenu.querySelector('[aria-pressed="true"]')?.focus();
    else if (focusBtn) langBtn.focus();
  }
  langBtn?.addEventListener('click', () => setLangMenu(!langMenu.classList.contains('is-open')));
  langMenu?.querySelectorAll('[data-set-lang]').forEach((b) => b.addEventListener('click', () => {
    try { localStorage.setItem('nk-lang', b.dataset.setLang); } catch {  }
    applyLang(b.dataset.setLang);
    setLangMenu(false, true);
  }));
  langMenu?.addEventListener('keydown', (e) => {
    const items = [...langMenu.querySelectorAll('[data-set-lang]')];
    const i = items.indexOf(document.activeElement);
    if (e.key === 'Escape' && langMenu.classList.contains('is-open')) { e.stopPropagation(); setLangMenu(false, true); }
    if (i < 0 || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const next = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 }[e.key];
    items[(next + items.length) % items.length].focus();
  });
  document.addEventListener('click', (e) => { if (langMenu && !langMenu.contains(e.target)) setLangMenu(false); });
  function pdpState() {
    const mode = document.querySelector('input[name="mode"]:checked')?.value || 'once';
    const pack = Number(document.querySelector('input[name="pack"]:checked')?.value || 1);
    return { mode, pack };
  }
  function updatePdp() {
    const total = document.querySelector('[data-total]');
    if (!total) return;
    const { mode, pack } = pdpState();
    const sum = unitPrice(pdpId, pack, mode);
    total.textContent = fmt(sum);
    document.querySelectorAll('[data-total-mini]').forEach((el) => { el.textContent = fmt(sum); });
    document.querySelectorAll('[data-mode-price]').forEach((el) => { el.textContent = fmt(unitPrice(pdpId, pack, el.dataset.modePrice)); });
    const perDay = document.querySelector('[data-perday]');
    if (perDay) perDay.textContent = t('pdp.perDay').replace('{p}', fmt(round2(sum / (30 * pack))));
  }
  document.querySelectorAll('input[name="mode"], input[name="pack"]').forEach((i) => i.addEventListener('change', updatePdp));
  const mainImg = document.querySelector('[data-gallery-main]');
  document.querySelectorAll('.thumb').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('.thumb').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    mainImg.src = b.dataset.src;
    mainImg.classList.toggle('is-contain', 'contain' in b.dataset);
    mainImg.alt = t(b.dataset.alt);
    mainImg.dataset.i18nAttr = `alt:${b.dataset.alt}`;
    origAttr.delete(mainImg);
  }));
  function renderSummary() {
    const box = document.querySelector('[data-summary-items]');
    if (!box) return;
    const sub = subtotal();
    const ship = !cart.length || sub >= FREE_FROM ? 0 : SHIPPING;
    box.innerHTML = cart.length ? cart.map((l) => lineHtml(l, false)).join('') : `<p class="empty">${t('co.emptyCart')} <a class="link" href="${ROOT}index.html#produkte">${t('nav.products')}</a></p>`;
    document.querySelector('[data-sum-sub]').textContent = fmt(sub);
    document.querySelector('[data-sum-ship]').textContent = ship ? fmt(ship) : t('co.free');
    document.querySelector('[data-sum-total]').textContent = fmt(round2(sub + ship));
    const sp = document.querySelector('[data-ship-price]');
    if (sp) sp.textContent = ship || !cart.length ? fmt(SHIPPING) : t('co.free');
    const submit = document.querySelector('[data-checkout-submit]');
    if (submit) submit.disabled = !cart.length;
  }
  const form = document.querySelector('[data-checkout]');
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!form.reportValidity() || !cart.length) return;
    const done = form.querySelector('[data-checkout-done]');
    done.hidden = false;
    done.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduce && 'IntersectionObserver' in window) {
    document.querySelectorAll('[data-stagger]').forEach((g) => [...g.children].forEach((c, i) => {
      if (c.hidden) return;
      c.setAttribute('data-reveal', '');
      c.style.setProperty('--i', i % 4);
    }));
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      e.target.classList.add('is-in');
      setTimeout(() => { e.target.removeAttribute('data-reveal'); e.target.classList.remove('is-in'); }, 1700);
    }), { rootMargin: '0px 0px -8% 0px' });
    html.classList.add('rv');
    document.querySelectorAll('[data-reveal]').forEach((el) => io.observe(el));
    document.addEventListener('focusin', (e) => {
      const r = e.target.closest?.('[data-reveal]');
      if (r) { r.style.transition = 'none'; r.classList.add('is-in'); }
    });
  }
  document.querySelectorAll('[data-count]').forEach((el) => {
    if (reduce || !('IntersectionObserver' in window)) return;
    const end = Number(el.dataset.count);
    el.textContent = '0';
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const step = (now) => {
        const p = Math.min((now - start) / 1400, 1);
        el.textContent = String(Math.round(end * (1 - Math.pow(1 - p, 3))));
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }, { threshold: 0.6 });
    io.observe(el);
  });
  applyLang(lang);
})();
