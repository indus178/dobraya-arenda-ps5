/* ============================================================
   Добрая аренда PS5 Slim — Telegram Mini App
   ============================================================ */

const CONFIG = {
  // Боевой URL Google Apps Script Web App («Добрая аренда PS5 Bot API»)
  API_URL: 'https://script.google.com/macros/s/AKfycbwgoiUOzHSxSjeWITYKqNOWljkXeVU0FXTclI-9evDgZJG1glVOiSFzjNX27Ut3YEffKw/exec',
  // Ссылка на профиль Авито (кнопка прямого перехода после отзыва в боте)
  AVITO_URL: 'https://www.avito.ru/user/b3588f66b5f85a3c41fe4aad132c7c47/profile?src=sharing',
  // Telegram ID Дани (967154402) и Олега (197110005)
  ADMIN_IDS: [967154402, 197110005],
  // После публикации на GitHub Pages для безопасности ставим false
  ALLOW_BROWSER_ADMIN_PREVIEW: false,
};

const DEFAULT_TARIFFS = [
  { id: '2days',   label: '2 суток',    sub: 'Минимальный срок', days: 2,  price: 3500,  active: true },
  { id: 'weekend', label: 'Выходные',   sub: 'Пт – Вс (3 дня)',  days: 3,  price: 4700,  active: true },
  { id: '1week',   label: '1 неделя',   sub: '7 дней',           days: 7,  price: 8200,  active: true },
  { id: '2weeks',  label: '2 недели',   sub: '14 дней',          days: 14, price: 12300, active: true },
  { id: '1month',  label: '1 месяц',    sub: '30 дней',          days: 30, price: 20000, active: true },
];

const CUSTOM_TARIFF_TILE = { id: 'custom', label: 'Свой срок', sub: 'Даты в календаре', days: 0, price: 0, active: true };

const DEFAULT_PROMOS = [
  { code: 'ИНДУС', percent: 10, active: true },
];

const DEFAULT_TEMPLATES = [
  {
    key: 'welcome',
    title: '1. Приветствие (/start)',
    text: 'Привет, {имя}! 👋\n\nЭто Добрая аренда: прокат PlayStation 5 Slim в Санкт-Петербурге (рейтинг 5.0 на Авито).\n\n🎮 В каждом комплекте: PS5 Slim, 2 геймпада, кейс, GTA 6, FC 27, UFC 6 и 500+ игр (PS Plus Deluxe + EA Play)\n⚡ В 95% случаев без залога после быстрой проверки\n🚚 Самовывоз (м. Беговая / м. Дыбенко) или доставка по СПб\n\nНажми кнопку ниже, чтобы посмотреть свободные даты и забронировать консоль:',
  },
  {
    key: 'order_created',
    title: '2. Заявка принята (сразу после брони)',
    text: '🎮 Заявка {заявка} принята!\n\n• {комплект} ({тариф})\n• Даты: {даты}\n• Сумма: {сумма} ₽\n\nСейчас проверим и подтвердим бронь. Сразу после подтверждения пришлём все детали!',
  },
  {
    key: 'confirmed_pickup',
    title: '3. Бронь подтверждена (Самовывоз)',
    text: '✅ Бронь {заявка} подтверждена!\n\n🎮 {комплект} закреплён за вами\n📅 Даты: {даты}\n📍 Самовывоз ({точка}): точный адрес и детали сейчас пришлём вам в переписке!\n💰 Сумма аренды: {сумма} ₽\n\nСкоро с вами свяжется Данил (@indusD) или Олег (@Big_chel).',
  },
  {
    key: 'confirmed_delivery',
    title: '4. Бронь подтверждена (Доставка)',
    text: '✅ Бронь {заявка} подтверждена!\n\n🎮 {комплект} закреплён за вами\n📅 Даты: {даты}\n🚚 Доставка по адресу: {адрес}\n💰 Сумма аренды: {сумма} ₽\n\nПо времени доставки и деталям с вами свяжется Данил (@indusD) или Олег (@Big_chel).',
  },
  {
    key: 'return_tomorrow',
    title: '5. Напоминание (завтра возврат в 11:00)',
    text: '⏰ Напоминание от «Доброй аренды»\n\nПривет, {имя}! Завтра ({дата_возврата}) день возврата вашей PlayStation 5 Slim ({комплект}).\n\nЕсли хотите продлить аренду ещё на пару дней или неделю, напишите нам: @indusD или @Big_chel 🎮',
  },
  {
    key: 'cancelled',
    title: '6. Заявка отменена',
    text: '❌ Заявка {заявка} отменена. Если нужно подобрать другие даты или комплект, просто откройте приложение снова или напишите @indusD.',
  },
  {
    key: 'done',
    title: '7. Аренда завершена (запрос отзыва)',
    text: '🙌 Спасибо, что выбрали «Добрую аренду»! Будем рады видеть вас снова.\n\nЕсли всё понравилось, оставьте, пожалуйста, пару слов в отзыве по кнопке ниже 👇',
  },
];

/**
 * Полностью автоматический расчёт стоимости аренды для ЛЮБОГО числа дней
 * на основе актуальной сетки активных тарифов (из Google-таблицы / админки).
 * - Совпадает с точным тарифом -> берёт его цену.
 * - Между двумя соседними тарифами -> плавная линейная интерполяция с округлением до 100 ₽
 *   и защитой (никогда не дороже следующего тарифа и не дешевле предыдущего).
 * - Выше максимального тарифа -> +средняя ставка последнего тарифа за каждый доп. день.
 */
function getActiveTariffPresets() {
  const list = (state && Array.isArray(state.tariffs) && state.tariffs.length ? state.tariffs : DEFAULT_TARIFFS)
    .filter(t => t.active !== false && Number(t.days) > 0 && Number(t.price) > 0)
    .slice()
    .sort((a, b) => Number(a.days) - Number(b.days));
  return list.length ? list : DEFAULT_TARIFFS;
}

function getMinRentalDays() {
  const active = getActiveTariffPresets();
  return Math.max(1, Number(active[0].days) || 2);
}

function calculateRentalPrice(days) {
  const pts = getActiveTariffPresets();
  const minDays = Number(pts[0].days);
  const d = Math.max(minDays, Number(days) || minDays);

  // Точное попадание в тариф
  const exact = pts.find(p => Number(p.days) === d);
  if (exact) return Number(exact.price);

  // Между двумя соседними тарифами
  for (let i = 0; i < pts.length - 1; i++) {
    const low = pts[i];
    const high = pts[i + 1];
    if (d > Number(low.days) && d < Number(high.days)) {
      const step = (Number(high.price) - Number(low.price)) / (Number(high.days) - Number(low.days));
      const raw = Number(low.price) + step * (d - Number(low.days));
      const rounded = Math.round(raw / 100) * 100;
      return Math.min(Number(high.price), Math.max(Number(low.price), rounded));
    }
  }

  // Больше максимального тарифа
  const last = pts[pts.length - 1];
  const dailyRate = Math.max(100, Math.round((Number(last.price) / Number(last.days)) / 50) * 50);
  return Number(last.price) + dailyRate * (d - Number(last.days));
}

function daysBetweenISO(startIso, endIso) {
  const a = parseISO(startIso);
  const b = parseISO(endIso);
  return Math.round((b - a) / 86400000);
}

