import * as core from './order-core.mjs';

const cat = JSON.parse(document.getElementById('cat-data').textContent);
const BASE = cat.base;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- служебное ----------
const store = {
  get(k) { try { return sessionStorage.getItem(k) || ''; } catch { return ''; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch { /* приватный режим */ } },
};
let toastTimer;
function toast(text) {
  const t = $('.toast');
  if (!t) return;
  t.textContent = text;
  // поверх открытого окна заказа: popover живёт в верхнем слое
  try { if (t.matches(':popover-open')) t.hidePopover(); t.showPopover(); } catch { t.hidden = false; }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { try { t.hidePopover(); } catch { t.hidden = true; } }, 3400);
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}
const today = core.isoDate(new Date());

// ---------- подгонка сеток под крупный шрифт телефона ----------
const FIT = [['.shop-grid', '.card-name'], ['.pick-sets', '.pick-name'], ['.chips-budget', '.chip']];
function fitLayout() {
  for (const [g, h] of FIT) {
    $$(g).forEach((grid) => {
      grid.classList.remove('is-stacked');
      if ($$(h, grid).some((el) => el.scrollWidth > el.clientWidth + 1)) grid.classList.add('is-stacked');
    });
  }
  $$('.ny-name, .section-title, .inner-h1, .hero-wish, .ny-banner-title').forEach((h) => {
    h.classList.remove('is-tight');
    if (h.scrollWidth > h.clientWidth + 1) h.classList.add('is-tight');
  });
}
window.__fitLayout = fitLayout;
let fitTimer;
addEventListener('resize', () => { clearTimeout(fitTimer); fitTimer = setTimeout(fitLayout, 120); });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitLayout);

// ---------- меню ----------
(function menu() {
  const btn = $('[data-qa="menu-btn"]');
  const nav = $('#nav');
  if (!btn || !nav) return;
  btn.addEventListener('click', () => {
    const open = !nav.classList.contains('is-open');
    nav.classList.toggle('is-open', open);
    btn.setAttribute('aria-expanded', String(open));
  });
  nav.addEventListener('click', (e) => {
    if (e.target.closest('a') && nav.classList.contains('is-open')) {
      nav.classList.remove('is-open');
      btn.setAttribute('aria-expanded', 'false');
    }
  });
})();

// ---------- "написать в ВК" с копированием текста ----------
document.addEventListener('click', async (e) => {
  const vk = e.target.closest('a[data-channel="vk"]');
  if (vk) {
    const ta = $('#order-text');
    if (ta) {
      const ok = await copy(ta.value);
      if (ok) toast('Текст заявки скопирован. Вставьте его в сообщения группы');
      else { const d = $('.order-text'); if (d) d.open = true; toast('Скопируйте текст заявки вручную и вставьте в сообщение'); }
    }
    return;
  }
  const ask = e.target.closest('[data-ask]');
  if (ask) {
    const ok = await copy(ask.dataset.ask);
    toast(ok ? 'Текст скопирован, вставьте его в сообщение' : ask.dataset.ask);
    window.open(cat.vk, '_blank', 'noopener');
  }
});

