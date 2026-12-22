const crypto = require('crypto');

module.exports = (req, res) => {
  if (req.method !== 'POST') { res.statusCode = 405; return res.end('Method not allowed'); }
  const body = req.body || {};
  const user = String(body.username || '').trim();
  const pass = String(body.password || '');
  const U = process.env.DEMO_USER || '';
  const P = process.env.DEMO_PASS || '';
  const secret = process.env.AUTH_SECRET || '';
  const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
  if (!U || !P || !secret || !same(user, U) || !same(pass, P)) {
    res.statusCode = 302; res.setHeader('Location', '/login.html?e=1'); return res.end();
  }
  const exp = Math.floor(Date.now() / 1000) + 7 * 24 * 3600; // 7 days
  const safeUser = user.replace(/[^a-zA-Z0-9_-]/g, '');
  const sig = crypto.createHmac('sha256', secret).update(`${safeUser}.${exp}`).digest('hex');
  res.setHeader('Set-Cookie', `mt_auth=${encodeURIComponent(`${safeUser}.${exp}.${sig}`)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${7 * 24 * 3600}`);
  res.statusCode = 302; res.setHeader('Location', '/'); res.end();
};