function pluralDays(n) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return `${n} день`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${n} дня`;
  return `${n} дней`;
}

const DEFAULT_GAMES = ['GTA 6', 'FC 27', 'UFC 6', 'It Takes Two', 'A Way Out'];

const DEFAULT_KITS = [
  { id: 1, name: 'Комплект №1', edition: 'PS5 Slim Digital Edition (825 ГБ)', hasDisc: false, games: [...DEFAULT_GAMES] },
  { id: 2, name: 'Комплект №2', edition: 'PS5 Slim Digital Edition (825 ГБ)', hasDisc: false, games: [...DEFAULT_GAMES] },
  { id: 3, name: 'Комплект №3', edition: 'PS5 Slim с дисководом (1 ТБ)',      hasDisc: true,  games: [...DEFAULT_GAMES] },
  { id: 4, name: 'Комплект №4', edition: 'PS5 Slim Digital Edition (825 ГБ)', hasDisc: false, games: [...DEFAULT_GAMES] },
  { id: 5, name: 'Комплект №5', edition: 'PS5 Slim с дисководом (1 ТБ)',      hasDisc: true,  games: [...DEFAULT_GAMES] },
];

const DELIVERY_ZONES = [
  { id: 'primorsky_in',  name: 'Приморский район (внутри КАД)',                     price: 500  },
  { id: 'krasnogv_nev',  name: 'Красногвардейский / Невский район',                 price: 500  },
  { id: 'petr_vo_vyb_k', name: 'Петроградский / Василеостровский / Выборгский / Калининский', price: 800 },
  { id: 'cent_kir_fr_m', name: 'Центральный / Кировский / Фрунзенский / Московский', price: 1000 },
  { id: 'suburb_kad',    name: 'Мурино / Девяткино / Кудрово / Шушары / Приморский за КАД (Сестрорецк)', price: 1500 },
  { id: 'krasnoselsky',  name: 'Красносельский район',                              price: 1800 },
];

const REVIEWS = [
  { author: 'Геннадий',        date: '31 октября', tag: 'Аренда PS5 в СПб без залога',     text: 'Отличная PS5, консоль в идеальном состоянии! Джойстики чистые, не дрифтят, всё работает как часы. Огромное спасибо за оперативность, вежливость.' },
  { author: 'Савва',           date: '8 ноября',   tag: 'Аренда PS5 в СПб без залога',     text: 'Всё супер! Брали PS5 на выходные, всё понравилось, поэтому решили продлить ещё на неделю. Приставка в отличном состоянии, всё работает отлично.' },
  { author: 'Павел',           date: '25 октября', tag: 'Аренда PS5 в СПб с доставкой',    text: 'Доставил PS5, всё подключил и подробно объяснил, как пользоваться. Всё чётко, быстро и оперативно. Остались только положительные впечатления.' },
  { author: 'Мария',           date: '31 октября', tag: 'GTA 6 / FC 27 / UFC 6',           text: 'Все отлично, привезли вовремя, игры были установлены заранее, парень в восторге.' },
  { author: 'Денис Новиков',   date: '11 ноября',  tag: 'PlayStation 5 на прокат в СПб',   text: 'Отличный продавец, очень клиентоориентированный, буду обращаться ещё 👍' },
  { author: 'Олеся Юнгерова',  date: '24 октября', tag: 'PlayStation 5 в аренду СПб',      text: 'Всё супер, остались очень довольны! Плойка в отличном состоянии, всё работает без нареканий. Договорились быстро, забрали без проблем.' },
  { author: 'Maksim',          date: '17 октября', tag: 'Аренда PS5 в СПб с доставкой',    text: 'Все отлично! Приставка в идеальном состоянии. Удобно, что без залога. Обязательно буду обращаться ещё)' },
  { author: 'Мирослав',        date: '3 ноября',   tag: 'GTA 6 / FC 27 / UFC 6',           text: 'Спасибо огромное, очень удобно что такое есть! Если бы у вас ещё и кальян можно было бы взять м-мм..)' },
  { author: 'Мария Ливанова',  date: '2 ноября',   tag: 'PlayStation 5 на прокат в СПб',   text: 'Очень быстро обо всем договорились, брали в аренду на 2 дня, все довольны) Спасибо 😁' },
  { author: 'Александр',       date: '30 октября', tag: 'Аренда PS5 в СПб без залога',     text: 'Всё чётко, Данил был на связи и объяснил всё доходчиво. Спасибо!' },
  { author: 'Che',             date: '19 ноября',  tag: 'GTA 6 / FC 27 / UFC 6',           text: 'Все супер 🙏' },
  { author: 'Ruslan',          date: '12 октября', tag: 'Аренда PS5 в СПб с доставкой',    text: 'Все быстро чётко, всем спасибо.' },
];

const STATUS_META = {
  new:       { label: 'Новый',       cls: 'st-new' },
  confirmed: { label: 'Подтверждён', cls: 'st-confirmed' },
  active:    { label: 'В аренде',    cls: 'st-active' },
  return:    { label: 'К возврату',  cls: 'st-return' },
  done:      { label: 'Завершён',    cls: 'st-done' },
  cancelled: { label: 'Отменён',     cls: 'st-cancelled' },
};

// Статусы, которые реально занимают даты в календаре (по запросу Дани: только после подтверждения)
const BLOCKING_STATUSES = ['confirmed', 'active', 'return'];

/* ---------- Application State ---------- */
const state = {
  tab: 'book',
  adminSubtab: 'orders',
  adminFilter: 'all',
  isAdmin: false,
  tgUser: null,

  tariffId: '2days',
  kitId: 1,
  extraPads: 0,
  startDate: null, // 'YYYY-MM-DD'
  endDate: null,   // 'YYYY-MM-DD' (день возврата)
  customDays: 0,
  calYear: new Date().getFullYear(),
  calMonth: new Date().getMonth(),

  deliveryMode: 'pickup', // 'pickup' | 'delivery'
  pickupPoint: 'м. Беговая',
  detectedZoneId: null,
  addressCoords: null,

  promos: loadLocal('dobryi_promos', DEFAULT_PROMOS),
  appliedPromo: null, // { code, percent }

  tariffs: loadLocal('dobryi_tariffs', DEFAULT_TARIFFS),
  templates: loadLocal('dobryi_templates', DEFAULT_TEMPLATES),
  clientReviews: loadLocal('dobryi_client_reviews', []), // отзывы из бота (approved + pending для админа)
  reviewRating: 5,

  kits: loadLocal('dobryi_kits', DEFAULT_KITS),
  orders: loadLocal('dobryi_orders', buildDemoOrders()),
  journalBusy: [], // реальные активные интервалы из «Журнал заказов» (включая Авито)
};

function buildDemoOrders() {
  const today = new Date();
  const fmt = (offset) => {
    const d = new Date(today);
    d.setDate(d.getDate() + offset);
    return toISODate(d);
  };
  return [
    {
      id: 'DA-101',
      status: 'active',
      kitId: 1,
      tariffLabel: '1 неделя',
      days: 7,
      startDate: fmt(-5),
      endDate: fmt(1),
      extraPads: 0,
      deliveryMode: 'pickup',
      pickupPoint: 'м. Беговая',
      deliveryZone: '',
      deliveryPrice: 0,
      address: '',
      clientName: 'Дмитрий',
      phone: '+7 (921) 555-12-34',
      tgNick: '@dima_spb',
      totalPrice: 8200,
      createdAt: fmt(-5),
    },
    {
      id: 'DA-102',
      status: 'new',
      kitId: 3,
      tariffLabel: 'Выходные',
      days: 3,
      startDate: fmt(3),
      endDate: fmt(5),
      extraPads: 1,
      deliveryMode: 'delivery',
      pickupPoint: '',
      deliveryZone: 'Приморский район (внутри КАД)',
      deliveryPrice: 500,
      address: 'Комендантский пр., 12, кв. 45, под. 2, эт. 7, дом. 45К',
      clientName: 'Артём',
      phone: '+7 (911) 234-56-78',
      tgNick: '@artem_play',
      totalPrice: 5700,
      createdAt: fmt(0),
    },
  ];
}

function loadLocal(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (_) {
    return fallback;
  }
}

function saveLocal(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
}

/* ---------- Date Helpers ---------- */
function toISODate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseISO(str) {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function addDaysISO(iso, days) {
  const d = parseISO(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

function formatRuDate(iso) {
  if (!iso) return '';
  const d = parseISO(iso);
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}

function getBusyDatesForKit(kitId) {
  const busy = new Set();

  // 1. Если подключена реальная Google-таблица — читаем занятость из «Журнал заказов»
  // Интервал полуоткрытый [startDate, endDate): день возврата уже доступен следующему клиенту
  if (state.journalBusy && state.journalBusy.length) {
    const totalCountPerDay = {};
    state.journalBusy.forEach(item => {
      let cur = item.startDate;
      let guard = 0;
      while (cur < item.endDate && guard < 120) {
        totalCountPerDay[cur] = (totalCountPerDay[cur] || 0) + 1;
        if (item.kitId === kitId) {
          busy.add(cur);
        }
        cur = addDaysISO(cur, 1);
        guard++;
      }
    });
    // Если на какой-то день занято >= 5 консолей (включая общие брони без номера набора) — день занят для всех
    Object.keys(totalCountPerDay).forEach(day => {
      if (totalCountPerDay[day] >= state.kits.length) busy.add(day);
    });
    return busy;
  }

  // 2. Локальный демо-режим (до подключения API_URL)
  state.orders
    .filter(o => o.kitId === kitId && BLOCKING_STATUSES.includes(o.status))
    .forEach(o => {
      let cur = o.startDate;
      for (let i = 0; i < (o.days || 1); i++) {
        busy.add(cur);
        cur = addDaysISO(cur, 1);
      }
    });
  return busy;
}

function isRangeFree(kitId, startIso, days) {
  const busy = getBusyDatesForKit(kitId);
  let cur = startIso;
  for (let i = 0; i < days; i++) {
    if (busy.has(cur)) return false;
    cur = addDaysISO(cur, 1);
  }
  return true;
}

/* ---------- Initialization ---------- */
function init() {
  initTelegram();
  populateManualZones();
  renderTariffs();
  renderKits();
  renderCalendar();
  renderReviews();
  updateSummary();
  if (state.isAdmin) {
    document.getElementById('nav-admin').classList.remove('hidden');
    renderAdmin();
  }
  // Поддержка прямой ссылки ?tab=reviews (например из кнопки «Оставить отзыв»)
  const params = new URLSearchParams(window.location.search);
  const startTab = params.get('tab');
  if (startTab && ['book', 'reviews', 'contacts', 'admin'].includes(startTab)) {
    switchTab(startTab);
    if (startTab === 'reviews') {
      const box = document.getElementById('review-form-box');
      if (box) box.classList.remove('hidden');
    }
  }
  if (CONFIG.API_URL) {
    syncFromBackend(false);
  }
}

function initTelegram() {
  const tg = window.Telegram && window.Telegram.WebApp;
  if (tg && tg.initDataUnsafe && tg.initDataUnsafe.user) {
    tg.ready();
    tg.expand();
    if (tg.setHeaderColor) tg.setHeaderColor('#0b0613');
    if (tg.setBackgroundColor) tg.setBackgroundColor('#0b0613');
    const u = tg.initDataUnsafe.user;
    state.tgUser = u;
    const nameEl = document.getElementById('client-name');
    const nickEl = document.getElementById('client-tg');
    const revAuthorEl = document.getElementById('rev-author');
    if (!nameEl.value && u.first_name) nameEl.value = u.first_name;
    if (!nickEl.value && u.username) nickEl.value = '@' + u.username;
    if (revAuthorEl && !revAuthorEl.value && u.first_name) revAuthorEl.value = u.first_name;

    if (CONFIG.ADMIN_IDS.includes(Number(u.id))) {
      state.isAdmin = true;
    }
  } else if (CONFIG.ALLOW_BROWSER_ADMIN_PREVIEW) {
    // Открыто в обычном браузере (для проверки Даней на ПК)
    state.isAdmin = true;
  }
}

/* ---------- Navigation ---------- */
function switchTab(tab) {
  state.tab = tab;
  ['book', 'reviews', 'contacts', 'admin'].forEach(t => {
    document.getElementById('view-' + t).classList.toggle('hidden', t !== tab);
    const nav = document.getElementById('nav-' + t);
    if (nav) nav.classList.toggle('active', t === tab);
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (tab === 'admin') renderAdmin();
}

/* ---------- Tariffs ---------- */
function getSelectedTariff() {
  const minDays = getMinRentalDays();
  if (state.tariffId === 'custom') {
    const days = state.customDays >= minDays ? state.customDays : 0;
    return {
      id: 'custom',
      label: days ? `Свой срок (${pluralDays(days)})` : 'Свой срок',
      days: days,
      price: days ? calculateRentalPrice(days) : 0,
    };
  }
  const presets = getActiveTariffPresets();
  return presets.find(t => t.id === state.tariffId) || presets[0];
}

function renderTariffs() {
  const grid = document.getElementById('tariff-grid');
  const presets = getActiveTariffPresets();
  const minDays = getMinRentalDays();
  if (state.tariffId !== 'custom' && !presets.some(t => t.id === state.tariffId)) {
    state.tariffId = presets[0].id;
  }
  const tiles = [...presets, CUSTOM_TARIFF_TILE];

  grid.innerHTML = tiles.map(t => {
    const priceText = t.id === 'custom'
      ? (state.tariffId === 'custom' && state.customDays >= minDays ? `${calculateRentalPrice(state.customDays).toLocaleString('ru-RU')} ₽` : `от ${pluralDays(minDays)}`)
      : `${Number(t.price).toLocaleString('ru-RU')} ₽`;
    return `
      <button type="button" class="tariff-card ${t.id === state.tariffId ? 'active' : ''}"
              onclick="selectTariff('${escapeHtml(t.id)}')">
        <div class="tariff-name">${escapeHtml(t.label)}</div>
        <div class="tariff-sub">${escapeHtml(t.sub || pluralDays(t.days))}</div>
        <div class="tariff-price">${priceText}</div>
      </button>
    `;
  }).join('');
  const cur = getSelectedTariff();
  document.getElementById('selected-tariff-label').textContent =
    cur.price > 0 ? `${cur.label} · ${Number(cur.price).toLocaleString('ru-RU')} ₽` : 'Выберите 2 даты ниже';
}

function selectTariff(id) {
  state.tariffId = id;
  document.getElementById('cal-alt-box').classList.add('hidden');
  if (id === 'custom') {
    state.customDays = 0;
    state.endDate = null;
  } else {
    const preset = getActiveTariffPresets().find(t => t.id === id);
    if (state.startDate && preset) {
      if (isRangeFree(state.kitId, state.startDate, preset.days)) {
        state.endDate = addDaysISO(state.startDate, preset.days);
      } else {
        checkAlternatives(state.startDate, preset.days);
        state.startDate = null;
        state.endDate = null;
      }
    }
  }
  renderTariffs();
  renderCalendar();
  updateSummary();
}

/* ---------- Kits ---------- */
function renderKits() {
  const list = document.getElementById('kits-list');
  const todayIso = toISODate(new Date());
  let freeToday = 0;

  list.innerHTML = state.kits.map(kit => {
    const busyToday = getBusyDatesForKit(kit.id).has(todayIso);
    if (!busyToday) freeToday++;
    const statusBadge = busyToday
      ? `<span class="badge badge-pink">Занят сегодня</span>`
      : `<span class="badge badge-green">Свободен</span>`;

    const chips = kit.games.map((g, idx) =>
      `<span class="game-chip ${idx === 0 ? 'hot' : ''}">${escapeHtml(g)}</span>`
    ).join('');

    return `
      <div class="kit-card ${kit.id === state.kitId ? 'active' : ''}" onclick="selectKit(${kit.id})">
        <div class="kit-top">
          <div>
            <div class="kit-name">${escapeHtml(kit.name)}</div>
            <div class="kit-edition">${escapeHtml(kit.edition)}</div>
          </div>
          ${statusBadge}
        </div>
        <div class="games-wrap">${chips}<span class="game-chip">+ PS Plus Deluxe &amp; EA Play</span></div>
        <div class="kit-includes">В комплекте: PS5 Slim, 2 геймпада, питание, HDMI, Type-C, кейс</div>
      </div>
    `;
  }).join('');

  document.getElementById('kits-free-counter').textContent = `Сегодня свободно ${freeToday} из ${state.kits.length}`;
}

function selectKit(id) {
  state.kitId = id;
  document.getElementById('cal-alt-box').classList.add('hidden');
  if (state.startDate) {
    const cur = getSelectedTariff();
    if (cur.days > 0 && !isRangeFree(id, state.startDate, cur.days)) {
      state.startDate = null;
      state.endDate = null;
    }
  }
  renderKits();
  renderCalendar();
  updateSummary();
}

function changeExtraPads(delta) {
  state.extraPads = Math.max(0, Math.min(2, state.extraPads + delta));
  document.getElementById('extra-pads-val').textContent = state.extraPads;
  updateSummary();
}

/* ---------- Calendar ---------- */
function shiftMonth(delta) {
  state.calMonth += delta;
  if (state.calMonth > 11) { state.calMonth = 0; state.calYear++; }
  if (state.calMonth < 0)  { state.calMonth = 11; state.calYear--; }
  renderCalendar();
}

function renderCalendar() {
  const titleEl = document.getElementById('cal-month-title');
  const daysEl = document.getElementById('cal-days');
  const firstDay = new Date(state.calYear, state.calMonth, 1);
  titleEl.textContent = firstDay.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });

  const todayIso = toISODate(new Date());
  const busySet = getBusyDatesForKit(state.kitId);
  const tariff = getSelectedTariff();

  const selectedRange = new Set();
  if (state.startDate && state.endDate) {
    let cur = addDaysISO(state.startDate, 1);
    let guard = 0;
    while (cur < state.endDate && guard < 120) {
      selectedRange.add(cur);
      cur = addDaysISO(cur, 1);
      guard++;
    }
  }

  // Monday = 0 ... Sunday = 6
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(state.calYear, state.calMonth + 1, 0).getDate();

  let html = '';
  for (let i = 0; i < startOffset; i++) {
    html += `<div class="cal-day empty"></div>`;
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const iso = `${state.calYear}-${String(state.calMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const isPast = iso < todayIso;
    const isBusy = busySet.has(iso);
    let cls = 'cal-day ';
    if (isPast) cls += 'past';
    else if (isBusy && iso !== state.endDate) cls += 'busy';
    else if (iso === state.startDate) cls += 'selected-start';
    else if (iso === state.endDate) cls += 'selected-end';
    else if (selectedRange.has(iso)) cls += 'selected-range';
    else cls += 'free';

    // День, когда начинается чужая бронь, всё ещё можно выбрать как ДАТУ ВОЗВРАТА (endDate)
    const canPickAsEnd = state.startDate && !state.endDate && iso > state.startDate;
    const handler = (!isPast && (!isBusy || canPickAsEnd)) ? `onclick="pickDate('${iso}')"` : '';
    html += `<button type="button" class="${cls}" ${handler}>${day}</button>`;
  }
  daysEl.innerHTML = html;

  const lbl = document.getElementById('selected-dates-label');
  const hint = document.getElementById('cal-hint-bar');
  const minDays = getMinRentalDays();
  if (state.startDate && state.endDate) {
    const days = daysBetweenISO(state.startDate, state.endDate);
    lbl.textContent = `${formatRuDate(state.startDate)} – ${formatRuDate(state.endDate)} (${pluralDays(days)})`;
    hint.textContent = 'Кликните другую дату после старта, чтобы изменить дату возврата, или дату раньше — чтобы выбрать заново';
  } else if (state.startDate) {
    lbl.textContent = `Старт: ${formatRuDate(state.startDate)} → выберите возврат`;
    hint.textContent = `Теперь нажмите дату возврата в календаре (минимум ${pluralDays(minDays)})`;
  } else {
    lbl.textContent = 'Выберите дату';
    hint.textContent = state.tariffId === 'custom'
      ? `Нажмите дату начала, затем дату возврата (минимум ${pluralDays(minDays)})`
      : 'Нажмите дату начала (или кликните 2-ю дату позже, чтобы задать свой срок)';
  }
}

