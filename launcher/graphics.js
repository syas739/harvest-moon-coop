const fs = require('node:fs/promises');
const path = require('node:path');
const PRESETS = { original: 1, leve: 2, hd: 4 };
function requirePreset(value) {
  if (!Object.hasOwn(PRESETS, value)) throw new Error('Escolha Original, Leve ou HD.');
  return value;
}
async function readQuality(profile) {
  try { return requirePreset(JSON.parse(await fs.readFile(path.join(profile, 'graphics.json'), 'utf8')).quality); }
  catch (error) { if (error.code === 'ENOENT') return 'hd'; throw error; }
}
function graphicsINI(text, quality) {
  requirePreset(quality);
  const values = { Renderer: quality === 'original' ? 'Software' : 'D3D11', ResolutionScale: PRESETS[quality],
    PGXPEnable: quality === 'original' ? 'false' : 'true', PGXPTextureCorrection: 'true',
    TextureFilter: quality === 'hd' ? 'Bilinear' : 'Nearest', SpriteTextureFilter: 'Nearest' };
  const match = /^\[GPU\][\s\S]*?(?=^\[|$(?![\s\S]))/m.exec(text);
  let section = match ? match[0].trimEnd() : '[GPU]';
  for (const [key, value] of Object.entries(values)) {
    const entry = new RegExp('^' + key + '\\s*=.*$', 'm');
    section = entry.test(section) ? section.replace(entry, `${key} = ${value}`) : section + `\n${key} = ${value}`;
  }
  return match ? text.slice(0, match.index) + section + '\n\n' + text.slice(match.index + match[0].length) : text.trimEnd() + '\n\n' + section + '\n';
}
async function applyQuality(profile, settings, quality) {
  requirePreset(quality);
  const before = await fs.readFile(settings, 'utf8');
  const after = graphicsINI(before, quality);
  if (before !== after) {
    try { await fs.writeFile(path.join(path.dirname(settings), 'settings.before-hd.ini'), before, { flag: 'wx' }); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
    await fs.writeFile(settings, after);
  }
  await fs.writeFile(path.join(profile, 'graphics.json'), JSON.stringify({ quality }, null, 2) + '\n');
  return quality;
}
module.exports = { PRESETS, readQuality, applyQuality, graphicsINI, requirePreset };
