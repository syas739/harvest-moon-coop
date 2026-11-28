if (new URLSearchParams(location.search).get('mode') === 'online') {
  document.body.classList.add('mode-online');
  document.querySelector('.badge').textContent = 'ONLINE · DOIS JOGADORES';
}
function status(s) {
  document.querySelector('#quality').disabled = !s.ready || s.running;
  document.querySelector('#quality').value = s.quality || 'hd';
  document.querySelector('#status').textContent = s.message;
  document.querySelector('#error').textContent = s.error;
  document.querySelector('#play').disabled = !s.ready || s.running;
  document.querySelector('#play').textContent = s.running ? 'Partida aberta' : s.ready ? 'Jogar agora  →' : 'Preparando…';
  document.querySelector('#settings').disabled = !s.ready || s.running;
  document.querySelector('#saves').disabled = !s.ready;
  onlineStatus(s);
}
document.querySelector('#quality').addEventListener('change', async event => {
  try { await window.harvest.quality(event.target.value); document.querySelector('#graphics-status').textContent = 'Qualidade salva para a próxima partida.'; }
  catch (error) { document.querySelector('#graphics-status').textContent = error.message; }
});
document.querySelector('#online-saves').addEventListener('click', () => window.harvest.onlineSaves());
const $ = id => document.getElementById(id);
const net = { servers: [], scannedAt: 0, sel: null, favorites: [], mine: [], code: '', version: '', tab: 't-list', scanning: false, lastMsg: '' };
const ago = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
  return h ? `${h}h ${String(m).padStart(2, '0')}min` : m ? `${m}min ${String(x).padStart(2, '0')}s` : `${x}s`; };
