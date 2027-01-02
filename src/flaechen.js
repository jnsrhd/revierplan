/* Flächen ohne Überlappung. Ringe sind [[lat,lng],...] ohne Schlusspunkt. Gerechnet wird in ganzen 1e-7 Grad,
   also genau in der Auflösung, in der gespeichert wird: gemeinsame Ecken bleiben dadurch exakt gemeinsam.
   Liegt eine Fläche ganz in einer anderen, ist sie eine Insel: Das bleibt so gespeichert, gezeichnet und gerechnet wird mit Loch. */
(function(aus){
const C=ClipperLib,F=1e7,MY=111195,RUND=x=>+x.toFixed(7);
const MIN=20; // m². Kleinere Reste sind Splitter
const box=r=>{let a=9e9,b=9e9,c=-9e9,d=-9e9;for(const [y,x] of r){if(y<a)a=y;if(y>c)c=y;if(x<b)b=x;if(x>d)d=x}return [a,b,c,d]};
const nah=(p,q,r=0)=>p[0]<=q[2]+r&&q[0]<=p[2]+r&&p[1]<=q[3]+r&&q[1]<=p[3]+r;
function m2(r){const c=Math.cos(r[0][0]*Math.PI/180)*MY*MY,[y0,x0]=r[0];let s=0;for(let i=0,j=r.length-1;i<r.length;j=i++)s+=(r[j][1]-x0)*(r[i][0]-y0)-(r[i][1]-x0)*(r[j][0]-y0);return Math.abs(s/2)*c}
function rechne(typ,a,b){ // a, b: Listen von Ringen. Ergebnis: [{ring,loecher}]
  const y0=Math.round(a[0][0][0]*F),x0=Math.round(a[0][0][1]*F),c=new C.Clipper(C.Clipper.ioStrictlySimple|C.Clipper.ioPreserveCollinear);
  const zu=r=>{const p=r.map(([y,x])=>({X:Math.round(x*F)-x0,Y:Math.round(y*F)-y0}));if(!C.Clipper.Orientation(p))p.reverse();return p},von=p=>p.map(q=>[RUND((q.Y+y0)/F),RUND((q.X+x0)/F)]);
  c.AddPaths(a.map(zu),C.PolyType.ptSubject,true);c.AddPaths(b.map(zu),C.PolyType.ptClip,true);
  const t=new C.PolyTree();c.Execute(typ,t,C.PolyFillType.pftNonZero,C.PolyFillType.pftNonZero);
  return C.JS.PolyTreeToExPolygons(t).map(e=>({ring:von(e.outer),loecher:e.holes.map(von)})).filter(e=>e.ring.length>2);
}
const minus=(a,l)=>rechne(C.ClipType.ctDifference,[a],l),plus=l=>rechne(C.ClipType.ctUnion,l,[]);
const schnitt=(a,b)=>nah(box(a),box(b))?rechne(C.ClipType.ctIntersection,[a],[b]).reduce((s,e)=>s+m2(e.ring)-e.loecher.reduce((t,l)=>t+m2(l),0),0):0;
const inhalt=e=>m2(e.ring)-e.loecher.reduce((t,l)=>t+m2(l),0);

/* Abstand eines Punkts zu einer Kante in Metern, mit Fußpunkt */
function kante(p,a,b){
  const mx=MY*Math.cos(p[0]*Math.PI/180),ax=(a[1]-p[1])*mx,ay=(a[0]-p[0])*MY,bx=(b[1]-p[1])*mx,by=(b[0]-p[0])*MY,dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy;
  const t=l?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/l)):0;return {d:Math.hypot(ax+t*dx,ay+t*dy),t};
}
const weit=(p,q)=>Math.hypot((p[0]-q[0])*MY,(p[1]-q[1])*MY*Math.cos(p[0]*Math.PI/180)),gleich=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const ohneDoppel=r=>r.filter((q,i)=>!gleich(q,r[(i+r.length-1)%r.length]));
/* Gemeinsame Kanten herstellen: Ecken, die bis auf tol Meter zusammenfallen, werden eine Ecke, und jede Ecke auf
   der Kante des Nachbarn wird auch dort eine Ecke. nachbarn: [[id,ring]]. Ergebnis: {ring, nb: Map(id -> ring)} nur mit Nachbarn, die anliegen. */