// ---------- окно заказа (главная и новогодняя страница) ----------
const dlg = $('#zakaz');
const composer = dlg && $('[data-composer]', dlg);
let st = null;
let renderSummary = () => {};
if (composer) {
  const wantOpen = location.hash === '#zakaz';
  const qp = new URLSearchParams(location.search);
  st = {
    set: qp.get('set') || 'na-dengi',
    size: qp.get('size') || '',
    variant: qp.get('var') || '',
    opts: {},
    receive: qp.get('r') === 'delivery' ? 'delivery' : 'pickup',
    date: qp.get('d') && qp.get('d') >= today ? qp.get('d') : '',
    time: qp.get('t') || '',
    budget: qp.get('b') || '',
    comment: store.get('sl-comment'),
    address: store.get('sl-address'),
    changing: false,
    today,
  };
  (qp.get('o') || '').split(',').filter(Boolean).forEach((pair) => {
    const [k, v] = pair.split(':');
    st.opts[k] = v || true;
  });
  const fix = () => {
    const set = core.findSet(cat, st.set);
    st.set = set.id;
    if (!set.sizes.some((z) => z.id === st.size)) st.size = set.sizes[0].id;
    if (set.variants && !set.variants.some((v) => v.id === st.variant)) st.variant = set.variants[0].id;
    if (!set.variants) st.variant = '';
    for (const k of Object.keys(st.opts)) if (!(set.options || []).some((o) => o.id === k)) delete st.opts[k];
  };
  fix();

  const dateEl = $('#order-date');
  const timeEl = $('#order-time');
  const commentEl = $('#order-comment');
  const addrEl = $('#order-address');
  dateEl.min = today;
  dateEl.value = st.date;
  timeEl.value = st.time;
  commentEl.value = st.comment;
  addrEl.value = st.address;

  // адрес меняем только пока окно открыто: иначе ломаются якоря и ссылки шапки
  function syncUrl() {
    if (!dlg.open) return;
    const p = new URLSearchParams();
    p.set('set', st.set); p.set('size', st.size);
    if (st.variant) p.set('var', st.variant);
    const o = Object.entries(st.opts).map(([k, v]) => (v === true ? k : `${k}:${v}`));
    if (o.length) p.set('o', o.join(','));
    if (st.receive === 'delivery') p.set('r', 'delivery');
    if (st.date) p.set('d', st.date);
    if (st.time) p.set('t', st.time);
    if (st.budget) p.set('b', st.budget);
    history.replaceState(null, '', `${location.pathname}?${p.toString()}#zakaz`);
  }

  function renderComposer(focusSel) {
    composer.innerHTML = core.composerHTML(cat, BASE, st);
    if (focusSel) { const f = $(focusSel, composer); if (f) f.focus({ preventScroll: true }); }
  }

  renderSummary = function () {
    const c = core.compute(cat, st);
    $('[data-summary]').innerHTML = core.summaryHTML(cat, st);
    $('#order-text').value = core.message(cat, st);
    $('[data-bar-total]').textContent = core.fmt(c.total);
    $('[data-bar-prepay]').textContent = `предоплата ${core.fmt(c.prepay)}`;
    const over = $('[data-over]');
    over.hidden = !c.over;
    if (c.over) over.textContent = `С дополнениями выходит за выбранный бюджет на ${core.fmt(c.over)}.`;
    $$('[data-receive]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.receive === st.receive)));
    $('[data-address]').hidden = st.receive !== 'delivery';
    $('[data-receive-note]').textContent = st.receive === 'delivery'
      ? 'Яндекс Курьером за счёт покупателя, оплата доставки при отправке.'
      : 'Район Ивушки, точный адрес сообщим после оформления.';
    $('[data-date-note]').textContent = c.isToday
      ? 'На сегодня уточним, успеем ли.'
      : 'Если точной даты пока нет, оставьте пустым: согласуем в ВК. Лучше за 1-2 дня.';
    const payBody = $('[data-pay-body]');
    if (payBody) payBody.innerHTML = core.payHTML(cat, st);
    syncUrl();
  };

  function render(focusSel) { fix(); renderComposer(focusSel); renderSummary(); fitLayout(); }

  composer.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-change-set')) { st.changing = !st.changing; render('[data-change-set]'); return; }
    if (b.dataset.set) {
      st.set = b.dataset.set; st.size = ''; st.opts = {}; st.variant = ''; st.changing = false;
      render('[data-change-set]');
      return;
    }
    if (b.dataset.size) { st.size = b.dataset.size; render(`[data-size="${b.dataset.size}"]`); return; }
    if (b.dataset.variant) { st.variant = b.dataset.variant; render(`[data-variant="${b.dataset.variant}"]`); return; }
    if (b.dataset.option) {
      const set = core.findSet(cat, st.set);
      const o = set.options.find((x) => x.id === b.dataset.option);
      if (st.opts[o.id]) delete st.opts[o.id];
      else st.opts[o.id] = o.choices ? o.choices[0].id : true;
      render(`[data-option="${o.id}"]`);
      return;
    }
    if (b.dataset.choice) { st.opts[b.dataset.choice] = b.dataset.value; render(`[data-choice="${b.dataset.choice}"][data-value="${b.dataset.value}"]`); }
  });
  $$('[data-receive]').forEach((b) => b.addEventListener('click', () => { st.receive = b.dataset.receive; renderSummary(); }));
  dateEl.addEventListener('input', () => {
    if (dateEl.value && dateEl.value < today) dateEl.value = today;
    st.date = dateEl.value || '';
    renderSummary();
  });
  timeEl.addEventListener('input', () => { st.time = timeEl.value; renderSummary(); });
  commentEl.addEventListener('input', () => { st.comment = commentEl.value; store.set('sl-comment', st.comment); renderSummary(); });
  addrEl.addEventListener('input', () => { st.address = addrEl.value; store.set('sl-address', st.address); renderSummary(); });
  $('[data-copy]').addEventListener('click', async () => {
    const ok = await copy($('#order-text').value);
    toast(ok ? 'Текст заявки скопирован' : 'Выделите текст и скопируйте вручную');
  });

  // открыть и закрыть
  let lastTrigger = null;
  const root = document.documentElement;
  function openOrder(setId, sizeId, trigger) {
    if (setId) { st.set = setId; st.size = sizeId || ''; st.opts = {}; st.variant = ''; }
    st.changing = false;
    lastTrigger = trigger || null;
    render();
    if (!dlg.open) { if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', ''); }
    root.classList.add('has-modal');
    $('.order-scroll', dlg).scrollTop = 0;
    syncUrl();
    const f = $('[data-size][aria-pressed="true"]', dlg) || $('[data-change-set]', dlg);
    if (f) f.focus({ preventScroll: true });
  }
  let leaving = false;
  addEventListener('beforeunload', () => { leaving = true; });
  addEventListener('pagehide', () => { leaving = true; });
  dlg.addEventListener('close', () => {
    root.classList.remove('has-modal');
    if (leaving) return;
    history.replaceState(null, '', location.pathname);
    if (lastTrigger && document.contains(lastTrigger)) lastTrigger.focus({ preventScroll: true });
  });
  $('[data-order-close]').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  document.addEventListener('click', (e) => {
    const p = e.target.closest('[data-pick]');
    if (!p) return;
    e.preventDefault();
    openOrder(p.dataset.pick, p.dataset.pickSize, p);
  });

  // нижняя панель на телефоне прячется, когда итог уже на экране
  const bar = $('[data-order-bar]');
  const side = $('.order-side', dlg);
  if (bar && side && 'IntersectionObserver' in window) {
    new IntersectionObserver(([en]) => { bar.classList.toggle('is-hidden', en.isIntersecting); }, { root: $('.order-scroll', dlg), threshold: 0.15 }).observe(side);
  }

  // окно "как пройдёт оплата"
  const pay = $('#pay-demo');
  const payBtn = $('[data-qa="pay-online"]');
  payBtn.addEventListener('click', () => {
    $('[data-pay-body]').innerHTML = core.payHTML(cat, st);
    if (pay.showModal) pay.showModal(); else pay.setAttribute('open', '');
  });
  $('[data-pay-close]').addEventListener('click', () => pay.close());
  pay.addEventListener('close', () => payBtn.focus({ preventScroll: true }));
  pay.addEventListener('click', (e) => { if (e.target === pay) pay.close(); });

  render();
  if (wantOpen) openOrder('', '', null);
}