function pickDate(iso) {
  document.getElementById('cal-alt-box').classList.add('hidden');
  const minDays = getMinRentalDays();

  // Режим «Свой срок» (либо клиент уточняет дату возврата вторым кликом!)
  if (state.tariffId === 'custom') {
    if (!state.startDate || (state.startDate && state.endDate) || iso <= state.startDate) {
      if (getBusyDatesForKit(state.kitId).has(iso)) {
        return showToast(`Комплект №${state.kitId} занят ${formatRuDate(iso)}`);
      }
      state.startDate = iso;
      state.endDate = null;
      state.customDays = 0;
      renderTariffs();
      renderCalendar();
      updateSummary();
      return;
    }

    const diff = daysBetweenISO(state.startDate, iso);
    if (diff < minDays) {
      return showToast(`Минимальный срок аренды — ${pluralDays(minDays)}`);
    }
    if (!isRangeFree(state.kitId, state.startDate, diff)) {
      checkAlternatives(state.startDate, diff);
      return showToast(`Комплект №${state.kitId} занят в выбранном периоде`);
    }
    state.endDate = iso;
    state.customDays = diff;
    renderTariffs();
    renderCalendar();
    updateSummary();
    return;
  }

  // Режим готового тарифа сверху:
  // Если старт уже выбран и клиент кликает дату позже старта -> удобно переводим в «Свой срок»!
  if (state.startDate && iso > state.startDate) {
    const diff = daysBetweenISO(state.startDate, iso);
    if (diff >= minDays && diff !== Number(getSelectedTariff().days)) {
      if (!isRangeFree(state.kitId, state.startDate, diff)) {
        checkAlternatives(state.startDate, diff);
        return showToast(`Комплект №${state.kitId} занят на ${pluralDays(diff)}`);
      }
      const matchingPreset = getActiveTariffPresets().find(t => Number(t.days) === diff);
      if (matchingPreset) {
        state.tariffId = matchingPreset.id;
      } else {
        state.tariffId = 'custom';
        state.customDays = diff;
      }
      state.endDate = iso;
      renderTariffs();
      renderCalendar();
      updateSummary();
      return;
    }
  }

  // Первый клик в режиме готового тарифа: сразу ставим старт + конец по тарифу
  const tariff = getSelectedTariff();
  if (!isRangeFree(state.kitId, iso, tariff.days)) {
    checkAlternatives(iso, tariff.days);
    showToast(`Комплект №${state.kitId} занят в выбранный период`);
    return;
  }
  state.startDate = iso;
  state.endDate = addDaysISO(iso, tariff.days);
  renderCalendar();
  updateSummary();
}

