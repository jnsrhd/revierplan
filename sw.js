// App-Hülle: erst Netz, sonst Speicher. Kartenkacheln: erst Speicher, sonst Netz.
const APP='app-10',KACHELN='kacheln',HUELLE=['./','manifest.webmanifest','icon-180.png','icon-512.png','3d/','3d/karte.js','3d/flaechen.js','3d/erkennung.js','3d/modelle.js','3d/three.min.js','3d/OrbitControls.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open(APP).then(c=>c.addAll(HUELLE.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  const alt=(await caches.keys()).filter(x=>/^app-/.test(x)&&x!==APP);await Promise.all(alt.map(x=>caches.delete(x)));await self.clients.claim();
  // Bis app-9 konnte die Seite neue Versionen nicht selbst erkennen: einmal für sie neu laden
  if(alt.some(x=>+x.slice(4)<10))for(const c of await self.clients.matchAll({type:'window'}))c.navigate(c.url).catch(()=>{});
})()));
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.pathname.endsWith('/version.json'))return;
  if(['sgx.geodatenzentrum.de','tiles.mapterhorn.com'].includes(u.hostname)){
    e.respondWith(caches.open(KACHELN).then(async c=>{
      const a=await c.match(r.url);if(a)return a;
      const n=await fetch(r);if(n.ok)e.waitUntil(c.put(r.url,n.clone()).catch(()=>{}));return n;
    }));
  }else if(u.origin===location.origin&&/\/3d\/(three\.min|OrbitControls)\.js$/.test(u.pathname)){ // groß und unveränderlich
    e.respondWith(caches.open(APP).then(async c=>await c.match(r.url)||fetch(r)));
  }else if(u.origin===location.origin){
    e.respondWith(caches.open(APP).then(async c=>{
      try{const n=await fetch(r.url,{cache:'no-cache',signal:AbortSignal.timeout(4000)});if(n.ok)e.waitUntil(c.put(r,n.clone()));return n}
      catch{return await c.match(r,{ignoreSearch:true})||(r.mode==='navigate'&&await c.match('./'))||Response.error()}
    }));
  }
});
