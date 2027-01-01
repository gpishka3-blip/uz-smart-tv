const jsonRes = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });

const textRes = (body, status = 200, type = 'text/plain; charset=utf-8') =>
  new Response(body, {
    status,
    headers: {
      'Content-Type': type,
      'Cache-Control': 'no-store'
    }
  });

function isAuthorized(req, env) {
  return Boolean(env.ADMIN_TOKEN) && req.headers.get('Authorization') === 'Bearer ' + env.ADMIN_TOKEN;
}

function isValidField(v, max = 500) {
  return typeof v === 'string' && v.trim().length > 0 && v.length <= max && !/[\r\n"]/.test(v);
}

function isValidHttpsUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && url.length < 2000 && !/[\r\n"]/.test(url);
  } catch {
    return false;
  }
}

function parseM3u(text, fallbackCountry = 'Общие') {
  const lines = String(text || '').split(/\r?\n/);
  const out = [];
  let name = null;
  let country = fallbackCountry;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF:')) {
      const comma = line.lastIndexOf(',');
      name = comma >= 0 ? line.slice(comma + 1).trim() : null;
      const g = line.match(/group-title="([^"]*)"/i);
      country = g && g[1].trim() ? g[1].trim() : fallbackCountry;
    } else if (line.startsWith('https://') && name) {
      const cleanName = name.replace(/[\r\n"]/g, '').trim();
      const cleanCountry = country.replace(/[\r\n"]/g, '').trim() || fallbackCountry;
      if (cleanName && isValidHttpsUrl(line)) {
        out.push({ name: cleanName.slice(0, 120), country: cleanCountry.slice(0, 80), url: line });
      }
      name = null;
      country = fallbackCountry;
    }
  }
  return out;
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
    margin:0; padding:12px 12px 48px; background:var(--bg); color:var(--text);
    font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif; font-size:14px;
  }
  .wrap { max-width:640px; margin:0 auto; display:flex; flex-direction:column; gap:12px; }
  .header {
    display:flex; align-items:center; justify-content:space-between; gap:8px;
    padding:10px 12px; background:var(--card); border:1px solid var(--border); border-radius:14px;
  }
  .brand { display:flex; align-items:center; gap:10px; font-weight:700; font-size:16px; }
  .badge {
    width:30px; height:30px; border-radius:8px; background:var(--accent); color:var(--bg);
    display:flex; align-items:center; justify-content:center; font-size:12px; font-weight:800;
  }
  .card {
    background:var(--card); border:1px solid var(--border); border-radius:14px; padding:12px;
    display:flex; flex-direction:column; gap:10px;
  }
  .row { display:flex; gap:8px; flex-wrap:wrap; align-items:center; }
  .stats { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; }
  .stat {
    background:var(--surface); border:1px solid var(--border); border-radius:10px;
    padding:8px; text-align:center;
  }
  .stat b { display:block; font-size:18px; color:var(--accent); }
  .stat span { font-size:11px; color:var(--muted); }
  input, textarea, select {
    width:100%; background:var(--surface); color:var(--text); border:1px solid var(--border);
    border-radius:10px; padding:10px 12px; font-size:14px; outline:none;
  }
  input:focus, textarea:focus { border-color:var(--accent); }
  textarea { font-family:monospace; font-size:12px; min-height:92px; resize:vertical; }
  button {
    border:1px solid var(--border); background:var(--surface); color:var(--text);
    border-radius:10px; padding:9px 13px; font-size:13px; font-weight:600; cursor:pointer;
  }
  button.primary { background:var(--accent); color:#04101a; border-color:transparent; }
  button.ok { background:rgba(16,185,129,.16); color:#6ee7b7; border-color:rgba(16,185,129,.45); }
  button.danger { background:rgba(244,63,94,.14); color:#fda4af; border-color:rgba(244,63,94,.4); }
  button.small { padding:6px 10px; font-size:12px; border-radius:8px; }
  .tabs { display:grid; grid-template-columns:repeat(3,1fr); gap:6px; }
  .tabs button.active { background:rgba(56,189,248,.18); color:#7dd3fc; border-color:var(--accent); }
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
  .msg {
    padding:8px 10px; border-radius:10px; font-size:12px; display:none;
    border:1px solid var(--border); background:var(--surface);
  }
  .msg.show { display:block; }
  .msg.ok { border-color:rgba(16,185,129,.5); color:#6ee7b7; }
  .msg.err { border-color:rgba(244,63,94,.5); color:#fda4af; }
  .hidden { display:none !important; }
  .muted { color:var(--muted); font-size:12px; }
</style>
</head>
<body>
<div class="wrap">
  <div class="header">
    <div class="brand"><div class="badge">TV</div><div>UZ SMART TV · Админка</div></div>
    <button id="logoutBtn" class="small hidden" type="button">Выйти</button>
  </div>

  <!-- Login Card -->
  <div id="loginCard" class="card">
    <div style="font-weight:700;">Вход по ADMIN_TOKEN</div>
    <input id="tokenInput" type="password" placeholder="Вставь ADMIN_TOKEN">
    <button id="loginBtn" class="primary" type="button">Войти</button>
    <div id="loginMsg" class="msg"></div>
  </div>

  <!-- App Panel -->
  <div id="appPanel" class="hidden" style="display:flex;flex-direction:column;gap:12px;">
    <div class="stats">
      <div class="stat"><b id="stTotal">0</b><span>Всего</span></div>
      <div class="stat"><b id="stOn" style="color:var(--ok)">0</b><span>Активны</span></div>
      <div class="stat"><b id="stOff" style="color:var(--warn)">0</b><span>Выключены</span></div>
    </div>

    <div class="tabs">
      <button type="button" class="active" data-tab="list">Каналы</button>
      <button type="button" data-tab="add">+ Канал</button>
      <button type="button" data-tab="import">Импорт M3U</button>
    </div>

    <div id="globalMsg" class="msg"></div>

    <!-- Tab: List -->
    <div id="tabList" class="card">
      <div class="row">
        <input id="searchInput" style="flex:1;min-width:160px;" type="text" placeholder="Поиск канала или страны...">
        <select id="filterSelect" style="width:auto;min-width:118px;">
          <option value="all">Все</option>
          <option value="on">Включены</option>
          <option value="off">Выключены</option>
        </select>
        <button id="reloadBtn" class="small" type="button">↻</button>
      </div>
      <div id="channelList" style="display:flex;flex-direction:column;gap:8px;"></div>
    </div>

    <!-- Tab: Add Single -->
    <div id="tabAdd" class="card hidden">
      <div style="font-weight:700;">Добавить канал</div>
      <input id="addName" type="text" placeholder="Название (например: Кино ТВ)">
      <input id="addCountry" type="text" placeholder="Страна / категория (например: Россия)">
      <input id="addUrl" type="url" placeholder="https://.../playlist.m3u8">
      <button id="addSaveBtn" class="primary" type="button">Сохранить канал</button>
    </div>

    <!-- Tab: Bulk Import -->
    <div id="tabImport" class="card hidden">
      <div style="font-weight:700;">Массовый импорт M3U</div>
      <div class="muted">Вставь HTTPS-ссылку на плейлист или текст #EXTM3U ниже. Добавятся только https:// потоки.</div>
      <input id="impUrl" type="url" placeholder="https://example.com/playlist.m3u">
      <button id="impUrlBtn" type="button">Загрузить по ссылке</button>
      <textarea id="impText" placeholder="#EXTM3U&#10;#EXTINF:-1 group-title=&quot;Россия&quot;,Канал&#10;https://.../index.m3u8"></textarea>
      <button id="impTextBtn" class="primary" type="button">Импортировать текст</button>
    </div>
  </div>
</div>

<script>
const LS_TOKEN = 'uz_smart_tv_admin_token';
let token = '';
let allChannels = [];

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function showMsg(elId, text, type = 'ok') {
  const el = $(elId);
  el.textContent = text;
  el.className = 'msg show ' + type;
  if (elId === 'globalMsg') {
    clearTimeout(window._msgT);
    window._msgT = setTimeout(() => el.classList.remove('show'), 3500);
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
    await loadChannels();
    try { localStorage.setItem(LS_TOKEN, token); } catch {}
    $('loginCard').classList.add('hidden');
    $('appPanel').classList.remove('hidden');
    $('logoutBtn').classList.remove('hidden');
    $('loginMsg').classList.remove('show');
  } catch (e) {
    if (e.message !== 'Unauthorized') showMsg('loginMsg', e.message, 'err');
  }
}

async function loadChannels() {
  const data = await api('/admin/channels');
  allChannels = Array.isArray(data.channels) ? data.channels : [];
  renderList();
}

function renderList() {
  const total = allChannels.length;
  const onCount = allChannels.filter(c => c.enabled === 1).length;
  $('stTotal').textContent = total;
  $('stOn').textContent = onCount;
  $('stOff').textContent = total - onCount;

  const q = $('searchInput').value.trim().toLowerCase();
  const f = $('filterSelect').value;
  const shown = allChannels.filter(c => {
    if (f === 'on' && c.enabled !== 1) return false;
    if (f === 'off' && c.enabled === 1) return false;
    if (q && !c.name.toLowerCase().includes(q) && !c.country.toLowerCase().includes(q)) return false;
    return true;
  });

  const box = $('channelList');
  if (shown.length === 0) {
    box.innerHTML = '<div class="muted" style="text-align:center;padding:18px;">Каналы не найдены</div>';
    return;
  }

  box.innerHTML = shown.map(c => {
    const on = c.enabled === 1;
    return \`<div class="ch-item \${on ? '' : 'off'}" data-id="\${c.id}">
      <div class="ch-top">
        <div style="min-width:0;flex:1;">
          <div class="ch-name">\${esc(c.name)}</div>
          <div class="ch-meta">\${esc(c.country)} · \${esc(c.url)}</div>
        </div>
        <span class="pill \${on ? 'on' : ''}">\${on ? 'В эфире' : 'Выкл'}</span>
      </div>
      <div class="row">
        <button class="small \${on ? '' : 'ok'}" type="button" data-act="toggle" data-id="\${c.id}" data-next="\${on ? 0 : 1}">\${on ? 'Выключить' : 'Включить'}</button>
        <button class="small" type="button" data-act="check" data-id="\${c.id}" data-url="\${esc(c.url)}">Проверить</button>
        <button class="small danger" type="button" data-act="del" data-id="\${c.id}">Удалить</button>
        <span class="muted" id="chk-\${c.id}"></span>
      </div>
    </div>\`;
  }).join('');
}

$('channelList').addEventListener('click', async (e) => {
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
    } else if (act === 'del') {
      if (!confirm('Удалить этот канал из базы?')) return;
      await api('/admin/channels/' + id, { method: 'DELETE' });
      allChannels = allChannels.filter(x => x.id !== id);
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
});

$('loginBtn').onclick = () => login($('tokenInput').value);
$('logoutBtn').onclick = () => logout();
$('reloadBtn').onclick = () => loadChannels().then(() => showMsg('globalMsg', 'Список обновлён', 'ok')).catch(e => showMsg('globalMsg', e.message, 'err'));
$('searchInput').oninput = renderList;
$('filterSelect').onchange = renderList;

document.querySelectorAll('.tabs button').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('.tabs button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const t = btn.dataset.tab;
    $('tabList').classList.toggle('hidden', t !== 'list');
    $('tabAdd').classList.toggle('hidden', t !== 'add');
    $('tabImport').classList.toggle('hidden', t !== 'import');
  };
});

$('addSaveBtn').onclick = async () => {
  try {
    const name = $('addName').value.trim();
    const country = $('addCountry').value.trim() || 'Общие';
    const url = $('addUrl').value.trim();
    await api('/admin/channels', { method: 'POST', body: JSON.stringify({ name, country, url }) });
    $('addName').value = '';
    $('addUrl').value = '';
    await loadChannels();
    showMsg('globalMsg', 'Канал добавлен: ' + name, 'ok');
  } catch (e) {
    showMsg('globalMsg', e.message, 'err');
  }
};

$('impUrlBtn').onclick = async () => {
  try {
    const url = $('impUrl').value.trim();
    const r = await api('/admin/import', { method: 'POST', body: JSON.stringify({ url }) });
    await loadChannels();
    showMsg('globalMsg', 'Импортировано каналов: ' + r.imported, 'ok');
  } catch (e) {
    showMsg('globalMsg', e.message, 'err');
  }
};

$('impTextBtn').onclick = async () => {
  try {
    const text = $('impText').value;
    const r = await api('/admin/import', { method: 'POST', body: JSON.stringify({ text }) });
    $('impText').value = '';
    await loadChannels();
    showMsg('globalMsg', 'Импортировано каналов: ' + r.imported, 'ok');
  } catch (e) {
    showMsg('globalMsg', e.message, 'err');
  }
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
      return textRes('UZ SMART TV Worker 2.0.0');
    }

    if (path === '/playlist.m3u' && req.method === 'GET') {
      const { results } = await env.DB.prepare(
        'SELECT name, country, url FROM channels WHERE enabled=1 ORDER BY country, name, id'
      ).all();
      const body = '#EXTM3U\n' +
        results.map(c => `#EXTINF:-1 group-title="${c.country}",${c.name}\n${c.url}`).join('\n') +
        '\n';
      return textRes(body, 200, 'audio/x-mpegurl; charset=utf-8');
    }

    if (path === '/admin' && req.method === 'GET') {
      return textRes(ADMIN_HTML, 200, 'text/html; charset=utf-8');
    }

    if (path.startsWith('/admin/')) {
      if (!isAuthorized(req, env)) {
        return jsonRes({ error: 'Unauthorized' }, 401);
      }

      if (path === '/admin/channels' && req.method === 'GET') {
        const { results } = await env.DB.prepare(
          'SELECT id, name, country, url, enabled FROM channels ORDER BY enabled DESC, country, name, id'
        ).all();
        return jsonRes({ channels: results });
      }

      if (path === '/admin/channels' && req.method === 'POST') {
        try {
          const { name, country, url } = await req.json();
          if (!isValidField(name, 120) || !isValidField(country, 80) || !isValidHttpsUrl(url)) {
            return jsonRes({ error: 'Заполни название, страну и корректную https:// ссылку' }, 400);
          }
          await env.DB.prepare(
            'INSERT INTO channels(name, country, url, enabled) VALUES(?, ?, ?, 1) ' +
            'ON CONFLICT(url) DO UPDATE SET name=excluded.name, country=excluded.country, enabled=1'
          ).bind(name.trim(), country.trim(), url.trim()).run();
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
            const { enabled } = await req.json();
            const val = enabled ? 1 : 0;
            await env.DB.prepare('UPDATE channels SET enabled=? WHERE id=?').bind(val, id).run();
            return jsonRes({ ok: true, enabled: val });
          } catch {
            return jsonRes({ error: 'Ошибка обновления' }, 400);
          }
        }
        if (req.method === 'DELETE') {
          await env.DB.prepare('DELETE FROM channels WHERE id=?').bind(id).run();
          return jsonRes({ ok: true });
        }
      }

      if (path === '/admin/import' && req.method === 'POST') {
        try {
          const body = await req.json();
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
          const items = parseM3u(m3uText);
          if (items.length === 0) {
            return jsonRes({ error: 'В плейлисте не найдено ни одной https:// ссылки' }, 400);
          }
          const limited = items.slice(0, 300);
          const stmt = env.DB.prepare(
            'INSERT INTO channels(name, country, url, enabled) VALUES(?, ?, ?, 1) ' +
            'ON CONFLICT(url) DO UPDATE SET name=excluded.name, country=excluded.country, enabled=1'
          );
          const batch = limited.map(c => stmt.bind(c.name, c.country, c.url));
          for (let i = 0; i < batch.length; i += 50) {
            await env.DB.batch(batch.slice(i, i + 50));
          }
          return jsonRes({ ok: true, imported: limited.length });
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
