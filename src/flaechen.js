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
function vereine(a,b){ // zwei anliegende Flächen, null wenn sie sich nicht an einer Kante berühren
  const k=knoten(a,[['b',b]],2.5),n=k.nb.get('b');if(!n)return null;const r=plus([k.ring,n]);return r.length===1?r[0].ring:null;
}
aus.Flaechen={knoten,platziere,stoert,insel,vereine,minus,schnitt,m2,box,kante,gleich,MIN};
})(typeof window==='undefined'?globalThis:window);