function knoten(ring,nachbarn,tol=.6){
  let p=ring.map(q=>[...q]);const g=tol/MY*2,l=nachbarn.filter(([,r])=>nah(box(r),box(p),g)).map(([id,r])=>[id,r.map(q=>[...q])]);
  const einfuegen=(r,q)=>{let best=tol,k=-1;for(let i=0;i<r.length;i++){const e=kante(q,r[i],r[(i+1)%r.length]);if(e.d<best){best=e.d;k=i}}if(k>=0)r.splice(k+1,0,[...q]);return k>=0};
  for(const [,r] of l)for(const q of r){let best=tol,z=null;for(const v of p){const d=weit(q,v);if(d<best){best=d;z=v}}if(z){q[0]=z[0];q[1]=z[1]}else einfuegen(p,q)}
  for(const e of l){const r=e[1];for(const q of p)if(!r.some(v=>gleich(v,q)))einfuegen(r,q)}
  p=ohneDoppel(p);return {ring:p,nb:new Map(l.map(([id,r])=>[id,ohneDoppel(r)]).filter(([,r])=>r.length>2&&r.some(q=>p.some(v=>gleich(v,q)))))};
}
const drin=(r,[y,x])=>{let d=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const [a,b]=r[i],[c,e]=r[j];if(a>y!==c>y&&x<(e-b)*(y-a)/(c-a)+b)d=!d}return d};
function insel(k,g,bk=box(k),bg=box(g)){ // liegt k ganz in g? Ecken auf dem Rand zählen nicht
  if(bk[0]<bg[0]-1e-5||bk[1]<bg[1]-1e-5||bk[2]>bg[2]+1e-5||bk[3]>bg[3]+1e-5)return false;
  let innen=0;for(const q of k){if(drin(g,q)){innen++;continue}let rand=false;for(let i=0;i<g.length&&!rand;i++)rand=kante(q,g[i],g[(i+1)%g.length]).d<.6;if(!rand)return false}
  return innen>0;
}
/* Nur teilweises Überdecken stört, Inseln nicht */
function stoert(a,b){
  if(!nah(box(a),box(b)))return 0;const s=schnitt(a,b);if(s<2)return 0;
  const A=m2(a),B=m2(b),[k,g,K]=A<B?[a,b,A]:[b,a,B];
  if(s>K-2){const r=minus(g,[k]);return r.length===1&&r[0].loecher.length?0:s} // ganz innen: Insel, außer sie liegt am Rand
  return s;
}
/* Fläche x setzt sich durch, die anderen weichen. andere: [{id,ring,fest}], fest = darf nicht verändert werden.
   Ergebnis: {x:[ringe], neu: Map(id -> [ringe])}. Bei mehreren Ringen zerfällt die Fläche. Nichts verschwindet ganz. */