function checkAlternatives(startIso, days) {
  const freeKits = state.kits.filter(k => k.id !== state.kitId && isRangeFree(k.id, startIso, days));
  const box = document.getElementById('cal-alt-box');
  if (freeKits.length > 0) {
    box.innerHTML = `
      <div>Комплект №${state.kitId} занят с ${formatRuDate(startIso)} (${pluralDays(days)}), но свободны другие:</div>
      <div class="cal-alt-btns">
        ${freeKits.map(k => `<button type="button" class="mini-pill-btn" onclick="switchKitAndPick(${k.id}, '${startIso}', ${days})">Выбрать Комплект №${k.id}</button>`).join('')}
      </div>
    `;
  } else {
    box.innerHTML = `На период с ${formatRuDate(startIso)} (${pluralDays(days)}) все комплекты заняты. Выберите другую дату.`;
  }
  box.classList.remove('hidden');
}

function switchKitAndPick(kitId, startIso, days) {
  state.kitId = kitId;
  state.startDate = startIso;
  state.endDate = addDaysISO(startIso, days);
  if (state.tariffId === 'custom') state.customDays = days;
  document.getElementById('cal-alt-box').classList.add('hidden');
  renderKits();
  renderTariffs();
  renderCalendar();
  updateSummary();
}

/* ---------- Pickup & Delivery Auto-Zone ---------- */
function populateManualZones() {
  const sel = document.getElementById('manual-zone-select');
  sel.innerHTML = `<option value="">— Выберите район СПб / ЛО —</option>` +
    DELIVERY_ZONES.map(z => `<option value="${z.id}">${z.name} — ${z.price} ₽</option>`).join('');
}

function setDeliveryMode(mode) {
  state.deliveryMode = mode;
  document.getElementById('btn-mode-pickup').classList.toggle('active', mode === 'pickup');
  document.getElementById('btn-mode-delivery').classList.toggle('active', mode === 'delivery');
  document.getElementById('pickup-box').classList.toggle('hidden', mode !== 'pickup');
  document.getElementById('delivery-box').classList.toggle('hidden', mode !== 'delivery');
  updateSummary();
}

function setPickupPoint(point) {
  state.pickupPoint = point;
  document.getElementById('pickup-begovaya').classList.toggle('active', point === 'м. Беговая');
  document.getElementById('pickup-dybenko').classList.toggle('active', point === 'м. Дыбенко');
  updateSummary();
}

function toggleManualZone() {
  document.getElementById('manual-zone-wrap').classList.toggle('hidden');
}

function onManualZoneChange(zoneId) {
  if (!zoneId) return;
  state.detectedZoneId = zoneId;
  renderDetectedZone();
  updateSummary();
}

let addrDebounce = null;
function onAddressInput(value) {
  clearTimeout(addrDebounce);
  const q = value.trim();
  const sugBox = document.getElementById('addr-suggestions');

  // Мгновенная локальная эвристика по тексту (районы, пригороды, известные улицы/метро)
  const quickZone = detectZoneByText(q);
  if (quickZone) {
    state.detectedZoneId = quickZone;
    renderDetectedZone();
    updateSummary();
  }

  if (q.length < 4) {
    sugBox.classList.add('hidden');
    return;
  }

  addrDebounce = setTimeout(() => fetchAddressSuggestions(q), 420);
}

