const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');
const { execFile } = require('node:child_process');
const { PRESETS, readQuality } = require('./graphics');

function connectionOptions(input) {
  if (!input || !['host', 'join'].includes(input.role)) throw new Error('Escolha criar ou entrar em uma partida.');
  const port = Number(input.port || 7845);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('A porta deve estar entre 1024 e 65535.');
  const address = String(input.address || '').trim();
  if (input.role === 'join' && (!address || address.length > 200 || !/^[a-zA-Z0-9.:[\]-]+$/.test(address))) throw new Error('Informe somente o IP ou nome do PC anfitrião, sem http://.');
  return { role: input.role, port, address };
}
async function onlineCommand(resources, profile, input, packaged) {
  const options = connectionOptions(input);
  const root = path.join(resources, packaged ? 'coop' : 'vendor/refarmed');
  const manifest = JSON.parse(await fs.readFile(path.join(root, 'manifest.json'), 'utf8'));
  for (const [file, expected] of Object.entries(manifest.files)) {
    const actual = crypto.createHash('sha256').update(await fs.readFile(path.join(root, file))).digest('hex');
    if (actual !== expected) throw new Error('Arquivo do modo online inválido: ' + file);
  }
  const saves = path.join(profile, 'online', options.role === 'host' ? 'anfitriao' : 'convidado');
  await fs.mkdir(saves, { recursive: true });
  // A one-time copy of an existing offline card; never edit the source card.
  if (options.role === 'host') {
    const dest = path.join(saves, 'card1.mcd');
    try {
      await fs.access(dest);
    } catch {
      const original = path.join(profile, 'motor/memcards');
      let names = [];
      try { names = await fs.readdir(original); } catch {}
      const card = names.find(name => /Harvest Moon.*_1\.mcd$/i.test(name));
      if (card) await fs.copyFile(path.join(original, card), dest, require('node:fs').constants.COPYFILE_EXCL);
    }
  }
  const quality = await readQuality(profile);
  const args = ['--p2', '--split', '--fullscreen', '--renderer', quality === 'hd' ? 'vulkan' : 'cpu', '--upscale', String(PRESETS[quality]), '--savedir', saves, '--log', '2', '--logfile', path.join(profile, 'online', options.role + '.log')];
  if (options.role === 'host') {
    args.push('--host', String(options.port));
    // a recording of each session (both farmers' buttons): replayed, it shows a bug exactly as it was
    const rec = path.join(profile, 'online', 'gravacoes');
    await fs.mkdir(rec, { recursive: true });
    const old = (await fs.readdir(rec)).filter(n => /^sessao-.*\.txt$/.test(n)).sort();
    for (const name of old.slice(0, Math.max(0, old.length - 5))) {
      await fs.rm(path.join(rec, name), { force: true });
      await fs.rm(path.join(rec, name.replace(/\.txt$/, '.txt_card1.mcd')), { force: true });
    }
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
    args.push('--record', path.join(rec, `sessao-${stamp}.txt`));
  }
  else {
    const host = options.address.includes(':') && !options.address.startsWith('[') ? `[${options.address}]` : options.address;
    args.push('--join', `${host}:${options.port}`);
  }
  args.push(path.join(resources, 'assets/HarvestMoon.cue'));
  return { executable: path.join(root, 'HarvestMoonBTN.exe'), args, cwd: saves, role: options.role };
}
async function engineInfo(resources, packaged) {
  const root = path.join(resources, packaged ? 'coop' : 'vendor/refarmed');
  const manifest = JSON.parse(await fs.readFile(path.join(root, 'manifest.json'), 'utf8'));
  return { version: manifest.netplayBuild || '?', code: String(manifest.files['HarvestMoonBTN.exe'] || '').slice(0, 8) };
}
// Is the host's PC reachable on the VPN? A ping, not a connection to the game's port: the game takes
// the first connection as the friend, so a test there would end the host's wait.
function pingHost(address) {
  return new Promise(resolve => {
    if (!address || address.length > 200 || !/^[a-zA-Z0-9.:-]+$/.test(address)) return resolve({ ok: false, message: 'Digite o IP do anfitrião primeiro (só números e pontos, ex.: 26.0.0.10).' });
    execFile('ping', ['-n', '2', '-w', '1500', address], { windowsHide: true, timeout: 8000 }, (error, stdout) => {
      const text = String(stdout || '');
      const ms = /(?:tempo|time)[=<]\s*(\d+)\s*ms/i.exec(text);
      if (!error && /TTL=/i.test(text)) resolve({ ok: true, message: `O PC do anfitrião respondeu pela VPN${ms ? ` (${ms[1]} ms)` : ''}. Se a partida dele estiver aberta, pode entrar.` });
      else resolve({ ok: false, message: 'O PC do anfitrião não respondeu. Confira se os dois estão com o Radmin VPN ligado e na mesma rede, e se o IP está certo. (Às vezes o firewall do Windows bloqueia o teste mesmo com tudo certo.)' });
    });
  });
}
async function readPrefs(profile) {
  try { return JSON.parse(await fs.readFile(path.join(profile, 'online', 'ultima-conexao.json'), 'utf8')); } catch { return {}; }
}
async function savePrefs(profile, input) {
  const prefs = { address: String(input.address || '').trim().slice(0, 200), port: Number(input.port) || 7845,
    serverName: String(input.serverName || '').slice(0, 32), favorites: Array.isArray(input.favorites) ? input.favorites.slice(0, 20) : [] };
  await fs.mkdir(path.join(profile, 'online'), { recursive: true });
  await fs.writeFile(path.join(profile, 'online', 'ultima-conexao.json'), JSON.stringify(prefs, null, 2));
}
function localAddresses() {
  return Object.entries(os.networkInterfaces()).flatMap(([name, entries]) => (entries || [])
    .filter(entry => entry.family === 'IPv4' && !entry.internal)
    .map(entry => ({ name, address: entry.address, vpn: /radmin|zerotier|tailscale|hamachi/i.test(name) })));
}
module.exports = { connectionOptions, onlineCommand, localAddresses, engineInfo, pingHost, readPrefs, savePrefs };