function platziere(x,andere,weichen=false){
  let X=[x];const neu=new Map(),gross=l=>l.filter(e=>inhalt(e)>=MIN).sort((a,b)=>inhalt(b)-inhalt(a)).map(e=>e.ring);
  for(const n of andere){
    for(let i=0;i<X.length;i++){const a=X[i];if(!stoert(a,n.ring))continue;
      const s=schnitt(a,n.ring),N=m2(n.ring),A=m2(a);let r;
      if(n.fest||weichen||s>.98*N){ // n bleibt, a weicht
        if(s>.98*A)continue;r=minus(a,[n.ring]);if(r.some(e=>e.loecher.length&&inhalt(e)>=MIN))continue;r=gross(r);if(r.length){X.splice(i,1,...r);i+=r.length-1}
      }else{
        const alt=neu.get(n.id)||[n.ring],l=[];for(const t of alt){r=minus(t,[a]);l.push(...(r.some(e=>e.loecher.length)?[t]:gross(r)))}
        if(l.length)neu.set(n.id,l.sort((p,q)=>m2(q)-m2(p)));
      }
    }
  }
  return {x:X,neu};
}
function naht(a,b){ // gemeinsame Kanten streichen und den Rest zu einem Ring zusammensetzen. Clipper lässt solche Nachbarn manchmal getrennt
  const s=q=>q[0]+'/'+q[1],dreh=r=>{let f=0;r.forEach((q,i)=>{const w=r[(i+1)%r.length];f+=(q[1]-r[0][1])*(w[0]-r[0][0])-(w[1]-r[0][1])*(q[0]-r[0][0])});return f<0?[...r].reverse():r},K=new Map();let gleiche=0;
  for(const r of [dreh(a),dreh(b)])r.forEach((q,i)=>{const w=r[(i+1)%r.length],z=s(w)+'>'+s(q);if(K.has(z)){K.delete(z);gleiche++}else K.set(s(q)+'>'+s(w),[q,w])});
  if(!gleiche)return null;const ab=new Map();for(const [q,w] of K.values()){if(ab.has(s(q)))return null;ab.set(s(q),[q,s(w)])}
  let best=null;while(ab.size){let k=ab.keys().next().value;const r=[];while(ab.has(k)){const [q,w]=ab.get(k);ab.delete(k);r.push(q);k=w}if(r.length>2&&(!best||m2(r)>m2(best)))best=r}
  return best;
}
function vereine(a,b,tol=2.5){ // zwei anliegende Flächen, null wenn sie sich nicht an einer Kante berühren
  const k=knoten(a,[['b',b]],tol),n=k.nb.get('b');if(!n)return null;const z=naht(k.ring,n);if(z)return z;const r=plus([k.ring,n]);return r.length===1?r[0].ring:null;
}
/* ---------- Wege teilen Flächen ----------
   Aus Umriss und Wegen entsteht ein Netz. Sackgassen fallen weg, jede übrige Masche ist eine Teilfläche. Dadurch teilen auch Wege,
   die erst zusammen mit einem anderen Weg durch die Fläche führen, und Nachbarn teilen sich exakt dieselbe Kante. */