async function fetchAddressSuggestions(query) {
  const sugBox = document.getElementById('addr-suggestions');
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&accept-language=ru&countrycodes=ru&bounded=1&viewbox=29.4,60.35,31.2,59.6&limit=5&q=${encodeURIComponent('Санкт-Петербург ' + query)}`;
    const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
    if (!res.ok) return;
    const items = await res.json();
    if (!items || !items.length) {
      sugBox.classList.add('hidden');
      return;
    }
    sugBox.innerHTML = items.map((it, idx) => {
      const short = formatNominatimShort(it);
      const district = extractDistrictName(it.address);
      return `<button type="button" class="suggestion-item" data-idx="${idx}">
        <strong>${escapeHtml(short)}</strong>
        <span class="suggestion-sub">${escapeHtml(district || it.display_name)}</span>
      </button>`;
    }).join('');
    sugBox.querySelectorAll('.suggestion-item').forEach((btn, idx) => {
      btn.onclick = () => selectAddressSuggestion(items[idx]);
    });
    sugBox.classList.remove('hidden');
  } catch (_) {
    sugBox.classList.add('hidden');
  }
}

function formatNominatimShort(item) {
  const a = item.address || {};
  const parts = [];
  if (a.road) parts.push(a.road);
  if (a.house_number) parts.push('д. ' + a.house_number);
  const place = a.town || a.village || a.suburb || a.city_district;
  if (!parts.length && place) parts.push(place);
  else if (place && (a.town || a.village)) parts.unshift(place);
  return parts.join(', ') || item.display_name.split(',').slice(0, 2).join(', ');
}

function extractDistrictName(a = {}) {
  return a.city_district || a.borough || a.town || a.village || a.suburb || a.municipality || '';
}

function selectAddressSuggestion(item) {
  const input = document.getElementById('addr-street');
  input.value = formatNominatimShort(item);
  document.getElementById('addr-suggestions').classList.add('hidden');

  const fullText = [
    item.display_name || '',
    item.address?.city_district || '',
    item.address?.borough || '',
    item.address?.suburb || '',
    item.address?.town || '',
    item.address?.village || '',
    item.address?.municipality || '',
  ].join(' ');

  const zoneId = detectZoneByText(fullText, Number(item.lat), Number(item.lon));
  if (zoneId) {
    state.detectedZoneId = zoneId;
    document.getElementById('manual-zone-select').value = zoneId;
  } else {
    document.getElementById('manual-zone-wrap').classList.remove('hidden');
  }
  renderDetectedZone();
  updateSummary();
}

function detectZoneByText(raw, lat = null, lon = null) {
  const t = (raw || '').toLowerCase();
  if (!t) return null;

  // 1. За КАД и пригороды (1500 ₽)
  const suburbKeys = ['мурино', 'девяткино', 'кудрово', 'шушары', 'сестрорецк', 'лисий нос', 'ольгино', 'лахта', 'парголово', 'левашово', 'бугры', 'новое девяткино', 'янино', 'юнтолов'];
  if (suburbKeys.some(k => t.includes(k))) return 'suburb_kad';

  // 2. Красносельский (1800 ₽)
  if (t.includes('красносельск') || t.includes('петергофское ш') || t.includes('ленинский пр') && t.includes('балтийск') || t.includes('ветеран') || t.includes('маршала казакова') || t.includes('маршала жукова') || t.includes('красное село')) {
    return 'krasnoselsky';
  }

  // 3. Приморский внутри КАД (500 ₽)
  if (t.includes('приморск') || ['комендант', 'савушкина', 'богатырск', 'планерн', 'яхтенн', 'туристск', 'оптиков', 'шуваловск', 'мебельн', 'камышов', 'королева', 'королёва', 'пионерск', 'старая деревня', 'беговая', 'чёрная речка', 'черная речка', 'коломяжск', 'испытателей', 'долгоозерн', 'долгоозёрн', 'авиаконструктор', 'шаврова', 'байконурск', 'серебрист', 'парашютн'].some(k => t.includes(k))) {
    // Если севернее КАД в Приморском районе по координатам
    if (lat && lat > 60.065) return 'suburb_kad';
    return 'primorsky_in';
  }

  // 4. Красногвардейский и Невский (500 ₽)
  if (t.includes('красногвардейск') || t.includes('невский район') || ['дыбенко', 'большевиков', 'ладожск', 'индустриальн', 'косыгина', 'наставников', 'энергетиков', 'среднеохтин', 'большеохтин', 'новочеркасск', 'елизаровск', 'ломоносовск', 'пролетарск', 'обухов', 'рыбацк', 'дальневосточн', 'октябрьская наб', 'коллонтай', 'подвойского', 'искровск', 'товарищеск', 'народная ул', 'седова', 'бабушкина'].some(k => t.includes(k))) {
    return 'krasnogv_nev';
  }

  // 5. Петроградский, Василеостровский, Выборгский, Калининский (800 ₽)
  if (['петроградск', 'василеостровск', 'васильевск', 'выборгск', 'калининск', 'каменноостровск', 'большой пр. п.с', 'чкаловск', 'спортивн', 'приморская', 'наличная', 'морская наб', 'средний пр', 'малый пр', 'просвещения', 'озерки', 'удельн', 'лесная', 'гражданск', 'академическ', 'политехническ', 'мужества', 'пискаревск', 'пискарёвск', 'энгельса', 'луначарского', 'светлановск', 'науки', 'непокоренных', 'непокорённых', 'культуры', 'художников', 'руставели'].some(k => t.includes(k))) {
    return 'petr_vo_vyb_k';
  }

  // 6. Центральный, Кировский, Фрунзенский, Московский (1000 ₽)
  if (['центральн', 'кировск', 'фрунзенск', 'московск', 'адмиралтейск', 'невский пр', 'лиговск', 'литейный', 'восстания', 'маяковск', 'гостиный', 'садовая', 'сенная', 'владимирск', 'чернышевск', 'купчино', 'бухарестск', 'будапештск', 'славы', 'международн', 'волковск', 'обводн', 'звездн', 'звёздн', 'парк победы', 'электросила', 'фрунзенск', 'автово', 'нарвск', 'стачек', 'типанова', 'пулковск', 'варшавск', 'витязей', 'космонавтов', 'гагарина', 'бассейн'].some(k => t.includes(k))) {
    return 'cent_kir_fr_m';
  }

  return null;
}

function renderDetectedZone() {
  const box = document.getElementById('zone-detected-box');
  const title = document.getElementById('zone-detected-title');
  const sub = document.getElementById('zone-detected-sub');
  const zone = DELIVERY_ZONES.find(z => z.id === state.detectedZoneId);

  if (zone) {
    box.classList.remove('warn');
    title.textContent = `${zone.name}`;
    sub.textContent = `Доставка (привезти + забрать): ${zone.price.toLocaleString('ru-RU')} ₽`;
  } else {
    box.classList.add('warn');
    title.textContent = 'Район пока не определён';
    sub.textContent = 'Начните ввод адреса или нажмите «Выбрать район»';
  }
}

/* ---------- Summary & Validation ---------- */
function formatPhone(input) {
  let digits = input.value.replace(/\D/g, '');
  if (digits.startsWith('8')) digits = '7' + digits.slice(1);
  if (digits.length > 0 && !digits.startsWith('7')) digits = '7' + digits;
  digits = digits.slice(0, 11);
  let res = '';
  if (digits.length > 0) res = '+' + digits[0];
  if (digits.length > 1) res += ' (' + digits.slice(1, 4);
  if (digits.length >= 4) res += ') ' + digits.slice(4, 7);
  if (digits.length >= 7) res += '-' + digits.slice(7, 9);
  if (digits.length >= 9) res += '-' + digits.slice(9, 11);
  input.value = res;
  updateSummary();
}

function getDeliveryPrice() {
  if (state.deliveryMode !== 'delivery') return 0;
  const zone = DELIVERY_ZONES.find(z => z.id === state.detectedZoneId);
  return zone ? zone.price : 0;
}

/* ---------- Promo Codes ---------- */
function applyPromoCode() {
  const input = document.getElementById('promo-input');
  const raw = (input.value || '').trim().toUpperCase();
  if (!raw) {
    state.appliedPromo = null;
    renderPromoStatus();
    updateSummary();
    return;
  }
  const found = state.promos.find(p => p.active && String(p.code).trim().toUpperCase() === raw);
  if (!found) {
    state.appliedPromo = null;
    renderPromoStatus();
    updateSummary();
    showToast('Промокод не найден или неактивен');
    return;
  }
  state.appliedPromo = { code: found.code.toUpperCase(), percent: Number(found.percent) };
  renderPromoStatus();
  updateSummary();
  showToast(`Промокод ${state.appliedPromo.code} применён: -${state.appliedPromo.percent}% на аренду`);
}

function clearPromoCode() {
  state.appliedPromo = null;
  document.getElementById('promo-input').value = '';
  renderPromoStatus();
  updateSummary();
}

function renderPromoStatus() {
  const el = document.getElementById('promo-status');
  if (!state.appliedPromo) {
    el.classList.add('hidden');
    el.innerHTML = '';
    return;
  }
  el.classList.remove('hidden');
  el.innerHTML = `
    <span>Промокод <b>${escapeHtml(state.appliedPromo.code)}</b>: скидка −${state.appliedPromo.percent}% на аренду</span>
    <button type="button" class="link-btn" style="color:#fda4af;" onclick="clearPromoCode()">Убрать</button>
  `;
}

function updateSummary() {
  const tariff = getSelectedTariff();
  const basePrice = tariff.price;
  // Скидка по промокоду действует СТРОГО на стоимость аренды (доставка и доп. геймпады отдельно!)
  const discount = (state.appliedPromo && basePrice > 0)
    ? Math.round(basePrice * state.appliedPromo.percent / 100)
    : 0;
  const padsCost = state.extraPads * 500;
  const delCost = getDeliveryPrice();
  const total = Math.max(0, basePrice - discount) + padsCost + delCost;

  document.getElementById('sum-kit-line').textContent = `Комплект №${state.kitId} · ${tariff.label}`;
  document.getElementById('sum-base-val').textContent = basePrice > 0 ? `${basePrice.toLocaleString('ru-RU')} ₽` : 'выберите даты';

  const promoRow = document.getElementById('sum-promo-row');
  if (discount > 0 && state.appliedPromo) {
    promoRow.classList.remove('hidden');
    document.getElementById('sum-promo-line').textContent = `Промокод ${state.appliedPromo.code} (−${state.appliedPromo.percent}% на аренду)`;
    document.getElementById('sum-promo-val').textContent = `−${discount.toLocaleString('ru-RU')} ₽`;
  } else {
    promoRow.classList.add('hidden');
  }

  const padsRow = document.getElementById('sum-pads-row');
  if (state.extraPads > 0) {
    padsRow.classList.remove('hidden');
    document.getElementById('sum-pads-line').textContent = `Доп. геймпады (${state.extraPads} шт)`;
    document.getElementById('sum-pads-val').textContent = `+${padsCost.toLocaleString('ru-RU')} ₽`;
  } else {
    padsRow.classList.add('hidden');
  }

  const delLabelEl = document.getElementById('delivery-price-label');
  if (state.deliveryMode === 'pickup') {
    document.getElementById('sum-del-line').textContent = `Самовывоз (${state.pickupPoint})`;
    document.getElementById('sum-del-val').textContent = '0 ₽';
    delLabelEl.textContent = 'Бесплатно';
  } else {
    const zone = DELIVERY_ZONES.find(z => z.id === state.detectedZoneId);
    document.getElementById('sum-del-line').textContent = zone ? `Доставка (${zone.name.split('/')[0].trim()})` : 'Доставка СПб (выберите адрес)';
    document.getElementById('sum-del-val').textContent = delCost ? `${delCost.toLocaleString('ru-RU')} ₽` : 'уточняется';
    delLabelEl.textContent = delCost ? `${delCost.toLocaleString('ru-RU')} ₽ (туда-обратно)` : 'По району';
  }

  document.getElementById('sum-total-val').textContent = basePrice > 0 ? `${total.toLocaleString('ru-RU')} ₽` : '—';
}

async function submitBooking() {
  const tariff = getSelectedTariff();
  const name = document.getElementById('client-name').value.trim();
  const phone = document.getElementById('client-phone').value.trim();
  const tgNick = document.getElementById('client-tg').value.trim();
  const consent = document.getElementById('consent-check').checked;

  if (!state.startDate || !state.endDate || tariff.days < getMinRentalDays()) {
    return showToast('Выберите даты начала и возврата аренды в календаре');
  }
  if (!name) return showToast('Укажите ваше имя');
  if (phone.replace(/\D/g, '').length < 11) return showToast('Введите корректный номер телефона');
  if (!tgNick) return showToast('Укажите ваш ник в Telegram');
  if (!consent) return showToast('Подтвердите согласие на обработку персональных данных');

  let fullAddress = '';
  let zoneName = '';
  if (state.deliveryMode === 'delivery') {
    const street = document.getElementById('addr-street').value.trim();
    if (!street) return showToast('Введите улицу и номер дома для доставки');
    if (!state.detectedZoneId) {
      document.getElementById('manual-zone-wrap').classList.remove('hidden');
      return showToast('Выберите район доставки для расчёта стоимости');
    }
    const zone = DELIVERY_ZONES.find(z => z.id === state.detectedZoneId);
    zoneName = zone ? zone.name : '';
    const apt = document.getElementById('addr-apt').value.trim();
    const ent = document.getElementById('addr-entrance').value.trim();
    const flr = document.getElementById('addr-floor').value.trim();
    const icm = document.getElementById('addr-intercom').value.trim();
    const cmt = document.getElementById('addr-comment').value.trim();
    fullAddress = [
      street,
      apt ? `кв. ${apt}` : '',
      ent ? `под. ${ent}` : '',
      flr ? `эт. ${flr}` : '',
      icm ? `дом. ${icm}` : '',
      cmt ? `(${cmt})` : '',
    ].filter(Boolean).join(', ');
  }

  const endDate = state.endDate;
  const delPrice = getDeliveryPrice();
  const discountAmount = state.appliedPromo ? Math.round(tariff.price * state.appliedPromo.percent / 100) : 0;
  const totalPrice = Math.max(0, tariff.price - discountAmount) + state.extraPads * 500 + delPrice;

  const order = {
    id: 'DA-' + String(Math.floor(1000 + Math.random() * 9000)),
    status: 'new',
    kitId: state.kitId,
    tariffId: tariff.id,
    tariffLabel: tariff.label,
    days: tariff.days,
    startDate: state.startDate,
    endDate,
    extraPads: state.extraPads,
    promoCode: state.appliedPromo ? state.appliedPromo.code : '',
    discountAmount,
    deliveryMode: state.deliveryMode,
    pickupPoint: state.deliveryMode === 'pickup' ? state.pickupPoint : '',
    deliveryZone: zoneName,
    deliveryPrice: delPrice,
    address: fullAddress,
    clientName: name,
    phone,
    tgNick: tgNick.startsWith('@') ? tgNick : '@' + tgNick,
    tgUserId: state.tgUser ? state.tgUser.id : '',
    totalPrice,
    createdAt: toISODate(new Date()),
  };

  const btn = document.getElementById('submit-btn');
  btn.disabled = true;
  btn.textContent = 'Отправляем заявку...';

  try {
    if (CONFIG.API_URL) {
      const res = await fetch(CONFIG.API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'createOrder', order }),
      });
      const data = await res.json();
      if (data && data.ok && data.order) {
        order.id = data.order.id || order.id;
      }
    }

    state.orders.unshift(order);
    saveLocal('dobryi_orders', state.orders);

    openModal(
      `Заявка ${order.id} отправлена!`,
      `
        <div style="display:flex;flex-direction:column;gap:8px;color:var(--text);">
          <p style="margin:0;color:var(--muted);">Мы уже получили вашу заявку в рабочий чат и скоро свяжемся с вами для подтверждения.</p>
          <div class="card" style="display:flex;flex-direction:column;gap:5px;font-size:12.5px;">
            <div><b>Комплект:</b> Комплект №${order.kitId}</div>
            <div><b>Даты:</b> ${formatRuDate(order.startDate)} – ${formatRuDate(order.endDate)} (${order.tariffLabel})</div>
            <div><b>Получение:</b> ${order.deliveryMode === 'pickup' ? 'Самовывоз (' + order.pickupPoint + ')' : 'Доставка · ' + escapeHtml(order.address)}</div>
            <div><b>Итого:</b> <span style="color:var(--gold);font-weight:900;">${order.totalPrice.toLocaleString('ru-RU')} ₽</span></div>
          </div>
          <p style="margin:0;font-size:12px;color:var(--muted);">Точный адрес самовывоза или время курьера пришлём сразу после подтверждения.</p>
        </div>
      `
    );

    state.startDate = null;
    state.endDate = null;
    renderCalendar();
    updateSummary();
    if (state.isAdmin) renderAdmin();
  } catch (e) {
    showToast('Ошибка отправки. Попробуйте ещё раз или напишите @indusD');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Отправить заявку на бронь';
  }
}

/* ---------- Reviews ---------- */
function toggleReviewForm() {
  const box = document.getElementById('review-form-box');
  box.classList.toggle('hidden');
  if (!box.classList.contains('hidden')) {
    const revAuthorEl = document.getElementById('rev-author');
    const clientNameEl = document.getElementById('client-name');
    if (revAuthorEl && !revAuthorEl.value && clientNameEl && clientNameEl.value) {
      revAuthorEl.value = clientNameEl.value;
    }
  }
}

function setReviewRating(stars) {
  state.reviewRating = stars;
  const btns = document.querySelectorAll('#review-stars-picker .star-btn');
  btns.forEach((b, idx) => b.classList.toggle('active', idx < stars));
}

async function submitClientReview() {
  const author = (document.getElementById('rev-author').value || '').trim();
  const text = (document.getElementById('rev-text').value || '').trim();
  if (!author) return showToast('Укажите ваше имя');
  if (text.length < 5) return showToast('Напишите хотя бы пару слов в отзыве');

  const btn = document.getElementById('rev-submit-btn');
  btn.disabled = true;
  btn.textContent = 'Отправляем...';

  const review = {
    id: 'REV-' + String(Math.floor(1000 + Math.random() * 9000)),
    author,
    rating: state.reviewRating,
    text,
    date: new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }),
    tag: 'Отзыв в Telegram-боте',
    status: 'pending',
    tgNick: state.tgUser && state.tgUser.username ? '@' + state.tgUser.username : '',
    tgUserId: state.tgUser ? state.tgUser.id : '',
  };

  try {
    if (CONFIG.API_URL) {
      await fetch(CONFIG.API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'createReview', review }),
      });
    }
    state.clientReviews.unshift(review);
    saveLocal('dobryi_client_reviews', state.clientReviews);
    document.getElementById('rev-text').value = '';
    document.getElementById('review-form-box').classList.add('hidden');
    renderReviews();

    if (review.rating >= 4) {
      window._lastSubmittedReviewText = review.text;
      const avitoBtn = CONFIG.AVITO_URL
        ? `<a class="btn-secondary" href="${CONFIG.AVITO_URL}" target="_blank" rel="noopener">🔗 Оставить отзыв на Авито</a>`
        : '';
      openModal(
        'Спасибо за отзыв! 🎉',
        `
          <div style="display:flex;flex-direction:column;gap:10px;color:var(--text);">
            <p style="margin:0;color:var(--muted);">Ваш отзыв отправлен на проверку и скоро появится на странице.</p>
            <div class="card" style="border-color:rgba(255,196,46,0.45);background:rgba(255,196,46,0.08);display:flex;flex-direction:column;gap:8px;">
              <div style="font-weight:900;font-size:14px;color:var(--gold);">🎁 Скидка −10% на следующий заказ!</div>
              <div style="font-size:12.5px;color:var(--text);line-height:1.45;">
                Продублируйте этот же отзыв у нас на <b>Авито</b> — подарим вам личный промокод <b>−10%</b> на следующую аренду!
              </div>
              <button type="button" class="btn-secondary" onclick="copyLastReviewText()">📋 Скопировать текст моего отзыва</button>
              ${avitoBtn}
            </div>
          </div>
        `
      );
    } else {
      showToast('Спасибо за обратную связь! Мы обязательно учтём ваш отзыв.');
    }
  } catch (_) {
    showToast('Не удалось отправить отзыв, попробуйте ещё раз');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Отправить отзыв';
  }
}

async function copyLastReviewText() {
  const txt = window._lastSubmittedReviewText || '';
  if (!txt) return;
  try {
    await navigator.clipboard.writeText(txt);
    showToast('Текст отзыва скопирован! Осталось вставить на Авито');
  } catch (_) {
    showToast('Скопируйте текст отзыва вручную');
  }
}

async function moderateReview(reviewId, newStatus) {
  const rev = state.clientReviews.find(r => r.id === reviewId);
  if (!rev) return;
  rev.status = newStatus;
  saveLocal('dobryi_client_reviews', state.clientReviews);
  renderReviews();
  showToast(newStatus === 'approved' ? 'Отзыв опубликован!' : 'Отзыв скрыт');

  if (CONFIG.API_URL) {
    try {
      await fetch(CONFIG.API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'moderateReview',
          reviewId,
          status: newStatus,
          adminId: state.tgUser ? state.tgUser.id : 0,
        }),
      });
    } catch (_) {}
  }
}

function renderReviews() {
  // 1. Блок модерации новых отзывов (видят только Даня и Олег)
  const pendingBox = document.getElementById('admin-pending-reviews');
  const pending = state.isAdmin ? state.clientReviews.filter(r => r.status === 'pending') : [];
  if (pending.length) {
    pendingBox.classList.remove('hidden');
    pendingBox.innerHTML = `<div class="section-title">На проверке (${pending.length})</div>` +
      pending.map(r => `
        <div class="order-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="status-pill st-new">● Новый отзыв</span>
            <span class="review-stars">${'★'.repeat(r.rating || 5)}</span>
          </div>
          <div style="font-weight:800;font-size:13.5px;">${escapeHtml(r.author)} ${r.tgNick ? escapeHtml(r.tgNick) : ''}</div>
          <p class="review-text">${escapeHtml(r.text)}</p>
          <div class="admin-actions">
            <button type="button" class="act-btn ok" onclick="moderateReview('${r.id}','approved')">Опубликовать</button>
            <button type="button" class="act-btn danger" onclick="moderateReview('${r.id}','hidden')">Скрыть</button>
          </div>
        </div>
      `).join('');
  } else {
    pendingBox.classList.add('hidden');
    pendingBox.innerHTML = '';
  }

  // 2. Опубликованные отзывы из бота + отзывы с Авито
  const approvedFromBot = state.clientReviews.filter(r => r.status === 'approved');
  const allPublished = [...approvedFromBot, ...REVIEWS];

  const el = document.getElementById('reviews-list');
  el.innerHTML = allPublished.map(r => `
    <div class="review-card">
      <div class="review-head">
        <div>
          <div class="review-author">${escapeHtml(r.author)}</div>
          <div class="review-tag">${escapeHtml(r.tag || 'Отзыв клиента')}</div>
        </div>
        <div style="text-align:right;">
          <div class="review-stars">${'★'.repeat(Number(r.rating || 5))}</div>
          <div class="review-date">${escapeHtml(r.date || '')}</div>
        </div>
      </div>
      <p class="review-text">${escapeHtml(r.text)}</p>
    </div>
  `).join('');
}

/* ---------- Admin Panel ---------- */
function setAdminSubtab(sub) {
  state.adminSubtab = sub;
  ['orders', 'tariffs', 'kits', 'promos', 'texts'].forEach(t => {
    const btn = document.getElementById('adm-sub-' + t);
    const panel = document.getElementById('admin-' + t + '-panel');
    if (btn) btn.classList.toggle('active', sub === t);
    if (panel) panel.classList.toggle('hidden', sub !== t);
  });
  if (sub === 'tariffs') renderAdminTariffs();
  if (sub === 'kits') renderAdminKits();
  if (sub === 'promos') renderAdminPromos();
  if (sub === 'texts') renderAdminTexts();
}

function renderAdminTariffs() {
  const box = document.getElementById('admin-tariffs-list');
  box.innerHTML = state.tariffs.map((t, idx) => `
    <div class="card" style="display:flex;flex-direction:column;gap:8px;">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <span style="font-weight:800;font-size:13.5px;">${escapeHtml(t.label)} (${t.days} дн.)</span>
        <span class="badge ${t.active !== false ? 'badge-green' : 'badge-pink'}">${t.active !== false ? 'Активен' : 'Скрыт'}</span>
      </div>
      <div class="grid-2">
        <div class="field-group">
          <label class="field-label">Название</label>
          <input id="tar-lbl-${idx}" type="text" class="input" value="${escapeHtml(t.label)}" />
        </div>
        <div class="field-group">
          <label class="field-label">Подпись</label>
          <input id="tar-sub-${idx}" type="text" class="input" value="${escapeHtml(t.sub || '')}" />
        </div>
      </div>
      <div class="grid-2">
        <div class="field-group">
          <label class="field-label">Дней</label>
          <input id="tar-days-${idx}" type="number" min="1" max="90" class="input" value="${Number(t.days)}" />
        </div>
        <div class="field-group">
          <label class="field-label">Цена ₽</label>
          <input id="tar-price-${idx}" type="number" min="100" step="100" class="input" value="${Number(t.price)}" />
        </div>
      </div>
      <div class="admin-actions">
        <button type="button" class="act-btn ok" onclick="saveTariffRow(${idx})">Сохранить</button>
        <button type="button" class="act-btn" onclick="toggleTariffActive(${idx})">${t.active !== false ? 'Скрыть' : 'Включить'}</button>
        <button type="button" class="act-btn danger" onclick="deleteTariff(${idx})">Удалить</button>
      </div>
    </div>
  `).join('');

  // Живое превью автопересчёта промежуточных дней
  const previewDays = [2, 3, 4, 5, 6, 7, 10, 14, 21, 30];
  const minD = getMinRentalDays();
  const lines = previewDays
    .filter(d => d >= minD)
    .map(d => `<b>${pluralDays(d)}</b>: ${calculateRentalPrice(d).toLocaleString('ru-RU')} ₽`);
  document.getElementById('admin-tariffs-preview').innerHTML = lines.join(' · ');
}

function addTariffFromAdmin() {
  const label = (document.getElementById('new-tariff-label').value || '').trim();
  const sub = (document.getElementById('new-tariff-sub').value || '').trim();
  const days = Number(document.getElementById('new-tariff-days').value || 0);
  const price = Number(document.getElementById('new-tariff-price').value || 0);

  if (!label) return showToast('Введите название тарифа');
  if (days < 1 || days > 90) return showToast('Укажите срок от 1 до 90 дней');
  if (price < 100) return showToast('Укажите цену в рублях');

  state.tariffs.push({
    id: 't_' + Date.now(),
    label,
    sub: sub || pluralDays(days),
    days,
    price,
    active: true,
  });
  state.tariffs.sort((a, b) => Number(a.days) - Number(b.days));
  document.getElementById('new-tariff-label').value = '';
  document.getElementById('new-tariff-sub').value = '';
  document.getElementById('new-tariff-days').value = '';
  document.getElementById('new-tariff-price').value = '';
  persistTariffs(`Тариф «${label}» добавлен!`);
}

function saveTariffRow(idx) {
  const t = state.tariffs[idx];
  if (!t) return;
  const label = (document.getElementById(`tar-lbl-${idx}`).value || '').trim();
  const sub = (document.getElementById(`tar-sub-${idx}`).value || '').trim();
  const days = Number(document.getElementById(`tar-days-${idx}`).value || 0);
  const price = Number(document.getElementById(`tar-price-${idx}`).value || 0);
  if (!label || days < 1 || price < 100) return showToast('Проверьте название, дни и цену');

  t.label = label;
  t.sub = sub || pluralDays(days);
  t.days = days;
  t.price = price;
  state.tariffs.sort((a, b) => Number(a.days) - Number(b.days));
  persistTariffs(`Тариф «${label}» сохранён`);
}

function toggleTariffActive(idx) {
  const t = state.tariffs[idx];
  if (!t) return;
  const activeCount = state.tariffs.filter(x => x.active !== false).length;
  if (t.active !== false && activeCount <= 1) return showToast('Должен остаться хотя бы один активный тариф');
  t.active = t.active === false;
  persistTariffs(`Тариф «${t.label}»: ${t.active ? 'включён' : 'скрыт'}`);
}

function deleteTariff(idx) {
  if (state.tariffs.length <= 1) return showToast('Нельзя удалить последний тариф');
  const lbl = state.tariffs[idx].label;
  state.tariffs.splice(idx, 1);
  persistTariffs(`Тариф «${lbl}» удалён`);
}

async function persistTariffs(toastMsg) {
  saveLocal('dobryi_tariffs', state.tariffs);
  renderTariffs();
  renderAdminTariffs();
  updateSummary();
  showToast(toastMsg);

  if (CONFIG.API_URL) {
    try {
      await fetch(CONFIG.API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'saveTariffs',
          tariffs: state.tariffs,
          adminId: state.tgUser ? state.tgUser.id : 0,
        }),
      });
    } catch (_) {}
  }
}

function renderAdminTexts() {
  const box = document.getElementById('admin-texts-list');
  box.innerHTML = state.templates.map(tpl => `
    <div class="card" style="display:flex;flex-direction:column;gap:8px;">
      <div style="font-weight:800;font-size:13.5px;">${escapeHtml(tpl.title)}</div>
      <textarea id="tpl-text-${tpl.key}" class="textarea" rows="5">${escapeHtml(tpl.text)}</textarea>
      <button type="button" class="btn-secondary" onclick="saveTemplateFromAdmin('${tpl.key}')">Сохранить текст</button>
    </div>
  `).join('');
}

async function saveTemplateFromAdmin(key) {
  const el = document.getElementById(`tpl-text-${key}`);
  if (!el) return;
  const text = el.value.trim();
  if (!text) return showToast('Текст не может быть пустым');

  const tpl = state.templates.find(t => t.key === key);
  if (tpl) tpl.text = text;
  saveLocal('dobryi_templates', state.templates);
  showToast('Текст сообщения обновлён');

  if (CONFIG.API_URL) {
    try {
      await fetch(CONFIG.API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'saveTemplate',
          key,
          text,
          adminId: state.tgUser ? state.tgUser.id : 0,
        }),
      });
    } catch (_) {}
  }
}

function renderAdminPromos() {
  const box = document.getElementById('admin-promos-list');
  if (!state.promos.length) {
    box.innerHTML = `<div class="card" style="text-align:center;color:var(--muted);">Промокодов пока нет</div>`;
    return;
  }
  box.innerHTML = state.promos.map((p, idx) => `
    <div class="card" style="display:flex;flex-direction:column;gap:8px;">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <div>
          <span style="font-weight:900;font-size:15px;letter-spacing:0.04em;">${escapeHtml(p.code)}</span>
          <span class="badge ${p.active ? 'badge-green' : 'badge-pink'}" style="margin-left:6px;">${p.active ? 'Активен' : 'Выключен'}</span>
        </div>
        <span style="font-weight:900;color:var(--gold);">−${p.percent}% на аренду</span>
      </div>
      <div class="admin-actions">
        <button type="button" class="act-btn" onclick="togglePromoActive(${idx})">${p.active ? 'Выключить' : 'Включить'}</button>
        <button type="button" class="act-btn danger" onclick="deletePromo(${idx})">Удалить</button>
      </div>
    </div>
  `).join('');
}

function addPromoFromAdmin() {
  const codeEl = document.getElementById('new-promo-code');
  const pctEl = document.getElementById('new-promo-pct');
  const code = (codeEl.value || '').trim().toUpperCase();
  const percent = Number(pctEl.value || 0);
  if (!code) return showToast('Введите текст промокода');
  if (percent < 1 || percent > 90) return showToast('Скидка должна быть от 1% до 90%');

  const existing = state.promos.find(p => p.code.toUpperCase() === code);
  if (existing) {
    existing.percent = percent;
    existing.active = true;
  } else {
    state.promos.push({ code, percent, active: true });
  }
  codeEl.value = '';
  persistPromos(`Промокод ${code} (−${percent}%) сохранён`);
}

function togglePromoActive(idx) {
  if (!state.promos[idx]) return;
  state.promos[idx].active = !state.promos[idx].active;
  persistPromos(`Промокод ${state.promos[idx].code}: ${state.promos[idx].active ? 'включён' : 'выключен'}`);
}

function deletePromo(idx) {
  if (!state.promos[idx]) return;
  const code = state.promos[idx].code;
  state.promos.splice(idx, 1);
  persistPromos(`Промокод ${code} удалён`);
}

async function persistPromos(toastMsg) {
  saveLocal('dobryi_promos', state.promos);
  renderAdminPromos();
  showToast(toastMsg);
  if (CONFIG.API_URL) {
    try {
      await fetch(CONFIG.API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'savePromos',
          promos: state.promos,
          adminId: state.tgUser ? state.tgUser.id : 0,
        }),
      });
    } catch (_) {}
  }
}

function renderAdmin() {
  const counts = { all: state.orders.length, new: 0, confirmed: 0, active: 0, return: 0, done: 0, cancelled: 0 };
  state.orders.forEach(o => { if (counts[o.status] !== undefined) counts[o.status]++; });

  document.getElementById('admin-stats').innerHTML = `
    <div class="stat-tile"><div class="stat-num">${counts.new}</div><div class="stat-lbl">Новых</div></div>
    <div class="stat-tile"><div class="stat-num">${counts.confirmed}</div><div class="stat-lbl">Бронь</div></div>
    <div class="stat-tile"><div class="stat-num">${counts.active}</div><div class="stat-lbl">В аренде</div></div>
    <div class="stat-tile"><div class="stat-num">${counts.return}</div><div class="stat-lbl">К возврату</div></div>
  `;

  const filters = [
    ['all', `Все (${counts.all})`],
    ['new', `Новые (${counts.new})`],
    ['confirmed', `Подтвержд. (${counts.confirmed})`],
    ['active', `В аренде (${counts.active})`],
    ['return', `К возврату (${counts.return})`],
    ['done', `Завершены (${counts.done})`],
    ['cancelled', `Отмена (${counts.cancelled})`],
  ];
  document.getElementById('admin-filters').innerHTML = filters.map(([k, lbl]) => `
    <button type="button" class="filter-pill ${state.adminFilter === k ? 'active' : ''}"
            onclick="state.adminFilter='${k}';renderAdmin()">${lbl}</button>
  `).join('');

  const list = state.orders.filter(o => state.adminFilter === 'all' || o.status === state.adminFilter);
  const container = document.getElementById('admin-orders-list');
  if (!list.length) {
    container.innerHTML = `<div class="card" style="text-align:center;color:var(--muted);">Заявок с этим статусом пока нет</div>`;
    return;
  }

  container.innerHTML = list.map(o => {
    const st = STATUS_META[o.status] || STATUS_META.new;
    const delText = o.deliveryMode === 'pickup'
      ? `Самовывоз: ${escapeHtml(o.pickupPoint)}`
      : `Доставка (${o.deliveryPrice} ₽): ${escapeHtml(o.address)}`;

    const actions = [];
    if (o.status === 'new') {
      actions.push(`<button type="button" class="act-btn ok" onclick="changeOrderStatus('${o.id}','confirmed')">Подтвердить</button>`);
      actions.push(`<button type="button" class="act-btn danger" onclick="changeOrderStatus('${o.id}','cancelled')">Отклонить</button>`);
    } else if (o.status === 'confirmed') {
      actions.push(`<button type="button" class="act-btn ok" onclick="changeOrderStatus('${o.id}','active')">Выдали (В аренде)</button>`);
      actions.push(`<button type="button" class="act-btn danger" onclick="changeOrderStatus('${o.id}','cancelled')">Отменить</button>`);
    } else if (o.status === 'active') {
      actions.push(`<button type="button" class="act-btn" onclick="changeOrderStatus('${o.id}','return')">К возврату</button>`);
      actions.push(`<button type="button" class="act-btn ok" onclick="changeOrderStatus('${o.id}','done')">Завершить</button>`);
    } else if (o.status === 'return') {
      actions.push(`<button type="button" class="act-btn ok" onclick="changeOrderStatus('${o.id}','done')">Вернули (Завершить)</button>`);
    }

    return `
      <div class="order-card">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span class="status-pill ${st.cls}">● ${st.label}</span>
          <span style="font-weight:900;color:var(--gold);">${o.totalPrice.toLocaleString('ru-RU')} ₽</span>
        </div>
        <div>
          <div style="font-weight:800;font-size:14px;">${escapeHtml(o.clientName)} · ${escapeHtml(o.tgNick)}</div>
          <div style="font-size:12px;color:var(--muted);margin-top:2px;">${escapeHtml(o.phone)} · Заявка ${escapeHtml(o.id)}</div>
        </div>
        <div style="font-size:12.5px;line-height:1.45;">
          <div><b>Комплект №${o.kitId}</b> · ${escapeHtml(o.tariffLabel)} (${formatRuDate(o.startDate)} – ${formatRuDate(o.endDate)})</div>
          ${o.promoCode ? `<div style="color:var(--green);">Промокод: <b>${escapeHtml(o.promoCode)}</b> (−${Number(o.discountAmount || 0).toLocaleString('ru-RU')} ₽)</div>` : ''}
          ${o.extraPads ? `<div>Доп. геймпады: +${o.extraPads} шт</div>` : ''}
          <div style="color:var(--muted);">${delText}</div>
        </div>
        ${actions.length ? `<div class="admin-actions">${actions.join('')}</div>` : ''}
      </div>
    `;
  }).join('');
}

async function changeOrderStatus(orderId, newStatus) {
  const order = state.orders.find(o => o.id === orderId);
  if (!order) return;

  order.status = newStatus;
  saveLocal('dobryi_orders', state.orders);
  renderAdmin();
  renderKits();
  renderCalendar();
  showToast(`Статус ${orderId}: ${STATUS_META[newStatus].label}`);

  if (CONFIG.API_URL) {
    try {
      await fetch(CONFIG.API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'updateStatus',
          orderId,
          status: newStatus,
          adminId: state.tgUser ? state.tgUser.id : 0,
        }),
      });
      await syncFromBackend(false);
    } catch (_) {}
  }
}

function renderAdminKits() {
  const box = document.getElementById('admin-kits-editor');
  box.innerHTML = state.kits.map(kit => `
    <div class="card" style="display:flex;flex-direction:column;gap:8px;">
      <div>
        <div style="font-weight:800;font-size:14px;">${escapeHtml(kit.name)}</div>
        <div style="font-size:11.5px;color:var(--muted);">${escapeHtml(kit.edition)}</div>
      </div>
      <div class="field-group">
        <label class="field-label">Установленные игры (через запятую)</label>
        <textarea id="kit-games-${kit.id}" class="textarea" rows="2">${escapeHtml(kit.games.join(', '))}</textarea>
      </div>
      <button type="button" class="btn-secondary" onclick="saveKitGames(${kit.id})">Сохранить игры Комплекта №${kit.id}</button>
    </div>
  `).join('');
}

async function saveKitGames(kitId) {
  const val = document.getElementById(`kit-games-${kitId}`).value;
  const games = val.split(',').map(s => s.trim()).filter(Boolean);
  const kit = state.kits.find(k => k.id === kitId);
  if (!kit || !games.length) return showToast('Добавьте хотя бы одну игру');

  kit.games = games;
  saveLocal('dobryi_kits', state.kits);
  renderKits();
  showToast(`Игры Комплекта №${kitId} обновлены`);

  if (CONFIG.API_URL) {
    try {
      await fetch(CONFIG.API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'updateKitGames',
          kitId,
          games,
          adminId: state.tgUser ? state.tgUser.id : 0,
        }),
      });
    } catch (_) {}
  }
}

async function syncFromBackend(showNotice) {
  if (!CONFIG.API_URL) {
    if (showNotice) showToast('Локальный режим (бэкенд скоро подключим)');
    return;
  }
  try {
    const uid = state.tgUser ? state.tgUser.id : 0;
    const res = await fetch(`${CONFIG.API_URL}?action=bootstrap&tgUserId=${encodeURIComponent(uid)}`);
    const data = await res.json();
    if (data && data.ok) {
      if (data.isAdmin) {
        state.isAdmin = true;
        document.getElementById('nav-admin').classList.remove('hidden');
      }
      if (Array.isArray(data.kits) && data.kits.length) {
        state.kits = data.kits;
        saveLocal('dobryi_kits', state.kits);
      }
      if (Array.isArray(data.tariffs) && data.tariffs.length) {
        state.tariffs = data.tariffs;
        saveLocal('dobryi_tariffs', state.tariffs);
      }
      if (Array.isArray(data.promos) && data.promos.length) {
        state.promos = data.promos;
        saveLocal('dobryi_promos', state.promos);
      }
      if (Array.isArray(data.templates) && data.templates.length) {
        state.templates = data.templates;
        saveLocal('dobryi_templates', state.templates);
      }
      if (Array.isArray(data.reviews)) {
        state.clientReviews = data.reviews;
        saveLocal('dobryi_client_reviews', state.clientReviews);
      }
      if (Array.isArray(data.journalBusy)) {
        state.journalBusy = data.journalBusy;
      }
      if (Array.isArray(data.orders)) {
        state.orders = data.orders;
        saveLocal('dobryi_orders', state.orders);
      }
      renderTariffs();
      renderKits();
      renderCalendar();
      renderReviews();
      updateSummary();
      if (state.isAdmin) renderAdmin();
      if (showNotice) showToast('Синхронизировано с Google-таблицей');
    }
  } catch (_) {
    if (showNotice) showToast('Не удалось связаться с таблицей');
  }
}

/* ---------- Privacy Policy Modal & Helpers ---------- */
function openPrivacyModal(ev) {
  if (ev) { ev.preventDefault(); ev.stopPropagation(); }
  openModal(
    'Политика обработки персональных данных',
    `
      <p>Настоящим вы даёте согласие самозанятому (сервис «Добрая аренда», г. Санкт-Петербург) на обработку указанных вами персональных данных: имени, номера телефона, имени пользователя Telegram и адреса доставки.</p>
      <p><b>Цель обработки:</b> оформление и подтверждение бронирования игровой консоли PlayStation 5 Slim, организация доставки или самовывоза, обратная связь и напоминания о сроках возврата.</p>
      <p>Данные не передаются третьим лицам и хранятся только для исполнения договора аренды. Вы вправе отозвать согласие в любой момент, написав в Telegram @indusD.</p>
    `
  );
}

function openModal(title, html) {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = html;
  document.getElementById('modal-backdrop').classList.remove('hidden');
}

function closeModal() {
  document.getElementById('modal-backdrop').classList.add('hidden');
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

init();
