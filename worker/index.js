const WORKER_VERSION = '2.3.0';

const jsonRes = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*'
    }
  });

const textRes = (body, status = 200, type = 'text/plain; charset=utf-8') =>
  new Response(body, {
    status,
    headers: {
      'Content-Type': type,
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*'
    }
  });

function isAuthorized(req, env) {
  return Boolean(env.ADMIN_TOKEN) && req.headers.get('Authorization') === 'Bearer ' + env.ADMIN_TOKEN;
}

function isValidField(v, max = 500) {
  return typeof v === 'string' && v.trim().length > 0 && v.length <= max && !/[\r\n"]/.test(v);
}

function isValidPin(pin) {
  return typeof pin === 'string' && /^\d{4}$/.test(pin);
}

function isValidHttpsUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && url.length < 2000 && !/[\r\n"]/.test(url);
  } catch {
    return false;
  }
}

async function sha256Hex(text) {
  const data = new TextEncoder().encode('uz_smart_tv_pin_v1:' + String(text));
  const buf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function normalizeChannelName(name) {
  return String(name || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\b(hd|fhd|uhd|4k|sd|1080p|720p|576p|480p|360p|hevc|tv)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const CATEGORY_ORDER = [
  'Общие',
  'Новости',
  'Кино',
  'Музыка',
  'Спорт',
  'Детские',
  'Развлечения',
  'Познавательные',
  'Религия',
  'Узбекистан',
  'Россия',
  'Беларусь'
];

const CATEGORY_PRIORITY = {
  'Музыка': 1,
  'Кино': 2,
  'Спорт': 3,
  'Детские': 4,
  'Новости': 5,
  'Познавательные': 6,
  'Развлечения': 7,
  'Религия': 8,
  'Узбекистан': 9,
  'Россия': 10,
  'Беларусь': 11,
  'Общие': 99
};

const RAW_GROUP_MAP = {
  // Music
  'music': 'Музыка',
  'музыка': 'Музыка',
  'музыкальные': 'Музыка',
  'relax': 'Музыка',
  'radio': 'Музыка',
  'радио': 'Музыка',
  // Movies & Series
  'movies': 'Кино',
  'movie': 'Кино',
  'cinema': 'Кино',
  'film': 'Кино',
  'films': 'Кино',
  'series': 'Кино',
  'classic': 'Кино',
  'кино': 'Кино',
  'фильмы': 'Кино',
  'сериалы': 'Кино',
  'кино и сериалы': 'Кино',
  // Sports
  'sports': 'Спорт',
  'sport': 'Спорт',
  'спорт': 'Спорт',
  'спортивные': 'Спорт',
  // News
  'news': 'Новости',
  'business': 'Новости',
  'weather': 'Новости',
  'legislative': 'Новости',
  'public': 'Новости',
  'новости': 'Новости',
  'информационные': 'Новости',
  // Kids
  'kids': 'Детские',
  'children': 'Детские',
  'animation': 'Детские',
  'family': 'Детские',
  'детские': 'Детские',
  'детский': 'Детские',
  'мультфильмы': 'Детские',
  // Entertainment
  'entertainment': 'Развлечения',
  'comedy': 'Развлечения',
  'lifestyle': 'Развлечения',
  'cooking': 'Развлечения',
  'shop': 'Развлечения',
  'shopping': 'Развлечения',
  'show': 'Развлечения',
  'развлечения': 'Развлечения',
  'развлекательные': 'Развлечения',
  'юмор': 'Развлечения',
  // Documentary / Education / Culture
  'documentary': 'Познавательные',
  'education': 'Познавательные',
  'educational': 'Познавательные',
  'science': 'Познавательные',
  'culture': 'Познавательные',
  'travel': 'Познавательные',
  'outdoor': 'Познавательные',
  'auto': 'Познавательные',
  'history': 'Познавательные',
  'nature': 'Познавательные',
  'познавательные': 'Познавательные',
  'наука': 'Познавательные',
  'история': 'Познавательные',
  'культура': 'Познавательные',
  'документальные': 'Познавательные',
  'природа': 'Познавательные',
  'образование': 'Познавательные',
  // Religion
  'religious': 'Религия',
  'religion': 'Религия',
  'религия': 'Религия',
  'религиозные': 'Религия',
  // Countries (kept when explicitly set and channel doesn't match a specific genre)
  'узбекистан': 'Узбекистан',
  'uzbekistan': 'Узбекистан',
  'россия': 'Россия',
  'russia': 'Россия',
  'беларусь': 'Беларусь',
  'belarus': 'Беларусь',
  // General / fallback
  'general': 'Общие',
  'undefined': 'Общие',
  'other': 'Общие',
  'misc': 'Общие',
  'импорт': 'Общие',
  'общие': 'Общие'
};

const NAME_CATEGORY_RULES = [
  {
    category: 'Музыка',
    re: /(^|[^a-zа-яё0-9])(music|muztv|muz\s*tv|muz-tv|mtv|ru\.?\s*tv|bridge|europa\s*plus|nrj|dfm|love\s*radio|retro\s*fm|shanson|zhara|tnt\s*music|1hd\s*music|musicbox|music\s*box|club\s*tv|dance\s*tv|hit\s*tv|pop\s*tv|rock\s*tv|vh1|trace|mezzo|stingray|muzon|navo|yoshlar\s*music|a-one|муз[\s\-]?тв|музыка|муз|жара|шансон|европа\s*плюс|ретро\s*fm|ля[\s\-]?минор|хит|мелодия|клип|радио|эстрада|наше\s*тв|russian\s*music)(?=$|[^a-zа-яё0-9])/i
  },
  {
    category: 'Спорт',
    re: /(^|[^a-zа-яё0-9])(sport|sports|match|матч|футбол|football|futbol|soccer|eurosport|евроспорт|fight|ufc|box|бокс|khl|кхл|nba|nhl|hockey|хоккей|viasat\s*sport|setanta|сетанта|qazsport|idman|x\s*sport|авто\s*плюс|точка\s*отрыва|боец|арена|премьер)(?=$|[^a-zа-яё0-9])/i
  },
  {
    category: 'Детские',
    re: /(^|[^a-zа-яё0-9])(kids|детск[а-яё]*|карусель|karusel|мульт[а-яё]*|дисней|disney|nickelodeon|nick\s*jr|cartoon|ti\s*ji|tiji|gulli|детский\s*мир|супергерои|уникум|малыш|рыжий|лунтик|baby|junior|bolajon|aqlvoy)(?=$|[^a-zа-яё0-9])/i
  },
  {
    category: 'Кино',
    re: /(^|[^a-zа-яё0-9])(cinema|movie|movies|film|films|кино[а-яё]*|фильм[а-яё]*|сериал[а-яё]*|series|tv\s*1000|tv1000|dom\s*kino|дом\s*кино|мосфильм|победа|роман|комедия|боевик|фантастика|иллюзион|viju|vip\s*megahit|vip\s*premiere|star\s*cinema|nasha\s*tema|kino\s*tv|kinopokaz|амедиа|amedia|fox|paramount|sony\s*sci|sony\s*turbo|fenix|феникс|драма|триллер|мистерия|наше\s*новое\s*кино|индийское\s*кино|eurokino|еврокино|zo['’]?r\s*kino|milliy\s*kino|sevimli\s*kino)(?=$|[^a-zа-яё0-9])/i
  },
  {
    category: 'Новости',
    re: /(^|[^a-zа-яё0-9])(news|новости|вести|россия\s*24|rossiya\s*24|рбк|rbc|мир\s*24|евроньюс|euronews|cnn|bbc|rt|iz\.ru|известия|москва\s*24|твк\s*24|беларусь\s*24|24\.kz|хабар\s*24|uzreport|o['’]?zbekiston\s*24|sevimli\s*news|информ[а-яё]*|business|бизнес|погода|weather)(?=$|[^a-zа-яё0-9])/i
  },
  {
    category: 'Познавательные',
    re: /(^|[^a-zа-яё0-9])(discovery|national\s*geographic|nat\s*geo|history|история|наука|science|animal\s*planet|viasat\s*explore|viasat\s*history|viasat\s*nature|моя\s*планета|планета|звезда|культура|россия\s*к|эко|живая\s*планета|техно|авто|охота|рыбалка|путешеств[а-яё]*|travel|приключения|домашние\s*животные|усадьба|здоровое\s*тв|доктор|арсенал|оружие|единоборства|дикий|zoo|фауна|дискавери|познавательн[а-яё]*|geografiya|madaniyat|dunyo\s*bo['’]?ylab|tarix)(?=$|[^a-zа-яё0-9])/i
  },
  {
    category: 'Религия',
    re: /(^|[^a-zа-яё0-9])(спас|союз|вера|православ[а-яё]*|ислам|islam|muslim|мусульм[а-яё]*|христ[а-яё]*|три\s*ангела|tbn|тбн|религ[а-яё]*|церков[а-яё]*|al[-\s]*iman|hikmat|hidoyat|muftiyat)(?=$|[^a-zа-яё0-9])/i
  },
  {
    category: 'Развлечения',
    re: /(^|[^a-zа-яё0-9])(тнт|стс|пятница|суббота|перец|рен\s*тв|ren\s*tv|тв-3|тв\s*3|домашний|квн|tnt\s*4|тнт4|ctc\s*love|стс\s*love|comedy|комеди|еда|кухня|food|shop|магазин|ювелирочка|leomax|леомакс|sarafan|сарафан|развлеч[а-яё]*|ностальгия)(?=$|[^a-zа-яё0-9])/i
  }
];

function inferCategoryByName(name) {
  const s = String(name || '');
  for (const rule of NAME_CATEGORY_RULES) {
    if (rule.re.test(s)) return rule.category;
  }
  return '';
}

function normalizeCategory(rawGroup, channelName = '') {
  const raw = String(rawGroup || '').trim();
  const byName = inferCategoryByName(channelName);

  // Split multi-group values from iptv-org (e.g. "Entertainment;Music")
  const parts = raw
    .split(/[;|,/]+/)
    .map(p => p.trim().toLowerCase())
    .filter(Boolean);

  const mapped = [];
  for (const p of parts) {
    const hit = RAW_GROUP_MAP[p];
    if (hit) {
      mapped.push(hit);
    }
  }

  // Pick the most specific mapped category
  if (mapped.length > 0) {
    mapped.sort((a, b) => (CATEGORY_PRIORITY[a] || 50) - (CATEGORY_PRIORITY[b] || 50));
    const best = mapped[0];
    // If group-title is generic or country-only, let name-based classifier promote to Music/Movies/etc.
    if (byName && (best === 'Общие' || best === 'Развлечения' || best === 'Россия' || best === 'Беларусь' || best === 'Узбекистан')) {
      return byName;
    }
    return best;
  }

  // Unknown group-title: try name inference, else keep cleaned Cyrillic/custom group or fallback
  if (byName) return byName;
  if (raw && raw.toLowerCase() !== 'undefined' && raw.toLowerCase() !== 'general') {
    return raw.slice(0, 80);
  }
  return 'Общие';
}

function getCategoryRank(cat) {
  const idx = CATEGORY_ORDER.indexOf(cat);
  return idx >= 0 ? idx : 100;
}

function sortChannels(rows) {
  return [...(rows || [])].sort((a, b) => {
    const ra = getCategoryRank(a.country);
    const rb = getCategoryRank(b.country);
    if (ra !== rb) return ra - rb;
    const ca = String(a.country || '').localeCompare(String(b.country || ''), 'ru');
    if (ca !== 0) return ca;
    const na = String(a.name || '').localeCompare(String(b.name || ''), 'ru');
    if (na !== 0) return na;
    return (a.id || 0) - (b.id || 0);
  });
}

function parseM3u(text, fallbackCountry = 'Общие', forceAdult = false) {
  const lines = String(text || '').split(/\r?\n/);
  const out = [];
  const seenUrls = new Set();
  let name = null;
  let rawGroup = fallbackCountry;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF:')) {
      const comma = line.lastIndexOf(',');
      name = comma >= 0 ? line.slice(comma + 1).trim() : null;
      const g = line.match(/group-title="([^"]*)"/i);
      rawGroup = forceAdult ? '18+' : (g && g[1].trim() ? g[1].trim() : fallbackCountry);
    } else if (line.startsWith('https://') && name) {
      const cleanName = name.replace(/[\r\n"]/g, '').trim();
      const cleanCountry = forceAdult
        ? '18+'
        : normalizeCategory(rawGroup.replace(/[\r\n"]/g, '').trim(), cleanName);
      if (cleanName && isValidHttpsUrl(line) && !seenUrls.has(line)) {
        seenUrls.add(line);
        out.push({
          name: cleanName.slice(0, 120),
          country: cleanCountry.slice(0, 80),
          url: line,
          is_adult: forceAdult ? 1 : 0
        });
      }
      name = null;
      rawGroup = fallbackCountry;
    }
  }
  return out;
}

async function getSetting(env, key, fallback = '') {
  try {
    const row = await env.DB.prepare('SELECT value FROM settings WHERE key=?').bind(key).first();
    return row && typeof row.value === 'string' ? row.value : fallback;
  } catch {
    return fallback;
  }
}

async function setSetting(env, key, value) {
  await env.DB.prepare(
    'INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value'
  ).bind(key, String(value)).run();
}

const ADMIN_HTML = `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<meta name="theme-color" content="#080c14">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<title>UZ SMART TV — Админка</title>
<style>
  :root {
    --bg:#080c14; --card:#101622; --surface:#182132; --border:#253248;
    --accent:#38bdf8; --ok:#10b981; --warn:#f59e0b; --err:#f43f5e;
    --text:#f1f5f9; --muted:#94a3b8;
  }
  * { box-sizing:border-box; }
  body {
    margin:0; padding:12px 12px 56px; background:var(--bg); color:var(--text);
    font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif; font-size:14px;
  }
  .wrap { max-width:680px; margin:0 auto; display:flex; flex-direction:column; gap:12px; }
  .header {
    display:flex; align-items:center; justify-content:space-between; gap:8px;
    padding:10px 12px; background:var(--card); border:1px solid var(--border); border-radius:14px;
  }
  .brand { display:flex; align-items:center; gap:10px; font-weight:700; font-size:15px; }
  .badge {
    width:30px; height:30px; border-radius:8px; background:var(--accent); color:var(--bg);
    display:flex; align-items:center; justify-content:center; font-size:12px; font-weight:800;
  }
  .card {
    background:var(--card); border:1px solid var(--border); border-radius:14px; padding:12px;
    display:flex; flex-direction:column; gap:10px;
  }
  .row { display:flex; gap:8px; flex-wrap:wrap; align-items:center; }
  .row-nowrap { display:flex; gap:6px; flex-wrap:nowrap; align-items:center; }
  .stats { display:grid; grid-template-columns:repeat(4,1fr); gap:6px; }
  .stat {
    background:var(--surface); border:1px solid var(--border); border-radius:10px;
    padding:8px 4px; text-align:center;
  }
  .stat b { display:block; font-size:17px; color:var(--accent); }
  .stat span { font-size:10px; color:var(--muted); }
  input, textarea, select {
    width:100%; background:var(--surface); color:var(--text); border:1px solid var(--border);
    border-radius:10px; padding:9px 11px; font-size:14px; outline:none;
  }
  input:focus, textarea:focus, select:focus { border-color:var(--accent); }
  textarea { font-family:monospace; font-size:12px; min-height:92px; resize:vertical; }
  button {
    border:1px solid var(--border); background:var(--surface); color:var(--text);
    border-radius:10px; padding:9px 12px; font-size:13px; font-weight:600; cursor:pointer;
    white-space:nowrap;
  }
  button.primary { background:var(--accent); color:#04101a; border-color:transparent; }
  button.ok { background:rgba(16,185,129,.16); color:#6ee7b7; border-color:rgba(16,185,129,.45); }
  button.warn { background:rgba(245,158,11,.16); color:#fcd34d; border-color:rgba(245,158,11,.45); }
  button.danger { background:rgba(244,63,94,.14); color:#fda4af; border-color:rgba(244,63,94,.4); }
  button.small { padding:6px 10px; font-size:12px; border-radius:8px; }
  .tabs { display:grid; grid-template-columns:repeat(4,1fr); gap:6px; }
  .tabs button { padding:8px 6px; font-size:12px; }
  .tabs button.active { background:rgba(56,189,248,.18); color:#7dd3fc; border-color:var(--accent); }
  .tabs button.active-adult { background:rgba(244,63,94,.18); color:#fda4af; border-color:var(--err); }
  .ch-item {
    background:var(--surface); border:1px solid var(--border); border-radius:12px;
    padding:10px; display:flex; flex-direction:column; gap:6px;
  }
  .ch-item.off { opacity:.55; }
  .ch-top { display:flex; justify-content:space-between; gap:8px; align-items:flex-start; }
  .ch-name { font-weight:700; font-size:14px; word-break:break-word; }
  .ch-meta { font-size:11px; color:var(--muted); word-break:break-all; }
  .pill {
    font-size:11px; padding:2px 7px; border-radius:999px; white-space:nowrap;
    border:1px solid var(--border); color:var(--muted);
  }
  .pill.on { color:#6ee7b7; border-color:rgba(16,185,129,.5); background:rgba(16,185,129,.12); }
  .pill.cat { color:#7dd3fc; border-color:rgba(56,189,248,.4); background:rgba(56,189,248,.1); }
  .pill.adult { color:#fda4af; border-color:rgba(244,63,94,.5); background:rgba(244,63,94,.12); }
  .msg {
    padding:8px 10px; border-radius:10px; font-size:12px; display:none;
    border:1px solid var(--border); background:var(--surface);
  }
  .msg.show { display:block; }
  .msg.ok { border-color:rgba(16,185,129,.5); color:#6ee7b7; }
  .msg.err { border-color:rgba(244,63,94,.5); color:#fda4af; }
  .hidden { display:none !important; }
  .muted { color:var(--muted); font-size:12px; line-height:1.4; }
  .toggle-box {
    display:flex; align-items:center; justify-content:space-between; gap:10px;
    background:var(--surface); border:1px solid var(--border); border-radius:12px; padding:12px;
  }
</style>
</head>
<body>
<div class="wrap">
  <div class="header">
    <div class="brand"><div class="badge">TV</div><div>UZ SMART TV · Админка</div></div>
    <button id="logoutBtn" class="small hidden" type="button">Выйти</button>
  </div>

  <div id="loginCard" class="card">
    <div style="font-weight:700;">Вход по ADMIN_TOKEN</div>
    <input id="tokenInput" type="password" placeholder="Вставь ADMIN_TOKEN">
    <button id="loginBtn" class="primary" type="button">Войти</button>
    <div id="loginMsg" class="msg"></div>
  </div>

  <div id="appPanel" class="hidden" style="display:flex;flex-direction:column;gap:12px;">
    <div class="stats">
      <div class="stat"><b id="stTotal">0</b><span>Всего</span></div>
      <div class="stat"><b id="stOn" style="color:var(--ok)">0</b><span>Активны</span></div>
      <div class="stat"><b id="stOff" style="color:var(--warn)">0</b><span>Выкл</span></div>
      <div class="stat"><b id="stAdult" style="color:var(--err)">0</b><span>18+</span></div>
    </div>

    <div class="tabs">
      <button type="button" class="active" data-tab="list">Каналы</button>
      <button type="button" data-tab="add">+ Канал</button>
      <button type="button" data-tab="import">Импорт</button>
      <button type="button" data-tab="adult">🔒 18+</button>
    </div>

    <div id="globalMsg" class="msg"></div>

    <!-- Tab: Regular Channels -->
    <div id="tabList" class="card">
      <div class="row-nowrap">
        <input id="searchInput" style="flex:1;min-width:0;" type="text" placeholder="Поиск канала...">
        <select id="filterSelect" style="width:82px;flex-shrink:0;">
          <option value="all">Все</option>
          <option value="on">Вкл</option>
          <option value="off">Выкл</option>
        </select>
        <button id="reloadBtn" class="small" style="flex-shrink:0;padding:9px 10px;" type="button" title="Обновить">↻</button>
      </div>
      <div class="row-nowrap">
        <select id="catFilterSelect" style="flex:1;">
          <option value="all">Все категории</option>
        </select>
        <button id="recatBtn" class="small ok" type="button">Рассортировать по категориям</button>
      </div>
      <div class="row">
        <button id="dedupeBtn" class="small warn" type="button">Очистить дубликаты</button>
        <span class="muted">Авто-сортировка переводит группы iptv-org на русский и отправляет музыку в «Музыка».</span>
      </div>
      <div id="channelList" style="display:flex;flex-direction:column;gap:8px;"></div>
    </div>

    <!-- Tab: Add Single Regular -->
    <div id="tabAdd" class="card hidden">
      <div style="font-weight:700;">Добавить канал</div>
      <input id="addName" type="text" placeholder="Название (например: Кино ТВ)">
      <input id="addCountry" list="catOptions" type="text" placeholder="Категория (например: Музыка, Кино, Спорт)">
      <datalist id="catOptions">
        <option value="Общие"></option>
        <option value="Новости"></option>
        <option value="Кино"></option>
        <option value="Музыка"></option>
        <option value="Спорт"></option>
        <option value="Детские"></option>
        <option value="Развлечения"></option>
        <option value="Познавательные"></option>
        <option value="Религия"></option>
        <option value="Узбекистан"></option>
        <option value="Россия"></option>
        <option value="Беларусь"></option>
      </datalist>
      <input id="addUrl" type="url" placeholder="https://.../playlist.m3u8">
      <button id="addSaveBtn" class="primary" type="button">Сохранить канал</button>
    </div>

    <!-- Tab: Bulk Import Regular -->
    <div id="tabImport" class="card hidden">
      <div style="font-weight:700;">Массовый импорт M3U</div>
      <div class="muted">Добавляются только уникальные https:// потоки. Категории автоматически переводятся и сортируются (до 1000 за импорт).</div>
      <input id="impUrl" type="url" placeholder="https://iptv-org.github.io/iptv/regions/cis.m3u">
      <button id="impUrlBtn" type="button">Загрузить по ссылке</button>
      <textarea id="impText" placeholder="#EXTM3U&#10;#EXTINF:-1 group-title=&quot;Music&quot;,Канал&#10;https://.../index.m3u8"></textarea>
      <button id="impTextBtn" class="primary" type="button">Импортировать текст</button>
    </div>

    <!-- Tab: 18+ Protected Section -->
    <div id="tabAdult" class="card hidden">
      <div style="font-weight:700;color:#fda4af;">🔒 Закрытый раздел «18+»</div>

      <div class="toggle-box">
        <div>
          <div style="font-weight:600;">Показ раздела в приложении</div>
          <div id="adultStateText" class="muted">Отключён по умолчанию</div>
        </div>
        <button id="adultToggleBtn" class="small" type="button">Включить</button>
      </div>

      <div style="background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:8px;">
        <div style="font-weight:600;font-size:13px;">PIN-код доступа (4 цифры)</div>
        <div id="pinStatusText" class="muted">PIN ещё не задан</div>
        <div class="row-nowrap">
          <input id="pinInput" type="password" inputmode="numeric" maxlength="4" placeholder="Например: 1234" style="flex:1;">
          <button id="savePinBtn" class="primary" type="button">Сохранить PIN</button>
        </div>
      </div>

      <div style="background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:8px;">
        <div style="font-weight:600;font-size:13px;">Добавить канал в «18+»</div>
        <input id="adultAddName" type="text" placeholder="Название канала">
        <input id="adultAddUrl" type="url" placeholder="https://.../playlist.m3u8">
        <button id="adultAddBtn" class="primary" type="button">Добавить в 18+</button>
      </div>

      <div style="background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:8px;">
        <div style="font-weight:600;font-size:13px;">Массовый импорт M3U в «18+»</div>
        <input id="adultImpUrl" type="url" placeholder="https://example.com/adult.m3u">
        <button id="adultImpUrlBtn" type="button">Загрузить по ссылке</button>
        <textarea id="adultImpText" placeholder="#EXTM3U&#10;#EXTINF:-1,Канал 18+&#10;https://.../index.m3u8"></textarea>
        <button id="adultImpTextBtn" class="primary" type="button">Импортировать в 18+</button>
      </div>

      <div style="font-weight:600;font-size:13px;margin-top:4px;">Каналы раздела «18+»</div>
      <div id="adultChannelList" style="display:flex;flex-direction:column;gap:8px;"></div>
    </div>
  </div>
</div>

<script>
const LS_TOKEN = 'uz_smart_tv_admin_token';
const STD_CATS = ['Общие','Новости','Кино','Музыка','Спорт','Детские','Развлечения','Познавательные','Религия','Узбекистан','Россия','Беларусь'];
let token = '';
let allChannels = [];
let adultEnabled = false;
let pinSet = false;

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function showMsg(elId, text, type = 'ok') {
  const el = $(elId);
  el.textContent = text;
  el.className = 'msg show ' + type;
  if (elId === 'globalMsg') {
    clearTimeout(window._msgT);
    window._msgT = setTimeout(() => el.classList.remove('show'), 5000);
  }
}

async function api(path, opts = {}) {
  const res = await fetch(path, {
    ...opts,
    headers: {
      'Authorization': 'Bearer ' + token,
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
      ...(opts.headers || {})
    }
  });
  if (res.status === 401) {
    logout('Неверный ADMIN_TOKEN');
    throw new Error('Unauthorized');
  }
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = { raw: text }; }
  if (!res.ok) throw new Error(data.error || data.raw || ('HTTP ' + res.status));
  return data;
}

function logout(msg) {
  token = '';
  try { localStorage.removeItem(LS_TOKEN); } catch {}
  $('appPanel').classList.add('hidden');
  $('logoutBtn').classList.add('hidden');
  $('loginCard').classList.remove('hidden');
  if (msg) showMsg('loginMsg', msg, 'err');
}

async function login(tok) {
  token = tok.trim();
  if (!token) return showMsg('loginMsg', 'Введи токен', 'err');
  try {
    await refreshAll();
    try { localStorage.setItem(LS_TOKEN, token); } catch {}
    $('loginCard').classList.add('hidden');
    $('appPanel').classList.remove('hidden');
    $('logoutBtn').classList.remove('hidden');
    $('loginMsg').classList.remove('show');
  } catch (e) {
    if (e.message !== 'Unauthorized') showMsg('loginMsg', e.message, 'err');
  }
}

async function refreshAll() {
  const [chData, stData] = await Promise.all([
    api('/admin/channels'),
    api('/admin/settings')
  ]);
  allChannels = Array.isArray(chData.channels) ? chData.channels : [];
  adultEnabled = Boolean(stData.adult_enabled);
  pinSet = Boolean(stData.pin_set);
  renderAdultControls();
  renderCategoryFilter();
  renderList();
}

function renderCategoryFilter() {
  const sel = $('catFilterSelect');
  const prev = sel.value || 'all';
  const counts = {};
  for (const c of allChannels) {
    if (Number(c.is_adult) === 1) continue;
    counts[c.country] = (counts[c.country] || 0) + 1;
  }
  const cats = Object.keys(counts).sort((a, b) => {
    const ia = STD_CATS.indexOf(a);
    const ib = STD_CATS.indexOf(b);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0) return -1;
    if (ib >= 0) return 1;
    return a.localeCompare(b, 'ru');
  });
  sel.innerHTML = '<option value="all">Все категории</option>' +
    cats.map(cat => \`<option value="\${esc(cat)}">\${esc(cat)} (\${counts[cat]})</option>\`).join('');
  if (prev === 'all' || cats.includes(prev)) sel.value = prev;
}

function renderAdultControls() {
  $('adultStateText').textContent = adultEnabled
    ? 'ВКЛЮЧЁН — доступен в приложении по PIN-коду'
    : 'ОТКЛЮЧЁН — полностью скрыт из API, поиска, избранного и истории';
  const btn = $('adultToggleBtn');
  btn.textContent = adultEnabled ? 'Выключить' : 'Включить';
  btn.className = 'small ' + (adultEnabled ? 'danger' : 'ok');
  $('pinStatusText').textContent = pinSet
    ? 'PIN-код установлен (введи новый 4-значный, чтобы изменить)'
    : 'PIN-код ещё не задан — задай 4 цифры для защиты раздела';
}

function renderChannelCard(c) {
  const on = c.enabled === 1;
  const adult = Number(c.is_adult) === 1;
  return \`<div class="ch-item \${on ? '' : 'off'}" data-id="\${c.id}">
    <div class="ch-top">
      <div style="min-width:0;flex:1;">
        <div class="ch-name">\${esc(c.name)}</div>
        <div class="ch-meta">\${esc(c.url)}</div>
      </div>
      <div style="display:flex;gap:4px;align-items:center;flex-wrap:wrap;justify-content:flex-end;">
        \${adult ? '' : \`<span class="pill cat">\${esc(c.country)}</span>\`}
        <span class="pill \${on ? (adult ? 'adult' : 'on') : ''}">\${on ? (adult ? '18+' : 'В эфире') : 'Выкл'}</span>
      </div>
    </div>
    <div class="row">
      <button class="small \${on ? '' : 'ok'}" type="button" data-act="toggle" data-id="\${c.id}" data-next="\${on ? 0 : 1}">\${on ? 'Выключить' : 'Включить'}</button>
      \${adult ? '' : \`<button class="small" type="button" data-act="cat" data-id="\${c.id}" data-cat="\${esc(c.country)}">Категория</button>\`}
      <button class="small" type="button" data-act="rename" data-id="\${c.id}" data-name="\${esc(c.name)}">Имя</button>
      <button class="small" type="button" data-act="check" data-id="\${c.id}" data-url="\${esc(c.url)}">Проверить</button>
      <button class="small danger" type="button" data-act="del" data-id="\${c.id}">Удалить</button>
      <span class="muted" id="chk-\${c.id}"></span>
    </div>
  </div>\`;
}

function renderList() {
  const regular = allChannels.filter(c => Number(c.is_adult) !== 1);
  const adult = allChannels.filter(c => Number(c.is_adult) === 1);
  const onCount = regular.filter(c => c.enabled === 1).length;

  $('stTotal').textContent = regular.length;
  $('stOn').textContent = onCount;
  $('stOff').textContent = regular.length - onCount;
  $('stAdult').textContent = adult.length;

  const q = $('searchInput').value.trim().toLowerCase();
  const f = $('filterSelect').value;
  const catF = $('catFilterSelect').value;
  const shown = regular.filter(c => {
    if (f === 'on' && c.enabled !== 1) return false;
    if (f === 'off' && c.enabled === 1) return false;
    if (catF !== 'all' && c.country !== catF) return false;
    if (q && !c.name.toLowerCase().includes(q) && !c.country.toLowerCase().includes(q)) return false;
    return true;
  });

  $('channelList').innerHTML = shown.length
    ? shown.map(renderChannelCard).join('')
    : '<div class="muted" style="text-align:center;padding:18px;">Каналы не найдены</div>';

  $('adultChannelList').innerHTML = adult.length
    ? adult.map(renderChannelCard).join('')
    : '<div class="muted" style="text-align:center;padding:14px;">Раздел «18+» пока пуст</div>';
}

async function handleCardClick(e) {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const act = btn.dataset.act;
  const id = Number(btn.dataset.id);
  try {
    if (act === 'toggle') {
      const enabled = Number(btn.dataset.next);
      await api('/admin/channels/' + id, { method: 'PATCH', body: JSON.stringify({ enabled }) });
      const ch = allChannels.find(x => x.id === id);
      if (ch) ch.enabled = enabled;
      renderList();
      showMsg('globalMsg', enabled ? 'Канал включён' : 'Канал выключен', 'ok');
    } else if (act === 'rename') {
      const curName = btn.dataset.name || '';
      const nextName = prompt('Новое название канала:', curName);
      if (nextName === null) return;
      const trimmedName = nextName.trim();
      if (!trimmedName) return;
      await api('/admin/channels/' + id, { method: 'PATCH', body: JSON.stringify({ name: trimmedName }) });
      const ch = allChannels.find(x => x.id === id);
      if (ch) ch.name = trimmedName;
      renderList();
      showMsg('globalMsg', 'Название обновлено: ' + trimmedName, 'ok');
    } else if (act === 'cat') {
      const cur = btn.dataset.cat || 'Общие';
      const next = prompt('Новая категория (' + STD_CATS.join(', ') + '):', cur);
      if (next === null) return;
      const trimmed = next.trim();
      if (!trimmed) return;
      await api('/admin/channels/' + id, { method: 'PATCH', body: JSON.stringify({ country: trimmed }) });
      const ch = allChannels.find(x => x.id === id);
      if (ch) ch.country = trimmed;
      renderCategoryFilter();
      renderList();
      showMsg('globalMsg', 'Категория обновлена: ' + trimmed, 'ok');
    } else if (act === 'del') {
      if (!confirm('Удалить этот канал из базы?')) return;
      await api('/admin/channels/' + id, { method: 'DELETE' });
      allChannels = allChannels.filter(x => x.id !== id);
      renderCategoryFilter();
      renderList();
      showMsg('globalMsg', 'Канал удалён', 'ok');
    } else if (act === 'check') {
      const span = $('chk-' + id);
      span.textContent = 'Проверка...';
      const r = await api('/admin/check', { method: 'POST', body: JSON.stringify({ url: btn.dataset.url }) });
      span.textContent = r.ok ? ('OK (' + r.status + ')') : ('Ошибка: ' + (r.status || r.error));
      span.style.color = r.ok ? '#6ee7b7' : '#fda4af';
    }
  } catch (err) {
    showMsg('globalMsg', err.message, 'err');
  }
}

$('channelList').addEventListener('click', handleCardClick);
$('adultChannelList').addEventListener('click', handleCardClick);

$('loginBtn').onclick = () => login($('tokenInput').value);
$('logoutBtn').onclick = () => logout();
$('reloadBtn').onclick = () => refreshAll().then(() => showMsg('globalMsg', 'Список обновлён', 'ok')).catch(e => showMsg('globalMsg', e.message, 'err'));
$('searchInput').oninput = renderList;
$('filterSelect').onchange = renderList;
$('catFilterSelect').onchange = renderList;

$('recatBtn').onclick = async () => {
  if (!confirm('Автоматически рассортировать все каналы по категориям (Музыка, Кино, Спорт, Новости, Детские и т.д.)?')) return;
  try {
    const r = await api('/admin/recategorize', { method: 'POST' });
    await refreshAll();
    const parts = Object.entries(r.summary || {}).map(([k, v]) => k + ': ' + v).join(', ');
    showMsg('globalMsg', 'Пересортировано каналов: ' + r.updated + (parts ? ' (' + parts + ')' : ''), 'ok');
  } catch (e) {
    showMsg('globalMsg', e.message, 'err');
  }
};

$('dedupeBtn').onclick = async () => {
  if (!confirm('Удалить дубликаты каналов с одинаковым названием? (оставив активные записи)')) return;
  try {
    const r = await api('/admin/deduplicate', { method: 'POST' });
    await refreshAll();
    showMsg('globalMsg', 'Удалено дубликатов: ' + r.removed, 'ok');
  } catch (e) {
    showMsg('globalMsg', e.message, 'err');
  }
};

document.querySelectorAll('.tabs button').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('.tabs button').forEach(b => {
      b.classList.remove('active', 'active-adult');
    });
    const t = btn.dataset.tab;
    btn.classList.add(t === 'adult' ? 'active-adult' : 'active');
    $('tabList').classList.toggle('hidden', t !== 'list');
    $('tabAdd').classList.toggle('hidden', t !== 'add');
    $('tabImport').classList.toggle('hidden', t !== 'import');
    $('tabAdult').classList.toggle('hidden', t !== 'adult');
  };
});

$('addSaveBtn').onclick = async () => {
  try {
    const name = $('addName').value.trim();
    const country = $('addCountry').value.trim() || 'Общие';
    const url = $('addUrl').value.trim();
    await api('/admin/channels', { method: 'POST', body: JSON.stringify({ name, country, url, is_adult: 0 }) });
    $('addName').value = '';
    $('addUrl').value = '';
    await refreshAll();
    showMsg('globalMsg', 'Канал добавлен: ' + name, 'ok');
  } catch (e) {
    showMsg('globalMsg', e.message, 'err');
  }
};

$('impUrlBtn').onclick = async () => {
  try {
    const r = await api('/admin/import', { method: 'POST', body: JSON.stringify({ url: $('impUrl').value.trim(), is_adult: 0 }) });
    await refreshAll();
    showMsg('globalMsg', 'Импортировано: ' + r.imported + ' (пропущено дублей: ' + r.skipped + ')', 'ok');
  } catch (e) { showMsg('globalMsg', e.message, 'err'); }
};

$('impTextBtn').onclick = async () => {
  try {
    const r = await api('/admin/import', { method: 'POST', body: JSON.stringify({ text: $('impText').value, is_adult: 0 }) });
    $('impText').value = '';
    await refreshAll();
    showMsg('globalMsg', 'Импортировано: ' + r.imported + ' (пропущено дублей: ' + r.skipped + ')', 'ok');
  } catch (e) { showMsg('globalMsg', e.message, 'err'); }
};

$('adultToggleBtn').onclick = async () => {
  try {
    const next = !adultEnabled;
    if (next && !pinSet) {
      return showMsg('globalMsg', 'Сначала задай 4-значный PIN-код ниже!', 'err');
    }
    const r = await api('/admin/settings', { method: 'POST', body: JSON.stringify({ adult_enabled: next }) });
    adultEnabled = Boolean(r.adult_enabled);
    pinSet = Boolean(r.pin_set);
    renderAdultControls();
    showMsg('globalMsg', adultEnabled ? 'Раздел 18+ включён' : 'Раздел 18+ отключён и скрыт', 'ok');
  } catch (e) { showMsg('globalMsg', e.message, 'err'); }
};

$('savePinBtn').onclick = async () => {
  const pin = $('pinInput').value.trim();
  if (!/^[0-9]{4}$/.test(pin)) return showMsg('globalMsg', 'PIN должен состоять ровно из 4 цифр', 'err');
  try {
    const r = await api('/admin/settings', { method: 'POST', body: JSON.stringify({ adult_pin: pin }) });
    pinSet = Boolean(r.pin_set);
    $('pinInput').value = '';
    renderAdultControls();
    showMsg('globalMsg', 'PIN-код обновлён (применится без переустановки APK)', 'ok');
  } catch (e) { showMsg('globalMsg', e.message, 'err'); }
};

$('adultAddBtn').onclick = async () => {
  try {
    const name = $('adultAddName').value.trim();
    const url = $('adultAddUrl').value.trim();
    await api('/admin/channels', { method: 'POST', body: JSON.stringify({ name, country: '18+', url, is_adult: 1 }) });
    $('adultAddName').value = '';
    $('adultAddUrl').value = '';
    await refreshAll();
    showMsg('globalMsg', 'Добавлен в «18+»: ' + name, 'ok');
  } catch (e) { showMsg('globalMsg', e.message, 'err'); }
};

$('adultImpUrlBtn').onclick = async () => {
  try {
    const r = await api('/admin/import', { method: 'POST', body: JSON.stringify({ url: $('adultImpUrl').value.trim(), is_adult: 1 }) });
    await refreshAll();
    showMsg('globalMsg', 'В 18+ импортировано: ' + r.imported + ' (дублей: ' + r.skipped + ')', 'ok');
  } catch (e) { showMsg('globalMsg', e.message, 'err'); }
};

$('adultImpTextBtn').onclick = async () => {
  try {
    const r = await api('/admin/import', { method: 'POST', body: JSON.stringify({ text: $('adultImpText').value, is_adult: 1 }) });
    $('adultImpText').value = '';
    await refreshAll();
    showMsg('globalMsg', 'В 18+ импортировано: ' + r.imported + ' (дублей: ' + r.skipped + ')', 'ok');
  } catch (e) { showMsg('globalMsg', e.message, 'err'); }
};

try {
  const saved = localStorage.getItem(LS_TOKEN);
  if (saved) login(saved);
} catch {}
</script>
</body>
</html>`;

export default {
  async fetch(req, env) {
    const urlObj = new URL(req.url);
    const path = urlObj.pathname;

    if (path === '/health') {
      return textRes('UZ SMART TV Worker ' + WORKER_VERSION);
    }

    // Public remote config (never exposes PIN hash!)
    if (path === '/api/config' && req.method === 'GET') {
      const adultEnabled = (await getSetting(env, 'adult_enabled', '0')) === '1';
      const pinHash = await getSetting(env, 'adult_pin_hash', '');
      return jsonRes({
        version: WORKER_VERSION,
        adult_enabled: adultEnabled,
        pin_set: Boolean(pinHash)
      });
    }

    // Public category statistics (strictly excludes 18+ channels and secrets)
    if (path === '/api/stats' && req.method === 'GET') {
      let results = [];
      try {
        const res = await env.DB.prepare(
          'SELECT country, COUNT(*) AS cnt FROM channels WHERE enabled=1 AND COALESCE(is_adult,0)=0 GROUP BY country'
        ).all();
        results = res.results || [];
      } catch {
        const res = await env.DB.prepare(
          'SELECT country, COUNT(*) AS cnt FROM channels WHERE enabled=1 GROUP BY country'
        ).all();
        results = res.results || [];
      }
      const categories = {};
      let total = 0;
      for (const row of results) {
        categories[row.country] = Number(row.cnt || 0);
        total += Number(row.cnt || 0);
      }
      return jsonRes({ version: WORKER_VERSION, total, categories });
    }

    // Public playlist strictly EXCLUDES all 18+ channels and sorts categories cleanly
    if (path === '/playlist.m3u' && req.method === 'GET') {
      let results = [];
      try {
        const res = await env.DB.prepare(
          'SELECT id, name, country, url FROM channels WHERE enabled=1 AND COALESCE(is_adult,0)=0'
        ).all();
        results = res.results || [];
      } catch {
        const res = await env.DB.prepare(
          'SELECT id, name, country, url FROM channels WHERE enabled=1'
        ).all();
        results = res.results || [];
      }
      const sorted = sortChannels(results);
      const body = '#EXTM3U\n' +
        sorted.map(c => `#EXTINF:-1 group-title="${c.country}",${c.name}\n${c.url}`).join('\n') +
        '\n';
      return textRes(body, 200, 'audio/x-mpegurl; charset=utf-8');
    }

    // PIN-protected unlock for 18+ channels (returns M3U only if enabled AND PIN matches)
    if (path === '/api/adult/unlock' && req.method === 'POST') {
      try {
        const adultEnabled = (await getSetting(env, 'adult_enabled', '0')) === '1';
        if (!adultEnabled) {
          return jsonRes({ error: 'Раздел 18+ отключён администратором' }, 403);
        }
        const pinHash = await getSetting(env, 'adult_pin_hash', '');
        if (!pinHash) {
          return jsonRes({ error: 'PIN-код ещё не задан в админке' }, 403);
        }
        const { pin } = await req.json();
        if (!isValidPin(pin)) {
          return jsonRes({ error: 'Введите 4 цифры PIN-кода' }, 400);
        }
        const inputHash = await sha256Hex(pin);
        if (inputHash !== pinHash) {
          return jsonRes({ error: 'Неверный PIN-код' }, 401);
        }
        const { results } = await env.DB.prepare(
          'SELECT name, country, url FROM channels WHERE enabled=1 AND is_adult=1 ORDER BY name, id'
        ).all();
        const m3u = '#EXTM3U\n' +
          (results || []).map(c => `#EXTINF:-1 group-title="18+",${c.name}\n${c.url}`).join('\n') +
          '\n';
        return jsonRes({ ok: true, count: (results || []).length, m3u });
      } catch {
        return jsonRes({ error: 'Ошибка проверки PIN' }, 400);
      }
    }

    if (path === '/admin' && req.method === 'GET') {
      return textRes(ADMIN_HTML, 200, 'text/html; charset=utf-8');
    }

    if (path.startsWith('/admin/')) {
      if (!isAuthorized(req, env)) {
        return jsonRes({ error: 'Unauthorized' }, 401);
      }

      if (path === '/admin/settings' && req.method === 'GET') {
        const adultEnabled = (await getSetting(env, 'adult_enabled', '0')) === '1';
        const pinHash = await getSetting(env, 'adult_pin_hash', '');
        return jsonRes({ adult_enabled: adultEnabled, pin_set: Boolean(pinHash) });
      }

      if (path === '/admin/settings' && req.method === 'POST') {
        try {
          const body = await req.json();
          if (typeof body.adult_pin === 'string') {
            if (!isValidPin(body.adult_pin)) {
              return jsonRes({ error: 'PIN-код должен состоять ровно из 4 цифр' }, 400);
            }
            const hash = await sha256Hex(body.adult_pin);
            await setSetting(env, 'adult_pin_hash', hash);
          }
          if (typeof body.adult_enabled === 'boolean') {
            if (body.adult_enabled) {
              const currentHash = await getSetting(env, 'adult_pin_hash', '');
              if (!currentHash) {
                return jsonRes({ error: 'Сначала задайте 4-значный PIN-код' }, 400);
              }
            }
            await setSetting(env, 'adult_enabled', body.adult_enabled ? '1' : '0');
          }
          const adultEnabled = (await getSetting(env, 'adult_enabled', '0')) === '1';
          const pinHash = await getSetting(env, 'adult_pin_hash', '');
          return jsonRes({ ok: true, adult_enabled: adultEnabled, pin_set: Boolean(pinHash) });
        } catch {
          return jsonRes({ error: 'Ошибка сохранения настроек (выполнена ли миграция D1?)' }, 400);
        }
      }

      if (path === '/admin/channels' && req.method === 'GET') {
        const { results } = await env.DB.prepare(
          'SELECT id, name, country, url, enabled, COALESCE(is_adult,0) AS is_adult FROM channels ORDER BY is_adult, enabled DESC, country, name, id'
        ).all();
        return jsonRes({ channels: sortChannels(results || []) });
      }

      if (path === '/admin/channels' && req.method === 'POST') {
        try {
          const { name, country, url, is_adult } = await req.json();
          const adultFlag = is_adult ? 1 : 0;
          const grp = adultFlag ? '18+' : normalizeCategory(country, name);
          if (!isValidField(name, 120) || !isValidField(grp, 80) || !isValidHttpsUrl(url)) {
            return jsonRes({ error: 'Заполни название, категорию и корректную https:// ссылку' }, 400);
          }
          await env.DB.prepare(
            'INSERT INTO channels(name, country, url, enabled, is_adult) VALUES(?, ?, ?, 1, ?) ' +
            'ON CONFLICT(url) DO UPDATE SET name=excluded.name, country=excluded.country, enabled=1, is_adult=excluded.is_adult'
          ).bind(name.trim(), grp.trim(), url.trim(), adultFlag).run();
          return jsonRes({ ok: true });
        } catch {
          return jsonRes({ error: 'Неверный запрос' }, 400);
        }
      }

      const idMatch = path.match(/^\/admin\/channels\/(\d+)$/);
      if (idMatch) {
        const id = Number(idMatch[1]);
        if (req.method === 'PATCH') {
          try {
            const body = await req.json();
            const sets = [];
            const vals = [];
            if (typeof body.enabled !== 'undefined') {
              sets.push('enabled=?');
              vals.push(body.enabled ? 1 : 0);
            }
            if (typeof body.country === 'string') {
              if (!isValidField(body.country, 80)) {
                return jsonRes({ error: 'Некорректная категория' }, 400);
              }
              sets.push('country=?');
              vals.push(body.country.trim());
            }
            if (typeof body.name === 'string') {
              if (!isValidField(body.name, 120)) {
                return jsonRes({ error: 'Некорректное название' }, 400);
              }
              sets.push('name=?');
              vals.push(body.name.trim());
            }
            if (sets.length === 0) {
              return jsonRes({ error: 'Нет полей для обновления' }, 400);
            }
            vals.push(id);
            await env.DB.prepare(`UPDATE channels SET ${sets.join(', ')} WHERE id=?`).bind(...vals).run();
            return jsonRes({ ok: true });
          } catch {
            return jsonRes({ error: 'Ошибка обновления' }, 400);
          }
        }
        if (req.method === 'DELETE') {
          await env.DB.prepare('DELETE FROM channels WHERE id=?').bind(id).run();
          return jsonRes({ ok: true });
        }
      }

      if (path === '/admin/recategorize' && req.method === 'POST') {
        try {
          const { results } = await env.DB.prepare(
            'SELECT id, name, country, COALESCE(is_adult,0) AS is_adult FROM channels WHERE COALESCE(is_adult,0)=0'
          ).all();
          const updates = [];
          const summary = {};
          for (const row of (results || [])) {
            const nextCat = normalizeCategory(row.country, row.name);
            summary[nextCat] = (summary[nextCat] || 0) + 1;
            if (nextCat !== row.country) {
              updates.push({ id: row.id, country: nextCat });
            }
          }
          if (updates.length > 0) {
            const stmt = env.DB.prepare('UPDATE channels SET country=? WHERE id=?');
            const batch = updates.map(u => stmt.bind(u.country, u.id));
            for (let i = 0; i < batch.length; i += 50) {
              await env.DB.batch(batch.slice(i, i + 50));
            }
          }
          return jsonRes({ ok: true, updated: updates.length, total: (results || []).length, summary });
        } catch {
          return jsonRes({ error: 'Ошибка сортировки категорий' }, 400);
        }
      }

      if (path === '/admin/deduplicate' && req.method === 'POST') {
        try {
          const { results } = await env.DB.prepare(
            'SELECT id, name, COALESCE(is_adult,0) AS is_adult, enabled FROM channels ORDER BY enabled DESC, id ASC'
          ).all();
          const seen = new Set();
          const toDelete = [];
          for (const row of (results || [])) {
            const norm = row.is_adult + ':' + normalizeChannelName(row.name);
            if (!norm.endsWith(':') && seen.has(norm)) {
              toDelete.push(row.id);
            } else {
              seen.add(norm);
            }
          }
          if (toDelete.length > 0) {
            const stmt = env.DB.prepare('DELETE FROM channels WHERE id=?');
            const batch = toDelete.map(id => stmt.bind(id));
            for (let i = 0; i < batch.length; i += 50) {
              await env.DB.batch(batch.slice(i, i + 50));
            }
          }
          return jsonRes({ ok: true, removed: toDelete.length });
        } catch {
          return jsonRes({ error: 'Ошибка очистки дубликатов' }, 400);
        }
      }

      if (path === '/admin/import' && req.method === 'POST') {
        try {
          const body = await req.json();
          const adultFlag = body.is_adult ? 1 : 0;
          let m3uText = '';
          if (typeof body.url === 'string' && body.url.trim()) {
            if (!isValidHttpsUrl(body.url.trim())) {
              return jsonRes({ error: 'Нужна https:// ссылка на плейлист' }, 400);
            }
            const res = await fetch(body.url.trim(), { redirect: 'follow' });
            if (!res.ok) return jsonRes({ error: 'Не удалось скачать плейлист: HTTP ' + res.status }, 400);
            m3uText = await res.text();
          } else if (typeof body.text === 'string') {
            m3uText = body.text;
          }
          const items = parseM3u(m3uText, 'Общие', adultFlag === 1);
          if (items.length === 0) {
            return jsonRes({ error: 'В плейлисте не найдено ни одной https:// ссылки' }, 400);
          }

          // Deduplicate against existing URLs & normalized names in D1
          const existingRes = await env.DB.prepare(
            'SELECT name, url, COALESCE(is_adult,0) AS is_adult FROM channels'
          ).all();
          const existingUrls = new Set();
          const existingNames = new Set();
          for (const row of (existingRes.results || [])) {
            existingUrls.add(row.url);
            existingNames.add(row.is_adult + ':' + normalizeChannelName(row.name));
          }

          const uniqueNew = [];
          let skipped = 0;
          for (const item of items) {
            const nameKey = item.is_adult + ':' + normalizeChannelName(item.name);
            if (existingUrls.has(item.url) || existingNames.has(nameKey)) {
              skipped++;
              continue;
            }
            existingUrls.add(item.url);
            existingNames.add(nameKey);
            uniqueNew.push(item);
          }

          const limited = uniqueNew.slice(0, 1000);
          if (limited.length > 0) {
            const stmt = env.DB.prepare(
              'INSERT INTO channels(name, country, url, enabled, is_adult) VALUES(?, ?, ?, 1, ?) ' +
              'ON CONFLICT(url) DO NOTHING'
            );
            const batch = limited.map(c => stmt.bind(c.name, c.country, c.url, c.is_adult));
            for (let i = 0; i < batch.length; i += 50) {
              await env.DB.batch(batch.slice(i, i + 50));
            }
          }
          return jsonRes({ ok: true, imported: limited.length, skipped });
        } catch {
          return jsonRes({ error: 'Ошибка импорта M3U' }, 400);
        }
      }

      if (path === '/admin/check' && req.method === 'POST') {
        try {
          const { url } = await req.json();
          if (!isValidHttpsUrl(url)) return jsonRes({ ok: false, error: 'Invalid URL' });
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 5000);
          try {
            const r = await fetch(url, { method: 'GET', redirect: 'follow', signal: ctrl.signal });
            return jsonRes({ ok: r.ok, status: r.status });
          } finally {
            clearTimeout(timer);
          }
        } catch {
          return jsonRes({ ok: false, error: 'timeout/error' });
        }
      }
    }

    return textRes('Not found', 404);
  }
};
