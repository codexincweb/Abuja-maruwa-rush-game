/* keeps the game on the phone, so it opens fast and still plays when data is weak */
const CACHE='maruwa-f127ec8630',CORE=["play.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "part1.js", "part2.js", "part3.js", "part4.js", "game.js"],MUSIC=["music/beat1.mp3", "music/beat2.mp3", "music/beat3.mp3", "music/beat4.mp3", "music/beat5.mp3", "music/beat6.mp3", "music/beat7.mp3", "music/beat8.mp3", "music/beat9.mp3", "music/beat10.mp3"];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('maruwa-')&&n!==CACHE).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('message',e=>{if(e.data==='music')e.waitUntil(caches.open(CACHE).then(c=>Promise.all(MUSIC.map(u=>c.match(u).then(hit=>hit||c.add(u).catch(()=>{}))))))});
// players ask for music in pieces, so cut the piece out of the saved file
async function piece(req,res){const m=/bytes=(\d+)-(\d*)/.exec(req.headers.get('range')||'');if(!m)return res;
  const b=await res.arrayBuffer(),a=+m[1],z=m[2]?+m[2]:b.byteLength-1;
  return new Response(b.slice(a,z+1),{status:206,headers:{'Content-Type':res.headers.get('Content-Type')||'audio/mpeg','Content-Range':`bytes ${a}-${z}/${b.byteLength}`,'Content-Length':String(z-a+1),'Accept-Ranges':'bytes'}})}
self.addEventListener('fetch',e=>{const req=e.request;if(req.method!=='GET'||new URL(req.url).origin!==location.origin)return;
  e.respondWith((async()=>{const c=await caches.open(CACHE);
    // the page itself comes from the network when possible, so updates reach players
    if(req.mode==='navigate')return fetch(req).catch(async()=>await c.match(req.url,{ignoreSearch:true})||c.match('play.html'));
    const hit=await c.match(req.url,{ignoreSearch:true,ignoreVary:true});if(hit)return piece(req,hit);
    const res=await fetch(req);
    // keep each song once it has been downloaded whole
    if(res.status===200&&MUSIC.some(u=>new URL(u,location).href===req.url))c.put(req.url,res.clone()).catch(()=>{});
    return res})())});
