// Общая логика сборщика: одна и та же для сборки страниц (Node) и браузера.
export const NB = ' ';

export function fmt(n) {
  const s = String(Math.round(n));
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, NB) + NB + '₽';
}

const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

export function isoDate(d) {
  const p = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function dateWords(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return '';
  return `${d}${NB}${MONTHS[m - 1]}`;
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

export function findSet(cat, id) {
  return cat.sets.find((s) => s.id === id) || cat.sets[0];
}

export function findSize(set, id) {
  return set.sizes.find((z) => z.id === String(id)) || set.sizes[0];
}

export function setName(set, variant) {
  if (set.variants && set.variants.length) {
    const v = set.variants.find((x) => x.id === variant) || set.variants[0];
    return v.name;
  }
  return set.name;
}

export function sizeText(set, size) {
  // "размер M, 450 г (9-12 ягод)" / "750 г (15-18 ягод)" / "9 орешков"
  if (size.kind === 'letter') return `размер ${size.label}, ${size.weight} (${size.count})`;
  if (size.kind === 'weight') return `${size.weight} (${size.count})`;
  return size.count;
}

export function sizeShort(size) {
  if (size.kind === 'letter') return `${size.label} - ${size.weight}, ${size.count}`;
  if (size.kind === 'weight') return `${size.weight}, ${size.count}`;
  return size.count;
}

export function optionLines(set, opts) {
  const out = [];
  for (const o of set.options || []) {
    const v = opts[o.id];
    if (!v) continue;
    if (o.choices) {
      const ch = o.choices.find((c) => c.id === v) || o.choices[0];
      out.push({ text: ch.line, price: o.price });
    } else {
      out.push({ text: o.line, price: o.price });
    }
  }
  return out;
}

export function compute(cat, st) {
  const set = findSet(cat, st.set);
  const size = findSize(set, st.size);
  const opts = optionLines(set, st.opts || {});
  const total = size.price + opts.reduce((a, o) => a + o.price, 0);
  const prepay = total / 2;
  const today = st.today || '';
  const isToday = !!st.date && st.date === today;
  const budget = Number(st.budget) || 0;
  const over = budget && total > budget ? total - budget : 0;
  return { set, size, opts, total, prepay, isToday, over };
}

export function totalLine(c, st) {
  let s = `Итого: ${fmt(c.total)}, предоплата 50% - ${fmt(c.prepay)}`;
  if (st.receive === 'delivery') s += '. Доставку Яндекс Курьером оплачиваете при отправке';
  return s;
}

export function whenText(st, mode) {
  const d = dateWords(st.date);
  if (d && st.time) return `${d}, ${st.time}`;
  if (d) return mode === 'msg' ? `${d}, время подскажу` : `${d}, время согласуем`;
  if (st.time) return mode === 'msg' ? `дату подскажу, ${st.time}` : `дату согласуем, ${st.time}`;
  return 'дату и время согласуем';
}

export function message(cat, st) {
  const c = compute(cat, st);
  const name = setName(c.set, st.variant);
  const kind = c.set.kind || 'набор';
  const lines = [];
  const what = c.set.msg ? c.set.msg : `${kind} "${name}"`;
  lines.push(`Здравствуйте, Евгения! Хочу заказать ${what}, ${sizeText(c.set, c.size)}.`);
  if (c.opts.length) lines.push(`Дополнительно: ${c.opts.map((o) => `${o.text} +${fmt(o.price)}`).join(', ')}.`);
  if (st.receive === 'delivery') {
    lines.push(`Доставка Яндекс Курьером, адрес: ${st.address ? st.address.trim() : 'напишу'}. Доставку оплачу при отправке.`);
  } else {
    lines.push('Самовывоз, район Ивушки.');
  }
  lines.push(`Когда: ${whenText(st, 'msg')}.`);
  if (c.isToday) lines.push('На сегодня уточним, успеем ли.');
  lines.push(`Итого: ${fmt(c.total)}, предоплата 50% - ${fmt(c.prepay)}.`);
  if (st.comment && st.comment.trim()) lines.push(`Комментарий: ${st.comment.trim()}`);
  return lines.join('\n');
}

// Витрина: "все" - в заданном порядке с минимальной ценой; бюджет - самый большой размер не дороже суммы.
export const ALL_ORDER = ['novogodniy', 'simvol-2027', 'klassik', 'na-dengi', 'na-lyubov', 'dvoynoy', 'snezhnoe-utro', 'oreshki', 'alya-rus'];
export function showcase(cat, budget) {
  const asks = cat.asks || [];
  if (!budget || budget === 'all') {
    const sets = ALL_ORDER.map((id) => cat.sets.find((s) => s.id === id)).filter(Boolean)
      .map((set) => ({ type: 'set', set, size: set.sizes.reduce((a, z) => (z.price < a.price ? z : a)), all: true }));
    return [...sets, ...asks.map((it) => ({ type: 'ask', it }))];
  }
  if (budget === 'more') return asks.filter((it) => it.to > 5000).map((it) => ({ type: 'ask', it, price: it.from }));
  const b = Number(budget) || 3000;
  const rows = [];
  cat.sets.forEach((set, i) => {
    const fit = set.sizes.filter((z) => z.price <= b);
    if (!fit.length) return;
    rows.push({ type: 'set', set, size: fit.reduce((a, x) => (x.price > a.price ? x : a)), i, price: 0 });
  });
  rows.forEach((r) => { r.price = r.size.price; });
  asks.forEach((it, i) => { if (it.from <= b) rows.push({ type: 'ask', it, i: 100 + i, price: it.from }); });
  rows.sort((a, b2) => b2.price - a.price || a.i - b2.i);
  return rows;
}

function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

export function minPrice(set) {
  return Math.min(...set.sizes.map((z) => z.price));
}

// ---------- разметка (строки HTML) ----------

export function imgTag(img, base, sizes, alt, cls = '', eager = false) {
  // img: {name, w:[...], h, ratio} файлы img/<name>-<w>.jpg
  const ws = img.w;
  const src = `${base}img/${img.name}-${ws[Math.min(1, ws.length - 1)]}.jpg`;
  const srcset = ws.map((w) => `${base}img/${img.name}-${w}.jpg ${w}w`).join(', ');
  const width = ws[ws.length - 1];
  const height = Math.round(width * img.ratio);
  const pos = img.pos ? ` style="object-position:${img.pos}"` : '';
  return `<img src="${src}" srcset="${srcset}" sizes="${sizes}" width="${width}" height="${height}" alt="${esc(alt)}"${cls ? ` class="${cls}"` : ''}${pos} ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
}

export function showcaseHTML(cat, base, budget) {
  const items = showcase(cat, budget);
  const all = !budget || budget === 'all';
  const sizes = '(min-width: 64rem) 30vw, (min-width: 40rem) 45vw, 46vw';
  return items.map((x, n) => {
    const extra = all && n >= 6 ? ' is-extra' : '';
    if (x.type === 'ask') {
      const it = x.it;
      return `
      <article class="card${extra}">
        <div class="card-photo">${imgTag(cat.images[it.photo], base, sizes, it.alt)}</div>
        <div class="card-body">
          <h3 class="card-name">${esc(it.name)}</h3>
          <p class="card-meta"><span class="card-tag">${esc(it.tag)}</span> · ${esc(it.unit)}</p>
          <p class="card-price">${it.to > it.from ? 'от ' : ''}${fmt(it.from)}</p>
          <button type="button" class="btn btn-ghost card-btn" data-ask="${esc(it.ask)}">Обсудить в ВК</button>
        </div>
      </article>`;
    }
    const { set, size } = x;
    const many = set.sizes.length > 1;
    const min = minPrice(set);
    const meta = x.all && many ? `${set.sizes.length} ${plural(set.sizes.length, 'размер', 'размера', 'размеров')}` : sizeShort(size);
    const price = x.all && many ? `от ${fmt(min)}` : fmt(size.price);
    const sub = !x.all && many && min < size.price ? `<p class="card-sub">Другие размеры от ${fmt(min)}</p>` : '';
    return `
      <article class="card${extra}">
        <div class="card-photo">${imgTag(cat.images[set.photo], base, sizes, set.alt)}</div>
        <div class="card-body">
          <h3 class="card-name">${esc(set.name)}</h3>
          <p class="card-meta"><span class="card-tag">${esc(set.tag)}</span> · ${esc(meta)}</p>
          <p class="card-price">${price}</p>${sub}
          <button type="button" class="btn btn-ghost card-btn" data-pick="${set.id}" data-pick-size="${size.id}">Выбрать</button>
        </div>
      </article>`;
  }).join('');
}

export function composerHTML(cat, base, st) {
  const c = compute(cat, st);
  const set = c.set;
  const setsHTML = cat.sets.map((s) => `
        <button type="button" class="pick-set" data-set="${s.id}" aria-pressed="${s.id === set.id}">
          ${imgTag(cat.images[s.photo], base, '56px', '', 'pick-thumb')}
          <span class="pick-name">${esc(s.name)}</span>
          <span class="pick-from">от ${fmt(minPrice(s))}</span>
        </button>`).join('');
  const sizesHTML = set.sizes.map((z) => `
        <button type="button" class="pick-size" data-size="${z.id}" aria-pressed="${z.id === c.size.id}">
          <span class="pick-size-label">${esc(z.kind === 'letter' ? z.label : z.kind === 'weight' ? z.weight : z.count)}</span>
          <span class="pick-size-meta">${esc(z.kind === 'letter' ? `${z.weight}, ${z.count}` : z.kind === 'weight' ? z.count : '')}</span>
          <span class="pick-size-price">${fmt(z.price)}</span>
        </button>`).join('');
  const variantHTML = set.variants ? `
      <fieldset class="step">
        <legend class="step-title">Вариант набора</legend>
        <div class="seg">${set.variants.map((v) => `<button type="button" data-variant="${v.id}" aria-pressed="${(st.variant || set.variants[0].id) === v.id}">${esc(v.name)}</button>`).join('')}</div>
      </fieldset>` : '';
  const opts = set.options || [];
  const optsHTML = opts.length ? `
      <fieldset class="step">
        <legend class="step-title">Дополнительно</legend>
        <div class="opts">${opts.map((o) => {
          const v = (st.opts || {})[o.id];
          const sub = o.choices && v ? `<div class="seg seg-sm">${o.choices.map((ch) => `<button type="button" data-choice="${o.id}" data-value="${ch.id}" aria-pressed="${v === ch.id}">${esc(ch.label)}</button>`).join('')}</div>` : '';
          return `<div class="opt"><button type="button" class="opt-toggle" data-option="${o.id}" aria-pressed="${!!v}"><span>${esc(o.title)}</span><span class="opt-price">+${fmt(o.price)}</span></button>${sub}</div>`;
        }).join('')}</div>
      </fieldset>` : '';
  const name = setName(set, st.variant);
  return `
      <div class="chosen">
        <div class="chosen-photo">${imgTag(cat.images[set.photo], base, '128px', '', 'chosen-img')}</div>
        <div class="chosen-text">
          <p class="chosen-name">${esc(set.msg ? set.name : '"' + name + '"')}</p>
          <p class="card-tag">${esc(set.tag)}</p>
          <button type="button" class="link-btn" data-change-set aria-expanded="${!!st.changing}" aria-controls="pick-sets">${st.changing ? 'Скрыть наборы' : 'Изменить набор'}</button>
        </div>
      </div>
      <div class="pick-sets" id="pick-sets"${st.changing ? '' : ' hidden'}>${setsHTML}</div>
      <fieldset class="step">
        <legend class="step-title">Размер</legend>
        <div class="pick-sizes">${sizesHTML}</div>
        ${set.sizeNote ? `<p class="step-note">${esc(set.sizeNote)}</p>` : ''}
      </fieldset>${variantHTML}${optsHTML}`;
}

export function ticketHTML(cat, st) {
  const c = compute(cat, st);
  const name = setName(c.set, st.variant);
  const rows = [];
  rows.push(`<li><span>${esc(`${c.set.msg ? c.set.name : '"' + name + '"'}, ${sizeShort(c.size)}`)}</span><b>${fmt(c.size.price)}</b></li>`);
  for (const o of c.opts) rows.push(`<li><span>${esc(o.text)}</span><b>+${fmt(o.price)}</b></li>`);
  rows.push(`<li><span>${esc(whenText(st, 'ticket'))}${c.isToday ? ', на сегодня' : ''}</span></li>`);
  rows.push(`<li><span>${st.receive === 'delivery' ? `Доставка Яндекс Курьером${st.address ? ': ' + esc(st.address) : ''}` : 'Самовывоз, район Ивушки'}</span></li>`);
  if (st.comment && st.comment.trim()) rows.push(`<li><span>${esc(st.comment.trim())}</span></li>`);
  return `<p class="ticket-head"><span>Новая заявка</span><span class="ticket-sum">${fmt(c.total)}</span></p><ul class="ticket-rows">${rows.join('')}</ul>`;
}

export function payHTML(cat, st) {
  const c = compute(cat, st);
  const name = setName(c.set, st.variant);
  const step3 = c.isToday
    ? `<p class="pay-today">Сначала уточним, успеем ли, потом пришлём ссылку на оплату.</p>`
    : `<div class="pay-screen">
          <p class="pay-screen-head">Оплата заказа</p>
          <p class="pay-screen-item">${esc(c.set.msg ? c.set.name : '"' + name + '"')}, ${esc(sizeShort(c.size))}${c.opts.length ? ', ' + esc(c.opts.map((o) => o.text).join(', ')) : ''}</p>
          <p class="pay-screen-sum">Предоплата 50% - ${fmt(c.prepay)}</p>
          <button type="button" class="btn btn-accent" disabled aria-disabled="true">Оплатить картой или СБП</button>
          <p class="pay-screen-note">Демо: оплата не проводится. На запущенном сайте откроется защищённая страница платёжного сервиса.</p>
        </div>`;
  return `
      <ol class="pay-steps">
        <li><p class="pay-step-title">Заявка приходит Евгении</p><div class="ticket ticket-sm">${ticketHTML(cat, st)}</div></li>
        <li><p class="pay-step-title">Евгения подтверждает дату и время</p><p>Клубника готовится непосредственно к согласованной дате получения.</p></li>
        <li><p class="pay-step-title">Вам приходит ссылка на предоплату 50%</p>${step3}<p class="pay-after">После внесения предоплаты заказ считается оформленным.</p></li>
      </ol>`;
}

export function summaryHTML(cat, st) {
  const c = compute(cat, st);
  const name = setName(c.set, st.variant);
  const rows = [`<li><span>${esc(`${c.set.msg ? c.set.name : '"' + name + '"'}, ${sizeShort(c.size)}`)}</span><b>${fmt(c.size.price)}</b></li>`];
  for (const o of c.opts) rows.push(`<li><span>${esc(o.text)}</span><b>+${fmt(o.price)}</b></li>`);
  const recv = st.receive === 'delivery' ? `Доставка Яндекс Курьером${st.address ? ': ' + esc(st.address.trim()) : ''}, оплата доставки при отправке` : 'Самовывоз, район Ивушки';
  const when = st.date || st.time ? `Желаемая дата: ${esc(whenText(st, 'ticket'))}` : 'Дату и время согласуем в ВК';
  return `
        <p class="sum-head"><svg class="ico" width="18" height="26" aria-hidden="true"><use href="#s-berry"/></svg>Ваш заказ</p>
        <ul class="sum-rows">${rows.join('')}</ul>
        <div class="sum-total" id="order-total">
          <p><span>Итого</span><b>${fmt(c.total)}</b></p>
          <p class="sum-prepay"><span>Предоплата 50%</span><b>${fmt(c.prepay)}</b></p>
        </div>
        <ul class="sum-info"><li>${recv}</li><li>${when}${c.isToday ? '. На сегодня уточним, успеем ли' : ''}</li></ul>`;
}
