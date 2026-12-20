/* صدقة أبي — service worker: app shell cache, live network passthrough */
const CACHE='sadaqat-abi-v2';
const CORE=['./','index.html','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/icon-maskable-512.png','icons/apple-touch-icon.png'];
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET')return; /* Firestore writes etc. go straight to network */
  const url=new URL(req.url);
  /* Live services (Firestore sync, audio streaming/downloads) always hit network */
  if(url.origin!==self.location.origin)return;
  if(req.mode==='navigate'){
    /* Network-first for the page so updates arrive; cache fallback offline.
       Query strings (?khatma=CODE) are ignored for the cached shell. */
    e.respondWith(fetch(req).then(res=>{
      const copy=res.clone();
      caches.open(CACHE).then(c=>c.put('index.html',copy));
      return res;
    }).catch(()=>caches.match('index.html',{ignoreSearch:true})));
    return;
  }
  e.respondWith(caches.match(req,{ignoreSearch:true}).then(hit=>hit||fetch(req).then(res=>{
    if(res.ok){const copy=res.clone();caches.open(CACHE).then(c=>c.put(req,copy));}
    return res;
  })));
});
