import * as core from './order-core.mjs';

const cat = JSON.parse(document.getElementById('cat-data').textContent);
const BASE = cat.base;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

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
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 3200);
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}
const today = core.isoDate(new Date());
const tomorrow = (() => { const d = new Date(); d.setDate(d.getDate() + 1); return core.isoDate(d); })();

// ---------- подгонка сеток под крупный шрифт телефона ----------
const FIT = [['.shelf', '.shelf-name'], ['.ng-grid', '.ng-name'], ['.pick-sets', '.pick-name']];
function fitLayout() {
  for (const [g, h] of FIT) {
    $$(g).forEach((grid) => {
      grid.classList.remove('is-stacked');
      if ($$(h, grid).some((el) => el.scrollWidth > el.clientWidth + 1)) grid.classList.add('is-stacked');
    });
  }
  $$('.more-card').forEach((card) => {
    card.classList.remove('is-stacked');
    const h = $('.more-name', card);
    if (h && h.scrollWidth > h.clientWidth + 1) card.classList.add('is-stacked');
  });
  $$('.ny-name, .line-name, .section-title, .inner-h1, .hero-wish').forEach((h) => {
    h.classList.remove('is-tight');
    if (h.scrollWidth > h.clientWidth + 1) h.classList.add('is-tight');
  });
}
window.__fitLayout = fitLayout;
let fitTimer;
addEventListener('resize', () => { clearTimeout(fitTimer); fitTimer = setTimeout(fitLayout, 120); });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitLayout);

// ---------- палитра (только демо) ----------
(function palette() {
  const btns = $$('[data-palette-set]');
  if (!btns.length) return;
  const qp = new URLSearchParams(location.search).get('p');
  let p = qp === 'el' ? 'el' : qp === 'vishnya' ? 'vishnya' : store.get('palette') || 'vishnya';
  const apply = () => {
    document.documentElement.dataset.palette = p;
    btns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.paletteSet === p)));
  };
  btns.forEach((b) => b.addEventListener('click', () => { p = b.dataset.paletteSet; store.set('palette', p); apply(); }));
  apply();
})();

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

