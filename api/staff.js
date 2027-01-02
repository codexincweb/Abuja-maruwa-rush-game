// sign in with the staff ID, then read the numbers. The ID lives only in Vercel (STAFF_ID), never in the code.
const crypto = require('crypto');
const { redis, hash, day, ip, ready } = require('./_db');
const EVENTS = ['visit', 'install', 'web', 'iphone', 'game'];
const HOURS = 12;
const staffId = () => String(process.env.STAFF_ID || '').trim();
const sign = exp => crypto.createHmac('sha256', hash('session:' + staffId())).update(String(exp)).digest('hex');
const same = (a, b) => crypto.timingSafeEqual(crypto.createHash('sha256').update(a).digest(), crypto.createHash('sha256').update(b).digest());
const cookie = (v, age) => `staff=${v}; Path=/api/staff; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;
function signedIn(req) {
  const m = /(?:^|;\s*)staff=(\d+)\.([a-f0-9]{64})/.exec(req.headers.cookie || '');
  return !!m && +m[1] > Date.now() && same(m[2], sign(m[1]));
}
const pairs = a => { const o = []; for (let i = 0; i < (a || []).length; i += 2) o.push([a[i], +a[i + 1]]); return o.sort((x, y) => y[1] - x[1]) };

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const ID = staffId();
    const missing = [];
    if (!ready()) missing.push('The database is not connected to this project.');
    if (!ID) missing.push('STAFF_ID is not found.');
    else if (!/^[A-Za-z0-9]{5}$/.test(ID)) missing.push('STAFF_ID must be exactly 5 letters or numbers, with no symbols or quotes.');
    if (missing.length) return res.status(503).json({ error: missing.join(' ') + ' Fix it in Vercel, then redeploy.' });

    if (req.method === 'POST') {
      let body = req.body;
      if (typeof body === 'string') body = JSON.parse(body);
      const mine = 'try:' + hash(ip(req)), all = 'try:all';
      const [n, , total] = await redis([['INCR', mine], ['EXPIRE', mine, 900, 'NX'], ['INCR', all], ['EXPIRE', all, 3600, 'NX']]);
      // 5 tries per phone in 15 minutes, and 30 an hour from everyone together
      if (n > 5 || total > 30) return res.status(429).json({ error: 'Too many tries. Wait and try again later.' });
      if (!same(String((body && body.id) || ''), ID)) return res.status(401).json({ error: 'Wrong ID.' });
      await redis([['DEL', mine], ['DECR', all]]);
      const exp = Date.now() + HOURS * 3600e3;
      res.setHeader('Set-Cookie', cookie(exp + '.' + sign(exp), HOURS * 3600));
      return res.status(200).json({ ok: true });
    }
    if (req.method === 'DELETE') { res.setHeader('Set-Cookie', cookie('', 0)); return res.status(200).json({ ok: true }) }
    if (!signedIn(req)) return res.status(401).json({ error: 'Sign in.' });

    const days = Array.from({ length: 14 }, (_, i) => day(13 - i));
    const cmds = [...EVENTS.map(e => ['GET', 't:' + e]), ['PFCOUNT', 'uall'], ['HGETALL', 'src'], ['HGETALL', 'dev'], ['HGETALL', 'place']];
    for (const d of days) cmds.push(['PFCOUNT', 'u:' + d], ...EVENTS.map(e => ['GET', `d:${d}:${e}`]));
    const r = await redis(cmds);
    const totals = Object.fromEntries(EVENTS.map((e, i) => [e, +r[i] || 0]));
    let k = EVENTS.length;
    totals.people = +r[k++] || 0;
    const sources = pairs(r[k++]), devices = pairs(r[k++]), places = pairs(r[k++]).slice(0, 10);
    const daily = days.map(date => { const row = { date, people: +r[k++] || 0 }; for (const e of EVENTS) row[e] = +r[k++] || 0; return row });
    res.status(200).json({ totals, sources, devices, places, daily });
  } catch (e) {
    console.error(e.message);
    res.status(500).json({ error: 'Could not reach the database. Try again.' });
  }
};
