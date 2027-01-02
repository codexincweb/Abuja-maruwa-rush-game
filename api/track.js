// counts visits and button taps. No names, numbers or IP addresses are kept.
const { redis, hash, day, ip, ready } = require('./_db');
const EVENTS = ['visit', 'install', 'web', 'iphone', 'game'];
const SOURCES = ['Twitter', 'WhatsApp', 'Facebook', 'Instagram', 'TikTok', 'Telegram', 'Google', 'Direct', 'Other'];

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const done = () => res.status(204).end();
  try {
    if (req.method !== 'POST' || !ready()) return done();
    let body = req.body;
    if (typeof body === 'string') body = JSON.parse(body);
    const { event, source } = body || {};
    const ua = String(req.headers['user-agent'] || '');
    if (!EVENTS.includes(event) || /bot|crawl|spider|preview|facebookexternalhit/i.test(ua)) return done();
    const who = hash(ip(req) + ua), today = day();
    // one phone cannot pile up the numbers
    const [n] = await redis([['INCR', 'rl:' + who], ['EXPIRE', 'rl:' + who, 60, 'NX']]);
    if (n > 20) return done();
    const cmds = [['INCR', 't:' + event], ['INCR', `d:${today}:${event}`], ['EXPIRE', `d:${today}:${event}`, 34560000]];
    if (event === 'visit') {
      const device = /android/i.test(ua) ? 'Android' : /iphone|ipad|ipod/i.test(ua) ? 'iPhone' : 'Computer';
      let place = '';
      try { place = decodeURIComponent(req.headers['x-vercel-ip-city'] || '') } catch (e) {}
      const country = String(req.headers['x-vercel-ip-country'] || '');
      place = [place.slice(0, 40), country].filter(Boolean).join(', ') || 'Unknown';
      cmds.push(['PFADD', 'uall', who], ['PFADD', 'u:' + today, who], ['EXPIRE', 'u:' + today, 34560000],
        ['HINCRBY', 'src', SOURCES.includes(source) ? source : 'Other', 1], ['HINCRBY', 'dev', device, 1], ['HINCRBY', 'place', place, 1]);
    }
    await redis(cmds);
  } catch (e) { console.error(e.message) }
  done();
};