// ---------- ссылки "написать" с копированием текста ----------
document.addEventListener('click', async (e) => {
  const vk = e.target.closest('a[data-channel="vk"]');
  if (vk) {
    const scope = vk.closest('.sheet') || document;
    const ta = scope === document ? $('#order-text') : $('[data-sheet-text]', scope);
    if (ta) {
      const ok = await copy(ta.value);
      toast(ok ? 'Текст заявки скопирован, вставьте его в сообщение' : 'Скопируйте текст заявки и вставьте в сообщение');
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

// ---------- главная: первый экран, подбор, сборщик ----------
const composer = $('[data-composer]');
if (composer) {
  const qp = new URLSearchParams(location.search);
  const st = {
    set: qp.get('set') || 'na-dengi',
    size: qp.get('size') || '',
    variant: qp.get('var') || '',
    opts: {},
    receive: qp.get('r') === 'delivery' ? 'delivery' : 'pickup',
    date: qp.get('d') && qp.get('d') >= today ? qp.get('d') : tomorrow,
    time: qp.get('t') || '',
    budget: qp.get('b') || '',
    comment: store.get('sl-comment'),
    address: store.get('sl-address'),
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

  function syncUrl() {
    const p = new URLSearchParams();
    p.set('set', st.set); p.set('size', st.size);
    if (st.variant) p.set('var', st.variant);
    const o = Object.entries(st.opts).map(([k, v]) => (v === true ? k : `${k}:${v}`));
    if (o.length) p.set('o', o.join(','));
    if (st.receive === 'delivery') p.set('r', 'delivery');
    if (st.date) p.set('d', st.date);
    if (st.time) p.set('t', st.time);
    if (st.budget) p.set('b', st.budget);
    const keepP = new URLSearchParams(location.search).get('p');
    if (keepP) p.set('p', keepP);
    history.replaceState(null, '', `${location.pathname}?${p.toString()}${location.hash}`);
  }

  function renderComposer(focusSel) {
    composer.innerHTML = core.composerHTML(cat, BASE, st);
    if (focusSel) { const f = $(focusSel, composer); if (f) f.focus({ preventScroll: true }); }
  }

  function renderSummary() {
    const c = core.compute(cat, st);
    $('[data-ticket]').innerHTML = core.ticketHTML(cat, st);
    $('#order-total').textContent = core.totalLine(c, st);
    const ta = $('#order-text');
    ta.value = core.message(cat, st);
    ta.style.height = 'auto';
    ta.style.height = `${ta.scrollHeight + 2}px`;
    const over = $('[data-over]');
    over.hidden = !c.over;
    if (c.over) over.textContent = `Набор с дополнениями выходит за бюджет на ${core.fmt(c.over)}.`;
    $$('[data-receive]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.receive === st.receive)));
    $('[data-address]').hidden = st.receive !== 'delivery';
    $('[data-receive-note]').textContent = st.receive === 'delivery'
      ? 'Яндекс Курьером за счёт покупателя, оплата доставки при отправке.'
      : 'Район Ивушки, точный адрес сообщим после оформления.';
    $('[data-date-note]').textContent = c.isToday
      ? 'На сегодня уточним, успеем ли.'
      : 'Лучше за 1-2 дня. Срочные заказы - по возможности.';
    const payBody = $('[data-pay-body]');
    if (payBody) payBody.innerHTML = core.payHTML(cat, st);
    syncUrl();
  }

  function render(focusSel) { fix(); renderComposer(focusSel); renderSummary(); fitLayout(); }

  function selectSet(id, size) {
    st.set = id; st.size = size || ''; st.opts = {}; st.variant = '';
    render();
  }

  composer.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.set) { selectSet(b.dataset.set); const f = $(`[data-set="${b.dataset.set}"]`, composer); if (f) f.focus({ preventScroll: true }); return; }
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
  dateEl.addEventListener('input', () => { st.date = dateEl.value && dateEl.value >= today ? dateEl.value : (dateEl.value ? today : ''); if (dateEl.value && dateEl.value < today) dateEl.value = today; renderSummary(); });
  timeEl.addEventListener('input', () => { st.time = timeEl.value; renderSummary(); });
  commentEl.addEventListener('input', () => { st.comment = commentEl.value; store.set('sl-comment', st.comment); renderSummary(); });
  addrEl.addEventListener('input', () => { st.address = addrEl.value; store.set('sl-address', st.address); renderSummary(); });

  $('[data-copy]').addEventListener('click', async () => {
    const ok = await copy($('#order-text').value);
    toast(ok ? 'Текст заявки скопирован' : 'Выделите текст и скопируйте вручную');
  });

  // выбор набора с полки, первого экрана и таблиц
  document.addEventListener('click', (e) => {
    const p = e.target.closest('[data-pick]');
    if (!p) return;
    selectSet(p.dataset.pick, p.dataset.pickSize);
    if (p.tagName !== 'A') {
      e.preventDefault();
      $('#zakaz').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
    const first = $('[aria-pressed="true"][data-set]', composer);
    if (first) first.focus({ preventScroll: true });
  });

  // полка бюджета
  const shelfEl = $('[data-shelf]');
  function setBudget(b) {
    st.budget = b;
    shelfEl.innerHTML = core.shelfHTML(cat, BASE, b);
    $$('#podbor [data-budget]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.budget === b)));
    $$('.hero [data-budget]').forEach((x) => x.classList.toggle('is-on', x.dataset.budget === b));
    $('[data-shelf-note]').textContent = b === 'more'
      ? 'Большие подарки обсуждаем в сообщениях: Евгения подскажет размер и дату.'
      : 'Самые подходящие к сумме - первыми. Фирменная упаковка входит в цену.';
    renderSummary();
    fitLayout();
  }
  $$('[data-budget]').forEach((x) => x.addEventListener('click', () => setBudget(x.dataset.budget)));
  if (st.budget) setBudget(st.budget);

  // переключатель пожеланий на первом экране
  const frame = $('.penal[data-wish-frame]');
  const WISH = {
    'na-dengi': { set: 'na-dengi', photo: 'm03', name: 'На деньги', sleeve: 'black' },
    'na-lyubov': { set: 'na-lyubov', photo: 'm02', name: 'На любовь', sleeve: 'white' },
  };
  function swapWish(id) {
    const w = WISH[id];
    const img = $('.penal-photo', frame);
    const im = cat.images[w.photo];
    img.srcset = im.w.map((x) => `${BASE}img/${im.name}-${x}.jpg ${x}w`).join(', ');
    img.src = `${BASE}img/${im.name}-${im.w[1] || im.w[0]}.jpg`;
    img.style.objectPosition = im.pos || '';
    img.alt = core.findSet(cat, w.set).alt;
    frame.dataset.sleeve = w.sleeve;
    frame.dataset.wishFrame = id;
    $('[data-wish-name]', frame).textContent = w.name;
    const pick = $('[data-qa="hero-pick"]');
    pick.dataset.pick = w.set;
    pick.dataset.pickSize = '500';
  }
  $$('[data-wish]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.wish;
    if (frame.dataset.wishFrame === id) return;
    $$('[data-wish]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { swapWish(id); return; }
    frame.classList.add('is-closing');
    setTimeout(() => { swapWish(id); frame.classList.remove('is-closing'); }, 380);
  }));

  // окно оплаты
  const dlg = $('#pay-demo');
  const payBtn = $('[data-qa="pay-online"]');
  payBtn.addEventListener('click', () => {
    $('[data-pay-body]').innerHTML = core.payHTML(cat, st);
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  });
  $('[data-pay-close]').addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', () => payBtn.focus());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });

  render();
}

// ---------- /novyy-god/: заявка прямо со страницы ----------
$$('[data-order-set]').forEach((b) => b.addEventListener('click', () => {
  const set = core.findSet(cat, b.dataset.orderSet);
  const size = core.findSize(set, b.dataset.orderSize);
  const sheet = document.getElementById(`sheet-${set.id}`);
  const what = set.msg ? set.msg : `набор "${set.variants ? set.variants[0].name : set.name}"`;
  const lines = [`Здравствуйте, Евгения! Хочу заказать ${what}, ${core.sizeText(set, size)} - ${core.fmt(size.price)}.`];
  if (set.variants) lines.push(`Вариант: "На любовь" или "Козочка моя" - уточню.`);
  lines.push('Дату, время и получение напишу.');
  $('[data-sheet-text]', sheet).value = lines.join('\n');
  $('[data-sheet-more]', sheet).href = `${BASE}?set=${set.id}&size=${size.id}#zakaz`;
  const wasOpen = !sheet.hidden && sheet.dataset.size === size.id;
  sheet.hidden = wasOpen;
  sheet.dataset.size = size.id;
  $$(`[data-order-set="${set.id}"]`).forEach((x) => x.setAttribute('aria-expanded', String(!wasOpen && x === b)));
}));

fitLayout();