const ENDE=12,ANLIEGEND=1.5,KLEIN=500,SCHMAL=8; // m: Wegende so nah am Rand gilt als durchgehend; Weg so nah am Rand teilt nicht; m² und m: kleinere oder schmalere Reste bleiben beim Nachbarn
const ohneWeg=o=>o.typ!=='weg'||o.art==='Schneise'&&o.geplant; // geplante Schneisen gibt es noch nicht
function maschen(ring,linien,{ende=ENDE,anliegend=ANLIEGEND,klein:KL=KLEIN,schmal:SM=SCHMAL}={}){ // Ergebnis: Liste von Ringen, [ring] selbst wenn nichts teilt
  const [y0,x0]=ring[0],mx=MY*Math.cos(y0*Math.PI/180),K=new Map(),P=[]; // Knoten in Metern, gerundet wie gespeichert
  const kn=(y,x)=>{y=RUND(y);x=RUND(x);const k=y+'/'+x;if(!K.has(k)){K.set(k,P.length);P.push({x:(x-x0)*mx,y:(y-y0)*MY,q:[y,x]})}return K.get(k)};
  const bx=box(ring),r=ring.map(q=>kn(...q)),g=Math.max(1,ende)/MY*2;let kanten=r.map((a,i)=>({a,b:r[(i+1)%r.length],w:0}));
  const randweit=q=>{let d=1e9,z=null;for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length],e=kante(q,a,b);if(e.d<d){d=e.d;z=[a[0]+e.t*(b[0]-a[0]),a[1]+e.t*(b[1]-a[1])]}}return {d,z}};
  linien=linien.filter(l=>l.length>1&&nah(box(l),bx,g));if(!linien.length)return [ring];
  linien.forEach((l,n)=>{
    l=l.map(q=>[...q]);for(const [i,vor] of [[0,1],[l.length-1,-1]]){const q=l[i];if(!drin(ring,q))continue; // lose Enden bis zum Rand oder nächsten Weg verlängern
      let {d,z}=randweit(q);linien.forEach((m,k)=>{if(k===n)return;for(let j=0;j+1<m.length;j++){const e=kante(q,m[j],m[j+1]);if(e.d<d){d=e.d;z=[m[j][0]+e.t*(m[j+1][0]-m[j][0]),m[j][1]+e.t*(m[j+1][1]-m[j][1])]}}});
      if(d>.01&&d<ende)vor>0?l.unshift(z):l.push(z)}
    for(let i=0;i+1<l.length;i++){const a=kn(...l[i]),b=kn(...l[i+1]);if(a!==b&&nah(box([l[i],l[i+1]]),bx,g))kanten.push({a,b,w:1})}
  });
  // Schnittpunkte
  const auf=kanten.map(()=>[]),ab=(p,a,b)=>{const dx=b.x-a.x,dy=b.y-a.y,t=((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1);return {t,d:Math.hypot(a.x+t*dx-p.x,a.y+t*dy-p.y)}};
  for(let i=0;i<kanten.length;i++)for(let j=i+1;j<kanten.length;j++){
    const e=kanten[i],f=kanten[j];if(!e.w&&!f.w)continue;const a=P[e.a],b=P[e.b],c=P[f.a],d=P[f.b];
    if(Math.max(a.x,b.x)+.1<Math.min(c.x,d.x)||Math.max(c.x,d.x)+.1<Math.min(a.x,b.x)||Math.max(a.y,b.y)+.1<Math.min(c.y,d.y)||Math.max(c.y,d.y)+.1<Math.min(a.y,b.y))continue;
    let beruehrt=false;
    for(const [v,k,u,w] of [[e.a,j,c,d],[e.b,j,c,d],[f.a,i,a,b],[f.b,i,a,b]]){const m=ab(P[v],u,w);if(m.d<.05&&m.t>-1e-9&&m.t<1+1e-9){beruehrt=true;if(v!==kanten[k].a&&v!==kanten[k].b)auf[k].push([m.t,v])}}
    if(beruehrt)continue;
    const rx=b.x-a.x,ry=b.y-a.y,sx=d.x-c.x,sy=d.y-c.y,n=rx*sy-ry*sx;if(!n)continue;const t=((c.x-a.x)*sy-(c.y-a.y)*sx)/n,u=((c.x-a.x)*ry-(c.y-a.y)*rx)/n;
    if(t>0&&t<1&&u>0&&u<1){const v=kn(y0+(a.y+t*ry)/MY,x0+(a.x+t*rx)/mx);auf[i].push([t,v]);auf[j].push([u,v])}
  }
  const E=new Map(),rand=new Set(),sch=(a,b)=>a<b?a+'-'+b:b+'-'+a;
  kanten.forEach((k,i)=>{const l=[k.a,...auf[i].sort((a,b)=>a[0]-b[0]).map(z=>z[1]),k.b];for(let j=0;j+1<l.length;j++){const a=l[j],b=l[j+1];if(a===b)continue;const s=sch(a,b);if(!k.w)rand.add(s);if(!E.has(s))E.set(s,[a,b])}});
  for(const [s,[a,b]] of E){if(rand.has(s))continue;const A=P[a].q,B=P[b].q,m=[(A[0]+B[0])/2,(A[1]+B[1])/2];if(!drin(ring,m)||[A,m,B].every(q=>randweit(q).d<anliegend))E.delete(s)}
  if(E.size===rand.size)return [ring];
  const nachb=()=>{const n=new Map();for(const [a,b] of E.values()){(n.get(a)||n.set(a,[]).get(a)).push(b);(n.get(b)||n.set(b,[]).get(b)).push(a)}return n};
  const putze=()=>{ // nur Kanten behalten, die auf einem Kreis liegen, der am Umriss hängt
    const n=nachb(),tief=new Map(),low=new Map();let z=0;
    for(const s of [r[0]]){const st=[[s,-1,0]];tief.set(s,low.set(s,z).get(s));z++;
      while(st.length){const f=st.at(-1),[v,el]=f,l=n.get(v);if(f[2]<l.length){const w=l[f[2]++];if(w===el)continue;if(tief.has(w))low.set(v,Math.min(low.get(v),tief.get(w)));else{tief.set(w,z);low.set(w,z++);st.push([w,v,0])}}
        else{st.pop();if(el>=0){low.set(el,Math.min(low.get(el),low.get(v)));if(low.get(v)>tief.get(el))E.delete(sch(el,v))}}}}
    for(const [s,[a]] of E)if(!tief.has(a))E.delete(s);
    // nach dem Entfernen der Brücken hängt manches lose
    const m=nachb(),da=new Set([r[0]]),q=[r[0]];while(q.length)for(const w of m.get(q.pop())||[])if(!da.has(w)){da.add(w);q.push(w)}
    for(const [s,[a]] of E)if(!da.has(a))E.delete(s);
  };
  const flaeche=l=>{let s=0;l.forEach((v,i)=>{const a=P[v],b=P[l[(i+1)%l.length]];s+=a.x*b.y-b.x*a.y});return s/2};
  const suche=()=>{const n=nachb();for(const [v,l] of n)l.sort((a,b)=>Math.atan2(P[a].y-P[v].y,P[a].x-P[v].x)-Math.atan2(P[b].y-P[v].y,P[b].x-P[v].x));
    const weg=new Set(),aus=[];for(const [a,b] of E.values())for(const [s,t] of [[a,b],[b,a]]){if(weg.has(s+'>'+t))continue;let u=s,v=t;const l=[];
      do{weg.add(u+'>'+v);l.push(u);const m=n.get(v),w=m[(m.indexOf(u)+m.length-1)%m.length];u=v;v=w}while(!(u===s&&v===t));
      const f=flaeche(l);if(f>0)aus.push({l,f})}return aus};
  const lang=(a,b)=>Math.hypot(P[a].x-P[b].x,P[a].y-P[b].y);
  for(let i=0;i<500;i++){
    putze();const m=suche();if(m.length<2)return [ring];
    const klein=m.filter(({l,f})=>f<KL||2*f/l.reduce((s,v,j)=>s+lang(v,l[(j+1)%l.length]),0)<SM||new Set(l).size<l.length).sort((a,b)=>a.f-b.f)[0];
    if(!klein)return m.sort((a,b)=>b.f-a.f).map(({l})=>l.map(v=>P[v].q));
    const wem=new Map();for(const x of m)if(x!==klein)x.l.forEach((v,j)=>wem.set(sch(v,x.l[(j+1)%x.l.length]),x)); // Rest dem Nachbarn mit der längsten Kante geben
    const je=new Map();klein.l.forEach((v,j)=>{const w=klein.l[(j+1)%klein.l.length],s=sch(v,w),x=wem.get(s);if(x&&!rand.has(s)){const e=je.get(x)||{n:0,s:[]};e.n+=lang(v,w);e.s.push(s);je.set(x,e)}});
    const z=[...je.values()].sort((a,b)=>b.n-a.n)[0];if(!z)return [ring];z.s.forEach(x=>E.delete(x));
  }
  return [ring];
}
const ringVon=o=>o.geometrie.coordinates[0].slice(0,-1).map(([x,y])=>[y,x]),linieVon=o=>o.geometrie.coordinates.map(([x,y])=>[y,x]);
const alsPolygon=r=>({type:'Polygon',coordinates:[[...r,r[0]].map(([y,x])=>[RUND(x),RUND(y)])]}),frei=o=>o.typ==='flaeche'&&!o.nachbar&&o.art!=='Nachbarrevier';
/* objekte -> {objekte, n: Zahl der geteilten Flächen}. nur(o): welche Flächen. weg: neuer oder geänderter Weg.
   Teile merken sich ihre Herkunft in stamm. Vom Nutzer vereinte Flächen (ganz) teilt nur ein neuer Weg. */
