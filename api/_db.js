// talks to Upstash Redis over its REST address; the two values come from Vercel's environment
const crypto = require('crypto');
// Vercel may put a prefix in front of these names (like STORAGE_KV_REST_API_URL), so match the ending
const env = (...ends) => { for (const end of ends) { const k = Object.keys(process.env).find(n => n === end || n.endsWith('_' + end)); if (k) return process.env[k] } };
const URL_ = env('KV_REST_API_URL', 'UPSTASH_REDIS_REST_URL');
const TOKEN = env('KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_TOKEN');

async function redis(commands) {
  const res = await fetch(URL_ + '/pipeline', { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN }, body: JSON.stringify(commands) });
  if (!res.ok) throw new Error('database ' + res.status);
  const out = await res.json();
  const bad = out.find(x => x.error);
  if (bad) throw new Error(bad.error);
  return out.map(x => x.result);
}
const hash = s => crypto.createHmac('sha256', String(TOKEN)).update(s).digest('hex').slice(0, 32);
// days follow Nigerian time
const day = (back = 0) => new Date(Date.now() + 3600e3 - back * 864e5).toISOString().slice(0, 10);
const ip = req => String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim();
const ready = () => !!(URL_ && TOKEN);
module.exports = { redis, hash, day, ip, ready };