// ---------- витрина с подбором по сумме ----------
const shelfEl = $('[data-shelf]');
if (shelfEl) {
  const moreWrap = $('[data-more-wrap]');
  const NOTE = {
    all: 'Цена зависит от размера. Самые доступные размеры показаны первыми.',
    more: 'Большие подарки обсуждаем в сообщениях: Евгения подскажет размер и дату.',
    num: 'Для каждого набора показан самый большой размер, который укладывается в сумму.',
  };
  function setBudget(b) {
    shelfEl.innerHTML = core.showcaseHTML(cat, BASE, b);
    shelfEl.classList.remove('is-expanded');
    $$('#nabory [data-budget]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.budget === b)));
    $('[data-shop-note]').textContent = b === 'all' ? NOTE.all : b === 'more' ? NOTE.more : NOTE.num;
    const extra = $$('.is-extra', shelfEl).length;
    moreWrap.hidden = !extra;
    $('[data-more-n]').textContent = String(extra);
    if (st) { st.budget = b === 'all' || b === 'more' ? '' : b; renderSummary(); }
    fitLayout();
  }
  $$('#nabory [data-budget]').forEach((x) => x.addEventListener('click', () => setBudget(x.dataset.budget)));
  $('[data-show-more]').addEventListener('click', () => {
    shelfEl.classList.add('is-expanded');
    moreWrap.hidden = true;
    const first = $('.is-extra .card-btn', shelfEl);
    if (first) first.focus({ preventScroll: true });
  });
  const b0 = new URLSearchParams(location.search).get('b');
  if (b0 && ['1500', '3000', '5000', 'more'].includes(b0)) setBudget(b0);
}

// ---------- первый экран: пожелание ----------
const frame = $('.penal[data-wish-frame]');
if (frame) {
  const PHOTO = { 'na-dengi': { photo: 'm03', sleeve: 'black' }, 'na-lyubov': { photo: 'm02', sleeve: 'white' } };
  function swapWish(b) {
    const id = b.dataset.wish;
    const w = PHOTO[id];
    const img = $('.penal-photo', frame);
    const im = cat.images[w.photo];
    img.srcset = im.w.map((x) => `${BASE}img/${im.name}-${x}.jpg ${x}w`).join(', ');
    img.src = `${BASE}img/${im.name}-${im.w[1] || im.w[0]}.jpg`;
    img.style.objectPosition = im.pos || '';
    img.alt = core.findSet(cat, id).alt;
    frame.dataset.sleeve = w.sleeve;
    frame.dataset.wishFrame = id;
    $('[data-wish-desc]').textContent = b.dataset.desc;
    $('[data-wish-size]').textContent = b.dataset.size;
    $('[data-wish-price]').textContent = b.dataset.price;
    const pick = $('[data-qa="hero-cta"]');
    pick.dataset.pick = id;
    pick.dataset.pickSize = '500';
  }
  $$('[data-wish]').forEach((b) => b.addEventListener('click', () => {
    if (frame.dataset.wishFrame === b.dataset.wish) return;
    $$('[data-wish]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    if (reduceMotion()) { swapWish(b); return; }
    frame.classList.add('is-closing');
    setTimeout(() => { swapWish(b); frame.classList.remove('is-closing'); }, 380);
  }));
}

fitLayout();