const cell = (text, cls) => { const td = document.createElement('td'); if (cls) td.className = cls; td.textContent = text; return td; };
function shown() {
  const live = net.servers.map(s => ({ ...s, online: true }));
  if (net.tab !== 't-fav') return live;
  return net.favorites.map(ip => live.find(s => s.ip === ip) || { ip, name: ip, online: false, port: 7845 });
}
function render() {
  const list = shown(), rows = $('rows'), age = (Date.now() - net.scannedAt) / 1000, running = document.body.dataset.running === '1';
  // rows are kept while the list is the same, so a click/double click lands on the same element
  const key = net.tab + '|' + list.map(s => s.ip + (s.online ? '+' : '-')).join(',') + '|' + net.mine.join(',');
  if (rows.dataset.key !== key) {
    rows.dataset.key = key; rows.replaceChildren();
    for (const s of list) {
      const tr = document.createElement('tr'); tr.dataset.ip = s.ip; tr.tabIndex = 0;
      const name = cell(''); const t = document.createElement('span'); name.append(t);
      if (net.mine.includes(s.ip)) { const y = document.createElement('span'); y.className = 'acc'; y.textContent = ' (você)'; name.append(y); }
      tr.append(name);
      if (s.online) tr.append(cell('', 'n'), cell('', 'n'), cell(''), cell('', 'n'));
      else { const td = cell('sem resposta — dá para tentar entrar mesmo assim', 'dim'); td.colSpan = 4; tr.append(td); }
      rows.append(tr);
    }
    if (!list.length) { const tr = document.createElement('tr'); tr.className = 'empty'; const td = cell(''); td.colSpan = 5; tr.append(td); rows.append(tr); }
  }
  if (!list.length) rows.querySelector('td').textContent = net.tab === 't-fav' ? 'Nenhum favorito ainda. Selecione um servidor e clique em "Adicionar aos favoritos", ou salve um IP em "Entrar por IP…".'
      : net.scanning && !net.scannedAt ? 'Procurando…' : 'Nenhum servidor na VPN agora. Peça para o anfitrião clicar em "Criar servidor", ou use "Entrar por IP…".';
  list.forEach((s, i) => {
    const tr = rows.children[i];
    tr.className = 'row' + (s.ip === net.sel ? ' on' : '') + (s.online ? '' : ' off');
    tr.cells[0].firstChild.textContent = s.name;
    if (s.online) {
      const bad = net.code && s.code && s.code !== net.code;
      tr.cells[1].textContent = `${s.players} / ${s.max}`; tr.cells[2].textContent = `${s.ping} ms`;
      tr.cells[3].textContent = bad ? `${s.version} ≠` : s.version; tr.cells[3].className = bad ? 'warn' : '';
      tr.cells[4].textContent = ago(s.uptime + age);
    }
  });
  const s = list.find(x => x.ip === net.sel);
  const det = $('det'); det.replaceChildren();
  const kv = s ? [['Nome', s.name], ['Endereço', `${s.ip}:${s.port}`]].concat(s.online ? [['Aberto há', ago(s.uptime + age)], ['Versão', `${s.version} · código ${s.code || '?'}`],
    ['Compatível', !net.code || !s.code ? '?' : s.code === net.code ? 'Sim' : 'Não — atualizem para o mesmo pacote']] : [['Situação', 'não respondeu à busca']]) : [['Nenhum selecionado', '']];
  for (const [k, v] of kv) { const a = document.createElement('span'); a.textContent = k; if (!s) { a.className = 'none'; det.append(a); continue; } const b = document.createElement('span'); b.textContent = v; det.append(a, b); }
  const ply = $('ply'); ply.replaceChildren();
  if (s && s.online) for (let i = 0; i < s.max; i++) {
    const d = document.createElement('div'), a = document.createElement('span'), b = document.createElement('span');
    a.textContent = i === 0 ? 'Fazendeiro 1' : i < s.players ? 'Fazendeiro 2' : 'vaga livre'; b.textContent = i === 0 ? 'anfitrião' : i < s.players ? 'convidado' : '';
    if (i >= s.players) a.className = 'dim';
    d.append(a, b); ply.append(d);
  }
  const full = s && s.online && s.players >= s.max, own = s && net.mine.includes(s.ip), bad = s && s.online && net.code && s.code && s.code !== net.code;
  $('join').disabled = !s || full || own || bad || running || !document.body.dataset.ready;
  $('join').textContent = full ? 'Cheio' : own ? 'É o seu servidor' : bad ? 'Versão diferente' : 'Entrar';
  $('fav').disabled = !s;
  $('fav').textContent = s && net.favorites.includes(s.ip) ? 'Remover dos favoritos' : 'Adicionar aos favoritos';
  if (!net.scanning) $('st').textContent = net.lastMsg;
}
async function scan() {
  if (net.scanning) return;
  net.scanning = true; $('st').textContent = 'Atualizando…';
  try {
    const p = await window.harvest.prefs().catch(() => ({}));
    const extra = [...new Set([...(net.favorites || []), p.address].filter(Boolean))];
    net.servers = await window.harvest.scan(extra);
    net.scannedAt = Date.now();
    net.lastMsg = `${net.servers.length} servidor(es) na rede · atualizado às ${new Date().toLocaleTimeString('pt-BR')}`;
  } catch (error) { net.lastMsg = 'Não deu para procurar: ' + error.message; }
  net.scanning = false; render();
}
function tab(id) {
  net.tab = id;
  for (const t of ['t-list', 't-fav', 't-create', 't-help']) $(t).setAttribute('aria-selected', String(t === id));
  $('p-list').classList.toggle('hide', id !== 't-list' && id !== 't-fav');
  $('p-create').classList.toggle('hide', id !== 't-create');
  $('p-help').classList.toggle('hide', id !== 't-help');
  render();
}
for (const t of ['t-list', 't-fav', 't-create', 't-help']) $(t).addEventListener('click', () => tab(t));
$('rows').addEventListener('click', e => { const r = e.target.closest('tr.row'); if (r) { net.sel = r.dataset.ip; render(); } });
$('rows').addEventListener('dblclick', e => { if (e.target.closest('tr.row')) $('join').click(); });
$('rows').addEventListener('keydown', e => { const r = e.target.closest('tr.row'); if (r && e.key === 'Enter') { net.sel = r.dataset.ip; $('join').click(); } });
$('refresh').addEventListener('click', scan);
async function setFavorites(list) { net.favorites = await window.harvest.favorites(list); render(); }
$('fav').addEventListener('click', () => { const ip = net.sel; if (ip) setFavorites(net.favorites.includes(ip) ? net.favorites.filter(x => x !== ip) : [...net.favorites, ip]); });
$('by-ip').addEventListener('click', () => { $('ip-row').classList.toggle('hide'); if (!$('ip-row').classList.contains('hide')) $('host-address').focus(); });
$('fav-ip').addEventListener('click', () => { const ip = $('host-address').value.trim(); if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip) && !net.favorites.includes(ip)) setFavorites([...net.favorites, ip]); });
async function go(options) {
  $('network-error').textContent = '';
  try { await window.harvest.online(options); } catch (error) { $('network-error').textContent = error.message; }
}
$('join').addEventListener('click', () => { const s = shown().find(x => x.ip === net.sel); if (s && !$('join').disabled) go({ role: 'join', address: s.ip, port: Number(s.port) || 7845 }); });
$('join-ip').addEventListener('click', () => go({ role: 'join', address: $('host-address').value, port: Number($('host-port').value) }));
$('host').addEventListener('click', () => go({ role: 'host', name: $('c-name').value, port: Number($('c-port').value) }));
$('stop').addEventListener('click', () => window.harvest.stop());
$('ping').addEventListener('click', async () => {
  const out = $('ping-result'), btn = $('ping');
  btn.disabled = true; out.className = ''; out.textContent = 'Testando…';
  try { const r = await window.harvest.ping($('host-address').value); out.textContent = r.message; out.className = r.ok ? 'ok' : 'warn'; }
  catch (error) { out.textContent = error.message; out.className = 'warn'; }
  btn.disabled = false;
});
function log(text) {
  if (!text || text === net.lastLog) return;
  net.lastLog = text;
  const d = document.createElement('div'); d.textContent = `[${new Date().toLocaleTimeString('pt-BR')}] ${text}`;
  $('log').append(d); $('log').scrollTop = 1e9;
}
function onlineStatus(s) {
  document.body.dataset.running = s.running ? '1' : '';
  document.body.dataset.ready = s.ready ? '1' : '';
  const hosting = !!(s.running && s.server);
  $('host').disabled = !s.ready || s.running;
  $('stop').disabled = !s.running;
  $('join-ip').disabled = !s.ready || s.running;
  $('c-name').disabled = $('c-port').disabled = s.running;
  $('cst').textContent = hosting ? `Servidor "${s.server.name}" aberto · ${s.server.players} / 2 jogadores` : s.running ? 'Partida em andamento.' : 'Servidor fechado.';
  if (hosting && s.server.players !== net.lastPlayers) log(s.server.players > 1 ? 'Seu amigo entrou no servidor.' : net.lastPlayers > 1 ? 'Seu amigo saiu. O servidor continua aberto.' : 'Esperando jogador…');
  net.lastPlayers = hosting ? s.server.players : 0;
  log(s.error || s.message);
  render();
}
window.harvest.addresses().then(addresses => {
  const vpn = addresses.filter(address => address.vpn), el = $('addresses');
  net.mine = addresses.map(a => a.address);
  if (vpn.length) {
    el.replaceChildren(); const b = document.createElement('b'); b.className = 'acc'; b.textContent = vpn[0].address; el.append(b);
    const copy = $('copy-ip'); copy.hidden = false;
    copy.addEventListener('click', async () => { await window.harvest.copy(vpn[0].address); copy.textContent = 'Copiado ✓'; setTimeout(() => copy.textContent = 'Copiar', 2000); });
  } else { el.textContent = 'Radmin VPN não encontrado — ligue ele e reabra esta tela.'; el.className = 'warn'; }
  render();
});
window.harvest.engineInfo().then(info => { net.code = info.code; net.version = info.version; $('engine').textContent = `Coop ${info.version} · código ${info.code}`; render(); })
  .catch(() => { $('engine').textContent = 'arquivos do modo online não encontrados'; });
window.harvest.prefs().then(p => {
  if (p.address) $('host-address').value = p.address;
  if (p.port) { $('host-port').value = p.port; $('c-port').value = p.port; }
  $('c-name').value = p.serverName || '';
  net.favorites = Array.isArray(p.favorites) ? p.favorites : [];
}).finally(scan);
setInterval(() => { if ((net.tab === 't-list' || net.tab === 't-fav') && !document.hidden) scan(); }, 6000);
setInterval(() => { if (net.scannedAt) render(); }, 1000);
window.harvest.onStatus(status);
window.harvest.state().then(status);
for (const [id, action] of [['play','play'],['settings','settings'],['saves','saves'],['licenses','licenses']]) {
  document.getElementById(id).addEventListener('click', async () => {
    try { await window.harvest[action](); } catch (error) { document.querySelector('#error').textContent = error.message; }
  });
}
