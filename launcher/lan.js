// Server list on the VPN (Radmin): the host's launcher answers a small UDP question on port 7846
// with its server's name, players and how long it has been open; the friend's launcher asks every
// network it is on (broadcast) and the favourite IPs directly. The game's own port is never touched:
// the game takes the first connection there as the friend.
const dgram = require('node:dgram');
const os = require('node:os');
const LAN_PORT = 7846;
const ASK = 'HMQ1';

function broadcastAddresses() {
  const out = new Set();
  for (const entries of Object.values(os.networkInterfaces())) {
    for (const e of entries || []) {
      if (e.family !== 'IPv4' || e.internal || !e.netmask) continue;
      const ip = e.address.split('.').map(Number), mask = e.netmask.split('.').map(Number);
      out.add(ip.map((b, i) => (b & mask[i]) | (~mask[i] & 255)).join('.'));
    }
  }
  return [...out];
}

let responder = null;
function startResponder(info) {
  stopResponder();
  const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  const opened = Date.now();
  responder = { sock, info, opened, id: Math.random().toString(36).slice(2, 10) };
  sock.on('message', (msg, rinfo) => {
    const text = msg.toString('utf8', 0, Math.min(msg.length, 64));
    if (!text.startsWith(ASK)) return;
    const nonce = text.slice(ASK.length + 1, ASK.length + 17);
    const r = responder;
    if (!r) return;
    const reply = JSON.stringify({ app: 'hm-coop', nonce, id: r.id, name: r.info.name, port: r.info.port, players: r.info.players, max: 2,
      uptime: Math.floor((Date.now() - r.opened) / 1000), version: r.info.version, code: r.info.code });
    sock.send(reply, rinfo.port, rinfo.address);
  });
  sock.on('error', () => stopResponder());
  sock.bind(LAN_PORT);
  return responder;
}
function updateResponder(patch) { if (responder) Object.assign(responder.info, patch); }
function stopResponder() { if (responder) { try { responder.sock.close(); } catch {} responder = null; } }

function scan(extra = [], wait = 1200) {
  return new Promise(resolve => {
    const sock = dgram.createSocket('udp4');
    const found = new Map(), sent = new Map();
    const nonce = Math.random().toString(36).slice(2, 12);
    sock.on('message', (msg, rinfo) => {
      let d;
      try { d = JSON.parse(msg.toString('utf8')); } catch { return; }
      if (!d || d.app !== 'hm-coop' || d.nonce !== nonce) return;
      const key = String(d.id || rinfo.address);
      const prev = found.get(key);
      // the same server seen on two networks (the VPN and the home network): the VPN's address
      if (prev && !(rinfo.address.startsWith('26.') && !prev.ip.startsWith('26.'))) return;
      const t0 = sent.get(rinfo.address) || sent.get('*') || Date.now();
      found.set(key, { ip: rinfo.address, ping: Math.max(1, Date.now() - t0), name: String(d.name || 'Fazenda').slice(0, 40),
        port: Number(d.port) || 7845, players: Number(d.players) || 1, max: Number(d.max) || 2, uptime: Number(d.uptime) || 0,
        version: String(d.version || '?').slice(0, 12), code: String(d.code || '').slice(0, 8) });
    });
    sock.on('error', () => { try { sock.close(); } catch {} resolve([...found.values()]); });
    sock.bind(0, () => {
      sock.setBroadcast(true);
      const msg = Buffer.from(`${ASK} ${nonce}`);
      const now = Date.now();
      sent.set('*', now);
      for (const ip of broadcastAddresses()) sock.send(msg, LAN_PORT, ip, () => {});
      for (const ip of extra) if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) { sent.set(ip, Date.now()); sock.send(msg, LAN_PORT, ip, () => {}); }
      setTimeout(() => { try { sock.close(); } catch {} resolve([...found.values()].sort((a, b) => a.ping - b.ping)); }, wait);
    });
  });
}
module.exports = { startResponder, updateResponder, stopResponder, scan, LAN_PORT };
