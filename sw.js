/* صدقة أبي — service worker: app shell cache, live network passthrough */
const CACHE='sadaqat-abi-v17';
const POEM_CACHE='sadaqat-abi-poems';
const CORE=['./','index.html','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/icon-maskable-512.png','icons/apple-touch-icon.png'];
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE&&k!==POEM_CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET')return; /* Firestore writes etc. go straight to network */
  const url=new URL(req.url);
  /* Downloaded poems: serve from cache so they play offline */
  if(url.hostname==='shiavoice.com'){
    e.respondWith(caches.open(POEM_CACHE).then(c=>c.match(req.url)).then(hit=>hit||fetch(new Request(req.url,{mode:'no-cors',referrerPolicy:'no-referrer',headers:req.headers}))));
    return;
  }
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

self.addEventListener('notificationclick',e=>{
  e.notification.close();
  const target=(e.notification.data&&e.notification.data.url)||'./';
  e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
    for(const c of list){
      if('focus' in c){c.focus();if('navigate' in c)c.navigate(target).catch(()=>{});return}
    }
    return clients.openWindow(target);
  }));
});

self.addEventListener('message',e=>{
  const d=e.data||{};const port=e.ports&&e.ports[0];
  if(d.type==='cache-poem'&&d.url){
    e.waitUntil(caches.open(POEM_CACHE).then(c=>c.add(new Request(d.url,{mode:'no-cors',referrerPolicy:'no-referrer'})))
      .then(()=>port&&port.postMessage({ok:true}))
      .catch(()=>port&&port.postMessage({ok:false})));
  }
  if(d.type==='delete-poem'&&d.url){
    e.waitUntil(caches.open(POEM_CACHE).then(c=>c.delete(d.url)));
  }
});