function anWegen(objekte,neuId,nur=()=>true,weg=null){
  const wege=objekte.filter(o=>!ohneWeg(o)),L=new Map(wege.map(o=>[o,linieVon(o)])),inseln=new Map(),teile=new Map();
  const fl=objekte.filter(o=>frei(o)&&nur(o)),alle=objekte.filter(frei).map(o=>({o,r:ringVon(o)}));
  for(const o of fl){const r=ringVon(o),l=wege.filter(w=>weg?w===weg||!o.ganz:!o.ganz);if(weg&&!nah(box(L.get(weg)||[[9e9,9e9]]),box(r),1e-3))continue;
    const t=maschen(r,l.map(w=>L.get(w)));if(t.length<2)continue;
    inseln.set(o,alle.filter(k=>k.o!==o&&insel(k.r,r)).map(k=>k.o));teile.set(o,t.map((q,i)=>({...o,id:i?neuId():o.id,name:i?'':o.name,stamm:o.stamm||o.id,geometrie:alsPolygon(q)})))}
  for(const [o,l] of inseln){if(!l.length)continue;const k=l.flatMap(i=>teile.get(i)||[i]).map(i=>({id:i.id,ring:ringVon(i),fest:true})); // Inseln behalten ihren Platz
    teile.set(o,teile.get(o).flatMap(t=>platziere(ringVon(t),k).x.map((q,i)=>({...t,id:i?neuId():t.id,name:i?'':t.name,geometrie:alsPolygon(q)}))))}
  return {n:teile.size,objekte:objekte.flatMap(o=>teile.get(o)||[o])};
}
/* Weg verschoben oder gelöscht: Teile, an denen er lag, mit ihren Geschwistern zusammenfügen und nur an den übrigen Wegen neu teilen.
   Verschieden bearbeitete Teile bleiben, wie sie sind. */
