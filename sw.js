/* Keeps a copy of the app on the phone so it opens without internet. Change V after every update. */
const V='upcycleai-1',FILES=['./','index.html','app.css','app.js','classifier.js','data.js','ideas.js','samples.js','leaflet.js','leaflet.css','tf.min.js','model.js','map.jpg','manifest.webmanifest','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('upcycleai-')&&x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
/* newest version when online, saved copy when offline or slow */
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  e.respondWith((async()=>{const c=await caches.open(V),hit=await c.match(e.request,{ignoreSearch:true});
    const net=fetch(e.request).then(r=>{if(r.ok)c.put(e.request,r.clone());return r});
    if(!hit)return net;net.catch(()=>{});
    return Promise.race([net.catch(()=>hit),new Promise(f=>setTimeout(()=>f(hit),1500))])})())});
