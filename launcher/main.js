const { app, BrowserWindow, ipcMain, shell, session } = require('electron');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { migrateControls } = require('./controls');
const { onlineCommand, localAddresses, engineInfo, pingHost, readPrefs, savePrefs } = require('./online');
const { readQuality, applyQuality, requirePreset } = require('./graphics');
const lan = require('./lan');

const resources = app.isPackaged ? process.resourcesPath : __dirname;
const sourceEngine = path.join(resources, app.isPackaged ? 'engine' : 'vendor/duckstation');
const profile = process.env.HARVEST_DATA_DIR ? path.resolve(process.env.HARVEST_DATA_DIR) : path.join(app.getPath('appData'), 'HarvestMoonOffline');
app.setPath('userData', path.join(profile, 'launcher'));
app.setPath('sessionData', path.join(profile, 'launcher'));
const engineProfile = path.join(profile, 'motor');
const nativeName = 'duckstation-qt-x64-ReleaseLTCG.exe';
const directPlay = !process.argv.includes('--menu') && !process.argv.includes('--online');
let win, child, preparing = null;
let state = { ready: false, running: false, error: '', message: 'Verificando arquivos locais…' };

function send(patch) {
  state = { ...state, ...patch };
  if (win && !win.isDestroyed()) win.webContents.send('harvest:status', state);
}
async function hash(file, algorithm) {
  const digest = crypto.createHash(algorithm);
  for await (const block of fs.createReadStream(file)) digest.update(block);
  return digest.digest('hex');
}
function config() {
  return `[Main]\nSetupWizardIncomplete = false\nLanguage = pt-BR\nConfirmPowerOff = true\nSaveStateOnExit = true\nPauseOnFocusLoss = false\nEnableDiscordPresence = false\n\n[AutoUpdater]\nCheckAtStartup = false\n\n[Cheevos]\nEnabled = false\n\n[BIOS]\nSearchDirectory = bios\nPathNTSCU = SCPH1001.BIN\nPatchFastBoot = true\n\n[GPU]\nRenderer = Software\nResolutionScale = 1\n\n[InputSources]\nSDL = true\n\n[Controller1]\nType = Digital\nUp = Keyboard/Up\nDown = Keyboard/Down\nLeft = Keyboard/Left\nRight = Keyboard/Right\nCross = Keyboard/X\nCircle = Keyboard/D\nSquare = Keyboard/A\nTriangle = Keyboard/W\nL1 = Keyboard/Q\nR1 = Keyboard/E\nL2 = Keyboard/1\nR2 = Keyboard/3\nStart = Keyboard/Return\nSelect = Keyboard/Backspace\n\n[Controller2]\nType = None\n\n[MemoryCards]\nCard1Type = PerGameTitle\nCard2Type = None\n\n[Hotkeys]\nToggleFullscreen = Keyboard/F11\n\n[Logging]\nLogLevel = Info\nLogToFile = true\n`;
}
async function prepare() {
  if (preparing) return preparing;
  preparing = (async () => {
    const manifest = JSON.parse(await fsp.readFile(path.join(resources, 'assets/manifest.json'), 'utf8'));
    for (const [name, expected] of Object.entries(manifest.files)) {
      if (await hash(path.join(resources, 'assets', name), 'sha256') !== expected) throw new Error(`Arquivo inválido ou incompleto: ${name}. Reinstale o pacote.`);
    }
    await fsp.mkdir(engineProfile, { recursive: true });
    const marker = path.join(engineProfile, 'package-version.txt');
    let current = '';
    try { current = await fsp.readFile(marker, 'utf8'); } catch {}
    if (current !== manifest.enginePackageSHA256 || !fs.existsSync(path.join(engineProfile, nativeName))) {
      send({ message: 'Preparando o motor local no primeiro acesso…' });
      await fsp.cp(sourceEngine, engineProfile, { recursive: true });
      await fsp.writeFile(marker, manifest.enginePackageSHA256);
    }
    if (await hash(path.join(engineProfile, nativeName), 'sha256') !== manifest.engineExecutableSHA256) throw new Error('O executável do motor não passou na verificação.');
    await fsp.mkdir(path.join(engineProfile, 'bios'), { recursive: true });
    await fsp.copyFile(path.join(resources, 'assets/SCPH1001.BIN'), path.join(engineProfile, 'bios/SCPH1001.BIN'));
    await fsp.writeFile(path.join(engineProfile, 'portable.txt'), '');
    const settings = path.join(engineProfile, 'settings.ini');
    if (!fs.existsSync(settings)) await fsp.writeFile(settings, config());
    const previousSettings = await fsp.readFile(settings, 'utf8');
    const fixedSettings = migrateControls(previousSettings);
    if (fixedSettings !== previousSettings) {
      try { await fsp.writeFile(path.join(engineProfile, 'settings.before-controls-v2.ini'), previousSettings, { flag: 'wx' }); } catch (error) { if (error.code !== 'EEXIST') throw error; }
      await fsp.writeFile(settings, fixedSettings);
    }
    await fsp.writeFile(path.join(profile, 'LEIA-ME-SAVES.txt'), 'Seus memory cards ficam em motor\\memcards e os save states em motor\\savestates. Faça backup desta pasta. Não apague esses arquivos ao reinstalar.\r\n');
    const quality = await applyQuality(profile, settings, await readQuality(profile));
    send({ ready: true, quality, message: 'Arquivos verificados. Escolha como jogar.' });
  })().catch(error => { send({ error: error.message, ready: false, message: 'Não foi possível preparar a partida.' }); throw error; });
  return preparing;
}
async function launch(mode) {
  await prepare();
  if (child) return;
  const args = mode === 'settings' ? [] : ['-batch', '-fastboot', process.argv.includes('--test-windowed') ? '-nofullscreen' : '-fullscreen', '--', path.join(resources, 'assets/HarvestMoon.cue')];
  startNative(path.join(engineProfile, nativeName), args, engineProfile, mode === 'settings' ? 'Configurações do motor abertas.' : 'Jogo aberto em uma janela nativa. F11 alterna a tela cheia.');
}
// The host's game writes the co-op events to its log: the friend in or out -> the server list's players
let logWatch = null;
function watchHostLog(file) {
  let pos = 0;
  clearInterval(logWatch);
  logWatch = setInterval(() => {
    let size = 0;
    try { size = fs.statSync(file).size; } catch { return; }
    if (size < pos) pos = 0;
    if (size === pos) return;
    const fd = fs.openSync(file, 'r'), buf = Buffer.alloc(Math.min(size - pos, 262144));
    fs.readSync(fd, buf, 0, buf.length, pos); fs.closeSync(fd);
    pos += buf.length;
    for (const line of buf.toString('utf8').split(/\r?\n/)) {
      let players = null;
      if (/mandando os saves para o amigo|o amigo voltou/.test(line)) players = 2;
      else if (/o amigo saiu|conexão caiu|esperando o amigo entrar/.test(line)) players = 1;
      if (players) { lan.updateResponder({ players }); send({ server: { ...(state.server || {}), players } }); }
    }
  }, 1000);
}
function startNative(executable, args, cwd, message) {
  if (child) return;
  const log = fs.openSync(path.join(profile, 'native-output.log'), 'a');
  try {
    child = spawn(executable, args, { cwd, windowsHide: false, stdio: ['ignore', log, log] });
  } finally { fs.closeSync(log); }
  send({ running: true, error: '', message });
  child.once('error', error => { child = null; send({ running: false, error: error.message, message: 'Falha ao abrir o motor.' }); if (win && !win.isDestroyed()) win.show(); });
  child.once('exit', code => {
    child = null;
    lan.stopResponder(); clearInterval(logWatch); logWatch = null;
    send({ server: null, running: false, error: code ? `O jogo fechou com erro (código ${code}). Os registros ficam em "Abrir saves e registros".` : '', message: 'Partida encerrada. Você pode jogar novamente.' });
    if (directPlay && !code) app.quit();
    else if (win && !win.isDestroyed()) { win.show(); win.focus(); }
  });
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (!directPlay && win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });
  app.whenReady().then(async () => {
    // A interface é local; conexões HTTP(S) do Electron ficam bloqueadas.
    session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (_details, cb) => cb({ cancel: true }));
    session.defaultSession.setPermissionRequestHandler((_wc, _permission, cb) => cb(false));
    win = new BrowserWindow({ show: !directPlay, width: process.argv.includes('--online') ? 1040 : 1140, height: process.argv.includes('--online') ? 700 : 820, minWidth: 880, minHeight: 640, title: process.argv.includes('--online') ? 'Harvest Moon — Servidores' : 'Harvest Moon', backgroundColor: process.argv.includes('--online') ? '#10141a' : '#12291f', autoHideMenuBar: true, icon: path.join(__dirname, 'app/icon.png'), webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false } });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', event => event.preventDefault());
    function handler(channel, fn) {
      ipcMain.handle(channel, async event => {
        if (event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame) throw new Error('Origem inválida');
        return fn();
      });
    }
    handler('harvest:state', () => state);
    handler('harvest:play', () => launch('play'));
    handler('harvest:settings', () => launch('settings'));
    handler('harvest:saves', async () => { await prepare(); return shell.openPath(engineProfile); });
    handler('harvest:licenses', () => shell.openPath(path.join(resources, 'LICENCAS.txt')));
    handler('harvest:addresses', () => localAddresses());
    ipcMain.handle('harvest:quality', async (event, quality) => {
      if (event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame) throw new Error('Origem inválida');
      if (child) throw new Error('Feche a partida antes de trocar a qualidade.');
      await prepare();
      await applyQuality(profile, path.join(engineProfile, 'settings.ini'), requirePreset(quality));
      send({ quality, message: 'Qualidade salva. Ela será usada na próxima partida.' });
    });
    handler('harvest:engineInfo', () => engineInfo(resources, app.isPackaged));
    handler('harvest:prefs', () => readPrefs(profile));
    handler('harvest:stop', () => { if (child) child.kill(); return true; });
    ipcMain.handle('harvest:scan', async (event, extra) => {
      if (event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame) throw new Error('Origem inválida');
      return lan.scan(Array.isArray(extra) ? extra.slice(0, 20).map(String) : []);
    });
    ipcMain.handle('harvest:favorites', async (event, list) => {
      if (event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame) throw new Error('Origem inválida');
      const prefs = await readPrefs(profile);
      const favorites = (Array.isArray(list) ? list : []).map(String).filter(ip => /^\d{1,3}(\.\d{1,3}){3}$/.test(ip)).slice(0, 20);
      await savePrefs(profile, { ...prefs, favorites });
      return favorites;
    });
    ipcMain.handle('harvest:ping', async (event, address) => {
      if (event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame) throw new Error('Origem inválida');
      return pingHost(String(address || '').trim());
    });
    ipcMain.handle('harvest:copy', async (event, text) => {
      if (event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame) throw new Error('Origem inválida');
      require('electron').clipboard.writeText(String(text || '').slice(0, 100));
    });
    handler('harvest:onlineSaves', async () => { const folder = path.join(profile, 'online'); await fsp.mkdir(folder, { recursive: true }); return shell.openPath(folder); });
    ipcMain.handle('harvest:online', async (event, options) => {
      if (event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame) throw new Error('Origem inválida');
      await prepare();
      if (child) throw new Error('Feche a partida atual antes de abrir outra.');
      const command = await onlineCommand(resources, profile, options, app.isPackaged);
      const prefs = await readPrefs(profile);
      if (options && options.role === 'join') await savePrefs(profile, { ...prefs, address: options.address, port: options.port });
      // the game rewrites its log on start; the old one must not be read as this session's events
      if (command.role === 'host') fs.rmSync(path.join(profile, 'online', 'host.log'), { force: true });
      startNative(command.executable, command.args, command.cwd, command.role === 'host' ? 'Servidor aberto. Ele aparece na lista do seu amigo; o jogo espera ele entrar.' : 'Conectando ao servidor… o jogo abre quando o anfitrião aceitar.');
      if (command.role === 'host' && child) {
        const info = await engineInfo(resources, app.isPackaged);
        const name = String(options.name || prefs.serverName || 'Fazenda').trim().slice(0, 32) || 'Fazenda';
        await savePrefs(profile, { ...prefs, serverName: name, port: options.port });
        try { lan.startResponder({ name, port: Number(options.port) || 7845, players: 1, version: info.version, code: info.code }); } catch {}
        watchHostLog(path.join(profile, 'online', 'host.log'));
        send({ server: { name, players: 1, opened: Date.now() } });
      }
    });
    win.on('close', event => {
      // Mantém o inicializador ativo enquanto há uma partida aberta, sem matar o jogo.
      if (child) { event.preventDefault(); win.minimize(); }
    });
    await win.loadFile(path.join(__dirname, 'app/index.html'), { query: { mode: process.argv.includes('--online') ? 'online' : 'menu' } });
    try { await prepare(); if (directPlay || process.argv.includes('--test-launch')) await launch('play'); } catch { win.show(); }
  });
  app.on('window-all-closed', () => { if (!child) app.quit(); });
}