function ohneTeilung(objekte,alt,neuId){
  if(ohneWeg(alt))return objekte;const l=linieVon(alt),bl=box(l),an=q=>{for(let i=0;i+1<l.length;i++)if(kante(q,l[i],l[i+1]).d<ENDE+1)return true;return false};
  const gruppen=new Set();for(const o of objekte)if(frei(o)&&o.stamm&&!gruppen.has(o.stamm)){const r=ringVon(o);if(nah(box(r),bl,3e-4)&&r.some((p,i)=>{const q=r[(i+1)%r.length];return an(p)||an([(p[0]+q[0])/2,(p[1]+q[1])/2])}))gruppen.add(o.stamm)}
  if(!gruppen.size)return objekte;const vor=objekte,ganz=new Set();
  for(const g of gruppen)for(let weiter=true;weiter;){weiter=false;const f=objekte.filter(o=>frei(o)&&o.stamm===g&&!o.ganz);
    suche:for(const a of f)for(const b of f){if(a===b||b.name||b.notiz&&b.notiz!==a.notiz||a.art!==b.art||!!a.gatter!==!!b.gatter)continue;
      const r=vereine(ringVon(a),ringVon(b));if(!r)continue;const neu={...a,geometrie:alsPolygon(r)};ganz.delete(a);ganz.add(neu);
      objekte=objekte.filter(o=>o!==b).map(o=>o===a?neu:o);weiter=true;break suche}}
  if(!ganz.size)return vor;
  const e=anWegen(objekte.filter(o=>o.id!==alt.id),neuId,o=>ganz.has(o)).objekte,w=objekte.findIndex(o=>o.id===alt.id);
  if(w>=0)e.push(objekte[w]);return e;
}

/* ---------- Leere Stellen ---------- */
/* Was im Revier zu keiner Fläche gehört, an Wegen geteilt. Ergebnis: Ringe, große zuerst */
function leer(objekte,min=MIN,mitWegen=true){
  const gr=objekte.filter(o=>o.typ==='grenze').map(ringVon),fl=objekte.filter(o=>o.typ==='flaeche').map(ringVon);if(!gr.length)return [];
  const wege=mitWegen?objekte.filter(o=>!ohneWeg(o)).map(linieVon):[];
  return gr.flatMap(g=>fl.length?minus(g,fl):[{ring:g,loecher:[]}]).filter(e=>inhalt(e)>=min).flatMap(e=>{const t=wege.length?maschen(e.ring,wege):[e.ring];return t.length<2||!e.loecher.length?t:t.flatMap(r=>minus(r,e.loecher).map(x=>x.ring))})
    .filter(r=>m2(r)>=min).sort((a,b)=>m2(b)-m2(a));
}
/* Gemeinsame Kantenlänge eines Rings mit jeder Fläche, Kanten auf Wegen getrennt gezählt. -> [{o,frei,weg}], längste zuerst */
function anlieger(ring,objekte){
  const wege=objekte.filter(o=>!ohneWeg(o)).map(linieVon),f=objekte.filter(frei),k=knoten(ring,f.map(o=>[o.id,ringVon(o)])),aus=[];
  for(const o of f){const r=k.nb.get(o.id);if(!r)continue;const e={o,frei:0,weg:0},K=new Set();r.forEach((q,i)=>{const w=r[(i+1)%r.length];K.add(q+'>'+w);K.add(w+'>'+q)});
    k.ring.forEach((p,i)=>{const q=k.ring[(i+1)%k.ring.length];if(K.has(p+'>'+q))e[aufWeg(p,q,wege)?'weg':'frei']+=weit(p,q)});if(e.frei+e.weg>.5)aus.push(e)}
  return aus.sort((a,b)=>b.frei-a.frei||b.weg-a.weg);
}
function aufWeg(p,q,linien,tol=ANLIEGEND){const m=[(p[0]+q[0])/2,(p[1]+q[1])/2],b=box([p,q]);return linien.some(l=>nah(box(l),b,1e-4)&&[p,m,q].every(v=>{for(let i=0;i+1<l.length;i++)if(kante(v,l[i],l[i+1]).d<tol)return true;return false}))}
const wegLinien=objekte=>objekte.filter(o=>!ohneWeg(o)).map(linieVon);
/* Teile der leeren Stellen, die schmaler als breite Meter sind: Leere minus (Leere verkleinert und wieder vergrößert) */
function schmal(objekte,breite){
  const aus=[];
  for(const g of leerGanz(objekte)){
    const [y0,x0]=g.ring[0],mx=MY*Math.cos(y0*Math.PI/180),zu=r=>r.map(([y,x])=>({X:Math.round((x-x0)*mx*1e3),Y:Math.round((y-y0)*MY*1e3)})),von=p=>p.map(q=>[y0+q.Y/1e3/MY,x0+q.X/1e3/mx]);
    const pf=[g.ring,...g.loecher].map((r,i)=>{const p=zu(r);if(C.Clipper.Orientation(p)!==(i===0))p.reverse();return p});
    const um=(l,d)=>{const c=new C.ClipperOffset(2,100),o=new C.Paths();c.AddPaths(l,C.JoinType.jtMiter,C.EndType.etClosedPolygon);c.Execute(o,d*1e3);return o};
    const kern=um(pf,-breite/2),weit2=kern.length?um(kern,breite/2+.05):[];
    const c=new C.Clipper(C.Clipper.ioStrictlySimple|C.Clipper.ioPreserveCollinear),rund=p=>p.map(([y,x])=>({X:Math.round(x*F),Y:Math.round(y*F)})); // zurück in Grad, damit Ecken exakt bleiben
    const ox=Math.round(x0*F),oy=Math.round(y0*F),sch=l=>l.map(q=>({X:q.X-ox,Y:q.Y-oy}));
    c.AddPaths([g.ring,...g.loecher].map(r=>sch(rund(r))),C.PolyType.ptSubject,true);if(weit2.length)c.AddPaths(weit2.map(p=>sch(rund(von(p)))),C.PolyType.ptClip,true);
    const t=new C.PolyTree();c.Execute(C.ClipType.ctDifference,t,C.PolyFillType.pftEvenOdd,C.PolyFillType.pftNonZero);
    for(const e of C.JS.PolyTreeToExPolygons(t)){const zr=p=>p.map(q=>[RUND((q.Y+oy)/F),RUND((q.X+ox)/F)]),x={ring:zr(e.outer),loecher:e.holes.map(zr)};if(x.ring.length>2&&inhalt(x)>.5)aus.push(x)}
  }
  return aus;
}
const leerGanz=objekte=>{const fl=objekte.filter(o=>o.typ==='flaeche').map(ringVon);return fl.length?objekte.filter(o=>o.typ==='grenze').flatMap(g=>minus(ringVon(g),fl)):[]};
/* Schmale Lücken an Wegen und dort zerlegen, wo der Nachbar wechselt, jedes Stück bekommt der Nachbar mit der längsten Kante */
function schliesse(objekte,breite){
  const start=schmal(objekte,breite),ms=start.reduce((s,e)=>s+inhalt(e),0);let offen=[];
  for(const e of start){
    const r=e.ring,rand=[r,...e.loecher],f=objekte.filter(frei).map(o=>[o.id,ringVon(o)]),k=knoten(r,f,.1),w=k.ring,wer=[];
    w.forEach((p,i)=>{const q=w[(i+1)%w.length];let id='';for(const [n,x] of k.nb)if(x.some((v,j)=>{const u=x[(j+1)%x.length];return gleich(v,p)&&gleich(u,q)||gleich(v,q)&&gleich(u,p)})){id=n;break}wer.push(id)});
    const schn=[]; // vom Wechselpunkt zur nächsten gegenüberliegenden Kante
    w.forEach((p,i)=>{const vor=(i+w.length-1)%w.length;if(wer[vor]===wer[i])return;let d=breite*1.5,z=null;
      w.forEach((a,j)=>{if(j===i||j===vor)return;const b=w[(j+1)%w.length],c=kante(p,a,b);if(c.d<.3||c.d>=d)return;const y=[a[0]+c.t*(b[0]-a[0]),a[1]+c.t*(b[1]-a[1])];if(!drin(w,[(p[0]+y[0])/2,(p[1]+y[1])/2]))return;d=c.d;z=y});if(z)schn.push([p,z])});
    let t=maschen(w,[...wegLinien(objekte),...schn],{ende:0,anliegend:.02,klein:.3,schmal:0});
    if(e.loecher.length)t=t.flatMap(x=>minus(x,e.loecher).map(y=>y.ring));offen.push(...t);
  }
  let n=0;
  for(let weiter=true;weiter&&offen.length;){weiter=false;const rest=[];
    for(const r of offen){let fertig=false;
      for(const a of anlieger(r,objekte)){const v=naht2(ringVon(a.o),r);if(!v)continue;objekte=objekte.map(o=>o===a.o?{...o,geometrie:alsPolygon(v)}:o);fertig=weiter=true;n++;break}
      if(!fertig)rest.push(r)}
    offen=rest}
  return {objekte,n,m2:ms,rest:offen.reduce((s,r)=>s+m2(r),0)};
}
const naht2=(a,b)=>{const v=vereine(a,b,.1);return v&&m2(v)>m2(a)+m2(b)-Math.max(1,m2(b)*.1)?v:null};
aus.Flaechen={maschen,anWegen,ohneTeilung,leer,anlieger,aufWeg,wegLinien,schmal,schliesse,knoten,platziere,stoert,insel,vereine,minus,schnitt,m2,box,kante,gleich,MIN};
})(typeof window==='undefined'?globalThis:window);
