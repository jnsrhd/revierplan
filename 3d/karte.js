/* 3D-Nebenkarte. Liest den Revierplan aus dem Browser-Speicher der App und rechnet alles auf dem Gerät. */
{
const $=i=>document.getElementById(i),T=THREE,E=Erkennung,KEY='revierplan.v1';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const lies=()=>{try{const d=JSON.parse(localStorage.getItem(KEY));return d&&Array.isArray(d.objekte)?d:null}catch{return null}};
const ring=o=>o.geometrie.coordinates[0].slice(0,-1).map(([x,y])=>[y,x]);
const grenzen=d=>d.objekte.filter(o=>o.typ==='grenze').map(ring);
const offen=o=>o.quelle==='vorschlag'&&o.angelegt===o.geaendert; // Vorschlag, den niemand angefasst hat
const info=(t,x='',html='')=>{delete $('titel').dataset.start;$('titel').textContent=t;$('text').textContent=x;$('text').hidden=!x;$('extra').innerHTML=html;$('info').hidden=false};
const haText=h=>h.toLocaleString('de-DE',{maximumFractionDigits:h<10?1:0})+' ha';

/* ---------- Ergebnis auf dem Gerät merken ---------- */
const db=()=>new Promise((ok,nein)=>{const r=indexedDB.open('revier3d',1);r.onupgradeneeded=()=>r.result.createObjectStore('a');r.onsuccess=()=>ok(r.result);r.onerror=()=>nein(r.error)});
const ablage=async(art,...a)=>{const d=await db();return new Promise((ok,nein)=>{const q=d.transaction('a',art==='get'?'readonly':'readwrite').objectStore('a')[art](...a);q.onsuccess=()=>ok(q.result);q.onerror=()=>nein(q.error)}).finally(()=>d.close())};

/* ---------- Höhen ---------- */
async function hoehen(R){
  const c=Math.max(8,Math.max(R.W,R.H)/320),nx=Math.round(R.W/c)+1,ny=Math.round(R.H/c)+1,Z=15,n=2**Z*512,T=new Map(),rad=Math.PI/180;
  const px=(x,y)=>{const [la,lo]=R.ll(x,y);return [(lo+180)/360*n-.5,(1-Math.asinh(Math.tan(la*rad))/Math.PI)/2*n-.5]};
  const [a,b]=px(-R.W/2,R.H/2),[d,e]=px(R.W/2,-R.H/2),k=[];for(let x=Math.floor(a/512);x<=Math.floor((d+1)/512);x++)for(let y=Math.floor(b/512);y<=Math.floor((e+1)/512);y++)k.push([x,y]);
  let i=0;await Promise.all(Array.from({length:6},async()=>{while(i<k.length){const [x,y]=k[i++];
    const r=await fetch(`https://tiles.mapterhorn.com/${Z}/${x}/${y}.webp`);if(!r.ok)throw Error('Die Höhen lassen sich nicht laden.');
    const bl=await r.blob(),im=await createImageBitmap(bl,{colorSpaceConversion:'none',premultiplyAlpha:'none'}).catch(()=>createImageBitmap(bl)),cv=document.createElement('canvas');cv.width=cv.height=512;
    const g=cv.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0);im.close?.();const q=g.getImageData(0,0,512,512).data,h=new Float32Array(262144);for(let m=0;m<262144;m++)h[m]=q[4*m]*256+q[4*m+1]+q[4*m+2]/256-32768;T.set(x+'/'+y,h)}}));
  const w=(x,y)=>T.get(Math.floor(x/512)+'/'+Math.floor(y/512))[(y%512)*512+x%512],h=new Uint16Array(nx*ny);
  for(let j=0;j<ny;j++)for(let m=0;m<nx;m++){const [x,y]=px(-R.W/2+m/(nx-1)*R.W,R.H/2-j/(ny-1)*R.H);let s=0;for(const u of [-1.5,0,1.5])for(const v of [-1.5,0,1.5])s+=w(Math.max(Math.floor(a/512)*512,Math.round(x+u)),Math.max(Math.floor(b/512)*512,Math.round(y+v)));h[j*nx+m]=Math.round((s/9+500)*10)} // Dezimeter, plus 500 m gegen negative Werte
  return {h,nx,ny};
}

/* ---------- Aussehen der Flächen: Bodenfarbe und Bewuchs [Modell, Anteil, Höhe von, bis] ---------- */
const wald=(b,...m)=>({b,m}),STIL={
 'Nadelwald':wald('#4f7a50',['fichte',1,15,23]),'Fichtenbestand':wald('#4a704a',['fichte',1,18,26]),'Weißtanne':wald('#4a7558',['fichte',1,16,24]),'Douglasie':wald('#507a55',['fichte',1,22,30]),
 'Kiefernwald':wald('#8a9a62',['kiefer',.9,16,22]),'Lärchenpflanzung':wald('#a3a860',['laerche',.9,10,18]),
 'Buchenwald':wald('#8a9a55',['laub',.95,18,26]),'Eichenwald':wald('#849a50',['laub',.8,18,24]),'Laubmischwald':wald('#799e4e',['laub',.95,13,21]),'Birke und Weichlaubholz':wald('#9db85f',['birke',.95,11,17]),'Mischwald':wald('#69904c',['laub',.55,14,21],['fichte',.45,15,22]),
 'Stangenholz':wald('#87a055',['laub',1,9,12]),'Altholz':wald('#8d9a58',['laub',.65,24,31]),'Dickung':wald('#7f9c4e',['busch',.5,5,8],['jung',.5,5,8]),'Einstand oder Ruhezone':wald('#7a9650',['busch',.6,5,8],['jung',.4,5,9]),
 'Kultur oder Anpflanzung':wald('#a9c078',['jung',.85,3,5.5]),'Naturverjüngung':wald('#9eb862',['busch',.55,2.5,4.5],['jung',.15,3,5]),'Kahlfläche oder Windwurf':wald('#cdc284',['stubben',.12,1,1.5],['busch',.08,2,3]),
 'Schneise':wald('#b9cf7a'),'Wildacker':{b:'#d3c65a',r:1,m:[]},'Wildwiese':wald('#86d050'),'Wiese oder Weide':wald('#8ec85c'),'Brache oder Blühfläche':wald('#c3cc78',['busch',.06,1.5,2.5]),'Hecke oder Feldgehölz':wald('#8aa850',['busch',.95,4,7]),'Streuobstwiese':wald('#98cc62',['laub',.45,6,8]),
 'Getreide':{b:'#e6cf74',r:1,m:[]},'Mais':{b:'#b3b948',r:1,m:[]},'Raps':{b:'#efe23c',r:1,m:[]},'Rüben':{b:'#8fa64e',r:1,m:[]},'Kartoffeln':{b:'#a59a62',r:1,m:[]},'Luzerne oder Klee':{b:'#8fb867',r:1,m:[]},'Sonstiges Feld':{b:'#e2cd76',r:1,m:[]},
 'Gewässer':wald('#4a96be'),'Moor oder Feuchtfläche':wald('#8aa07a',['schilf',.25,1.5,2.5]),'Schilf':wald('#a9b46c',['schilf',1,2,3.5]),'Steinbruch oder Fels':wald('#a8a49a'),'Bebauung oder Hof':wald('#c4c4ba')};
const NAME=[...E.ART,'Gewässer','Ortschaft'];STIL['Ortschaft']=wald('#c4c4ba',['laub',.1,5,9]);
const OHNE=new Set(['Nachbarrevier','Eingegatterte Fläche','Sonstige Fläche']); // sagen nichts über den Bewuchs
const WEG={'Straße':[6,'#f1eee4'],'Hauptwirtschaftsweg':[4.6,'#efe7d2'],'Wirtschaftsweg':[3.4,'#e6dbbf'],'Fußweg':[1.8,'#d9cba6'],'Rückegasse':[2.6,'#c0ae82'],'Pirschpfad':[1.5,'#d2c094'],'Sonstiger Weg':[2.6,'#e0d4b4']};
const wegArt=a=>/stra(ß|ss)e/i.test(a)?'Straße':WEG[a]?a:'Sonstiger Weg';

/* ---------- Szene ---------- */
let szene,kamera,bild,strg,bereit=false,geplant=false;
const male=()=>{if(!geplant&&bereit){geplant=true;requestAnimationFrame(()=>{geplant=false;zeichne()})}};let zeichne=()=>{};
function buehne(){
  szene=new T.Scene();kamera=new T.PerspectiveCamera(38,1,10,14000);
  bild=new T.WebGLRenderer({canvas:$('c'),antialias:true,alpha:true});bild.setPixelRatio(Math.min(2,devicePixelRatio||1));bild.outputEncoding=T.sRGBEncoding;
  strg=new T.OrbitControls(kamera,$('c'));strg.maxPolarAngle=1.45;strg.minDistance=70;strg.enableDamping=false;strg.screenSpacePanning=false;
}
function zeigeKarte(daten,erg){
  const R=E.rahmenAus(erg.rahmen),{W,H,s}=R,knx=R.nx,kny=R.ny,{h:roh,nx,ny}=erg.hoehe;
  const zu=q=>R.xy(...q),gr=grenzen(daten).map(r=>r.map(zu)),pkt=o=>zu([o.geometrie.coordinates[1],o.geometrie.coordinates[0]]);
  szene.traverse(o=>{o.geometry?.dispose();if(o.material){o.material.map?.dispose();o.material.dispose()}});while(szene.children.length)szene.remove(szene.children[0]);
  szene.add(new T.HemisphereLight(0xffffff,0x9a8f70,.72));const sonne=new T.DirectionalLight(0xfff2d8,.62);sonne.position.set(-900,1300,-700);szene.add(sonne);
  strg.maxDistance=Math.max(W,H)*3.2;
  let tief=1e9;for(const h of roh)tief=Math.min(tief,h);
  let faktor=2;const h0=(i,j)=>(roh[j*nx+i]-tief)/10;
  const ueber=(x,y)=>{ // genau auf den Dreiecken des Geländes, damit Wege nicht einsinken
    const u=Math.min(nx-1.0001,Math.max(0,(x+W/2)/W*(nx-1))),v=Math.min(ny-1.0001,Math.max(0,(H/2-y)/H*(ny-1))),a=Math.floor(u),b=Math.floor(v),p=u-a,q=v-b;
    return p+q<=1?h0(a,b)+p*(h0(a+1,b)-h0(a,b))+q*(h0(a,b+1)-h0(a,b)):h0(a+1,b+1)+(1-p)*(h0(a,b+1)-h0(a+1,b+1))+(1-q)*(h0(a+1,b)-h0(a+1,b+1))};
  const Y=(x,y)=>ueber(x,y)*faktor,nn=(x,y)=>Math.round(ueber(x,y)+tief/10-500);
  const drin=(g,x,y)=>{let d=false;for(let i=0,j=g.length-1;i<g.length;j=i++)if(g[i][1]>y!==g[j][1]>y&&x<(g[j][0]-g[i][0])*(y-g[i][1])/(g[j][1]-g[i][1])+g[i][0])d=!d;return d},innen=(x,y)=>gr.some(g=>drin(g,x,y));

  // Flächen des Nutzers liegen über der Erkennung
  const arten=[...NAME],nr=a=>{let i=arten.indexOf(a);if(i<0){arten.push(a);i=arten.length-1}return i},K=Uint8Array.from(erg.K);
  const fl=daten.objekte.filter(o=>o.typ==='flaeche').map(o=>({o,r:ring(o).map(zu)}));
  for(const {o,r} of fl)if(!OHNE.has(o.art)&&STIL[o.art])E.fuelle(R,[r],K,nr(o.art));

  // Bodenbild
  const TW=Math.min(2048,Math.round(W/1.1)),TH=Math.round(TW*H/W),cv=document.createElement('canvas');cv.width=TW;cv.height=TH;
  const g=cv.getContext('2d'),I=g.createImageData(TW,TH),D=I.data,rgb=arten.map(a=>{const f=new T.Color(STIL[a]?.b||'#c8c8b8');return [f.r*255,f.g*255,f.b*255]});
  const rk=(i,j)=>K[Math.min(kny-1,Math.max(0,j))*knx+Math.min(knx-1,Math.max(0,i))],gew=new Float32Array(arten.length);
  for(let y=0;y<TH;y++){const v=(y+.5)/TH*kny-.5,b=Math.floor(v);for(let x=0;x<TW;x++){const u=(x+.5)/TW*knx-.5,a=Math.floor(u),k00=rk(a,b);let k=k00;
    if(k00!==rk(a+1,b)||k00!==rk(a,b+1)||k00!==rk(a+1,b+1)||k00!==rk(a-1,b)||k00!==rk(a,b-1)||k00!==rk(a+2,b)||k00!==rk(a,b+2)){ // weiche Ränder
      gew.fill(0);let m=0;for(let j=b-1;j<=b+2;j++)for(let i=a-1;i<=a+2;i++){const d=(u-i)**2+(v-j)**2,q=rk(i,j);if(d<4){gew[q]+=(4-d)**2;if(gew[q]>m){m=gew[q];k=q}}}}
    const f=rgb[k],p=4*(y*TW+x),z=Math.sin(x*12.9898+y*78.233)*43758.5453,n=.985+.03*(z-Math.floor(z));D[p]=f[0]*n;D[p+1]=f[1]*n;D[p+2]=f[2]*n;D[p+3]=255}}
  g.putImageData(I,0,0);
  const m2=TW/W,pfad=r=>{g.beginPath();r.forEach(([x,y],i)=>g[i?'lineTo':'moveTo']((x+W/2)*m2,(H/2-y)*m2));g.closePath()};
  for(const {o,r} of fl){const st=STIL[o.art];if(!st||OHNE.has(o.art))continue;pfad(r);g.fillStyle=st.b;g.fill();
    if(st.r){g.save();g.clip();g.strokeStyle='#0000001c';g.lineWidth=2.2;const xs=r.map(q=>(q[0]+W/2)*m2),ys=r.map(q=>(H/2-q[1])*m2),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);g.beginPath();for(let t=x0-(y1-y0);t<x1;t+=6){g.moveTo(t,y0);g.lineTo(t+(y1-y0)*.4,y1)}g.stroke();g.restore()}}
  const boden=new T.CanvasTexture(cv);

  // Gelände und Sockel
  const geo=new T.PlaneGeometry(W,H,nx-1,ny-1);geo.rotateX(-Math.PI/2);const stoff=new T.MeshLambertMaterial({color:0xffffff}),land=new T.Mesh(geo,stoff);szene.add(land);
  const sockel=new T.Mesh(new T.BufferGeometry(),new T.MeshLambertMaterial({color:0x8a6b4c,side:T.DoubleSide}));szene.add(sockel);
  const rand=[];for(let i=0;i<nx;i++)rand.push([i,0]);for(let j=1;j<ny;j++)rand.push([nx-1,j]);for(let i=nx-2;i>=0;i--)rand.push([i,ny-1]);for(let j=ny-2;j>=0;j--)rand.push([0,j]);
  const fein=(p,d=6)=>{const o=[];p.forEach((q,i)=>{if(!i)return o.push(q);const a=p[i-1],n=Math.max(1,Math.ceil(Math.hypot(q[0]-a[0],q[1]-a[1])/d));for(let k=1;k<=n;k++)o.push([a[0]+(q[0]-a[0])*k/n,a[1]+(q[1]-a[1])*k/n])});return o};
  const teil=(o,v,ix)=>{o.setAttribute('position',new T.Float32BufferAttribute(v,3));o.setIndex(ix);o.computeVertexNormals();o.computeBoundingSphere()};
  function wand(linien,unten,oben,o){const v=[],ix=[],a=[];for(const l of linien){const b=v.length/3;l.forEach(([x,y],i)=>{v.push(x,unten(x,y),-y,x,oben(x,y),-y);a.push(0,1);const k=b+2*i;if(i)ix.push(k-2,k-1,k,k,k-1,k+1)})}teil(o,v,ix);o.setAttribute('o',new T.Float32BufferAttribute(a,1))}
  function baender(linien,o,hoch){const v=[],ix=[]; // [Punkte, Breite, gestrichelt]
    for(const [p0,br,strich] of linien){const p=fein(p0,strich?5:6),n=p.length,b=v.length/3;if(n<2)continue;
      p.forEach(([x,y],i)=>{const a=p[Math.max(0,i-1)],q=p[Math.min(n-1,i+1)],l=Math.hypot(q[0]-a[0],q[1]-a[1])||1,nx=-(q[1]-a[1])/l*br/2,ny=(q[0]-a[0])/l*br/2;for(const t of [1,0,-1])v.push(x+t*nx,Y(x+t*nx,y+t*ny)+hoch,-(y+t*ny));
        if(i&&!(strich&&i%4>1)){const k=b+3*i;ix.push(k-3,k-2,k,k,k-2,k+1,k-2,k-1,k+1,k+1,k-1,k+2)}})}
    teil(o,v,ix)}
  const kappe=(p,d=12)=>{const o=[];let l=[];for(const c of fein(p,d)){if(Math.abs(c[0])<W/2-3&&Math.abs(c[1])<H/2-3)l.push(c);else{if(l.length>1)o.push(l);l=[]}}if(l.length>1)o.push(l);return o};
  const aufbauten=[],neu=(farbe,linien,stufe,hoch,durch)=>{if(!linien.length)return;const m=new T.Mesh(new T.BufferGeometry(),new T.MeshLambertMaterial({color:farbe,depthTest:!durch,transparent:!!durch,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-stufe,polygonOffsetUnits:-4*stufe}));m.material.color.convertSRGBToLinear();m.renderOrder=stufe;szene.add(m);aufbauten.push(()=>baender(linien,m.geometry,hoch))};

  // Wege: eigene Einträge gehen vor, die amtliche Karte füllt den Rest
  const eigene=daten.objekte.filter(o=>o.typ==='weg').map(o=>({o,p:o.geometrie.coordinates.map(([x,y])=>zu([y,x]))})),hatKarte=eigene.some(w=>w.o.quelle==='karte');
  const zelle=(x,y)=>Math.floor(x/20)+'/'+Math.floor(y/20),besetzt=new Set();for(const w of eigene)if(w.o.art!=='Schneise')for(const [x,y] of fein(w.p,8))for(const a of [-9,0,9])for(const b of [-9,0,9])besetzt.add(zelle(x+a,y+b));
  const nachFarbe={},weg=(art,p)=>{const [b,f]=WEG[wegArt(art)];(nachFarbe[f]??=[]).push([p,b*1.25])},bahn=[],bach=[],sperr=[];
  for(const q of erg.karte){if(q.typ!==2)continue;for(const t of q.teile.flatMap(t=>kappe(t))){
    if(q.ebene==='Gewaesserlinie'){if(q.art==='Gewässerachse')bach.push([t,2.6])}
    else if(/bahn/i.test(q.art))bahn.push([t,2.6]);
    else{let l=[];const ab=()=>{if(l.length>1)weg(q.art,l);l=[]};for(const c of fein(t,12)){if(besetzt.has(zelle(...c))||hatKarte&&innen(...c))ab();else l.push(c)}ab()}}}
  const schneisen=eigene.filter(w=>w.o.art==='Schneise').flatMap(w=>kappe(w.p).map(p=>({o:w.o,p})));for(const w of eigene)if(w.o.art!=='Schneise')for(const l of kappe(w.p))weg(w.o.art,l);
  const breite=w=>Math.min(60,Math.max(1,+w.o.breite||6));
  neu('#b9cf7a',schneisen.filter(w=>!w.o.geplant).map(w=>[w.p,breite(w)]),1,.25);
  neu('#4a96be',bach,2,.3);for(const f in nachFarbe)neu(f,nachFarbe[f],3,.4);neu('#5a5450',bahn,4,.5);
  neu('#ff9f0a',schneisen.filter(w=>w.o.geplant).flatMap(w=>{const b=breite(w)/2,p=fein(w.p,8),n=p.length,v=t=>p.map(([x,y],i)=>{const a=p[Math.max(0,i-1)],q=p[Math.min(n-1,i+1)],l=Math.hypot(q[0]-a[0],q[1]-a[1])||1;return [x-t*(q[1]-a[1])/l*b,y+t*(q[0]-a[0])/l*b]});return [[v(1),1.8,1],[v(-1),1.8,1]]}),10,.8,true); // geplante Schneisen scheinen durch die Bäume

  // Grenze: Band am Boden und leuchtender Vorhang
  const zuRing=r=>fein([...r,r[0]],8);neu('#ff4a14',gr.map(r=>[[...r,r[0]],8]),6,1);
  const vorhang=new T.Mesh(new T.BufferGeometry(),new T.ShaderMaterial({transparent:true,side:T.DoubleSide,depthWrite:false,vertexShader:'attribute float o;varying float v;void main(){v=o;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying float v;void main(){gl_FragColor=vec4(1.,.35,.12,.5*(1.-v));}'}));vorhang.renderOrder=9;szene.add(vorhang);

  const flach=new T.MeshLambertMaterial({vertexColors:true}),M=new T.Matrix4(),Q=new T.Quaternion(),O=new T.Vector3(0,1,0),P=new T.Vector3(),S=new T.Vector3(),C=new T.Color();
  const viele=(geom,l,setz,gruppe=szene)=>{if(!l.length)return;const m=new T.InstancedMesh(geom,flach,l.length);m.frustumCulled=false;l.forEach((q,i)=>m.setColorAt(i,C.setScalar(q.f||1)));gruppe.add(m);aufbauten.push(()=>{l.forEach((q,i)=>{setz(q);m.setMatrixAt(i,M)});m.instanceMatrix.needsUpdate=true})};
  // Zäune um Gatter
  const pf=[],latten=[];for(const {o,r} of fl)if(o.gatter||o.art==='Eingegatterte Fläche'){const l=fein([...r,r[0]],9);latten.push(l);pf.push(...l.map(([x,y])=>({x,y})))}
  if(pf.length){viele(new T.BoxGeometry(.7,5,.7).translate(0,2.5,0).toNonIndexed(),pf,q=>M.makeTranslation(q.x,Y(q.x,q.y),-q.y));szene.children.at(-1).material=new T.MeshLambertMaterial({color:0x6b4a2c});
    for(const z of [1.5,3,4.4]){const m=new T.Mesh(new T.BufferGeometry(),new T.MeshLambertMaterial({color:0x8a6238,side:T.DoubleSide}));szene.add(m);aufbauten.push(()=>wand(latten,(x,y)=>Y(x,y)+z-.25,(x,y)=>Y(x,y)+z+.25,m.geometry))}}

  // Bewuchs: gleichmäßig verteilt mit fester Zufallszahl je Platz, damit die Karte immer gleich aussieht
  const fs=2.5,fx=Math.ceil(W/fs),fy=Math.ceil(H/fs),frei=new Uint8Array(fx*fy).fill(1);
  const sperre=(p,r)=>{for(const [x,y] of fein(p,2.5))for(let j=Math.floor((H/2-y-r)/fs);j<=Math.floor((H/2-y+r)/fs);j++)for(let i=Math.floor((x-r+W/2)/fs);i<=Math.floor((x+r+W/2)/fs);i++)if(i>=0&&j>=0&&i<fx&&j<fy&&Math.hypot(-W/2+(i+.5)*fs-x,H/2-(j+.5)*fs-y)<=r+1)frei[j*fx+i]=0};
  for(const f in nachFarbe)for(const [p,b] of nachFarbe[f])sperre(p,b/2+1.5);for(const [p] of [...bach,...bahn])sperre(p,2.5);for(const w of schneisen)if(!w.o.geplant)sperre(w.p,breite(w)/2+1.5);
  const haeuser=[];
  for(const q of erg.karte){if(q.typ!==3||q.ebene!=='Gebaeudeflaeche')continue;const r=q.teile[0];if(!r||r.length<3)continue;
    let b=null;for(let i=0;i<r.length;i++){const a=r[i],c=r[(i+1)%r.length],l=Math.hypot(c[0]-a[0],c[1]-a[1]);if(l<1)continue;const co=(c[0]-a[0])/l,si=(c[1]-a[1])/l,u=r.map(([x,y])=>x*co+y*si),v=r.map(([x,y])=>-x*si+y*co),u0=Math.min(...u),u1=Math.max(...u),v0=Math.min(...v),v1=Math.max(...v),f=(u1-u0)*(v1-v0);if(!b||f<b.fl)b={fl:f,l:u1-u0,t:v1-v0,w:Math.atan2(si,co),x:(u0+u1)/2*co-(v0+v1)/2*si,y:(u0+u1)/2*si+(v0+v1)/2*co}}
    if(!b||b.fl<25||Math.abs(b.x)>W/2||Math.abs(b.y)>H/2||haeuser.some(h=>Math.hypot(h.x-b.x,h.y-b.y)<4))continue;if(b.l<b.t)[b.l,b.t,b.w]=[b.t,b.l,b.w+Math.PI/2];haeuser.push(b);E.fuelle(R,q.teile,frei,0,fs,fx,fy)}
  const ansitze=daten.objekte.filter(o=>o.typ==='ansitz').map(o=>{const [x,y]=pkt(o);return {o,x,y}});for(const a of ansitze)sperre([[a.x,a.y],[a.x+.1,a.y]],12);
  const zufall=(a,b)=>{let t=Math.imul(a^0x9e3779b9,0x85ebca6b)^Math.imul(b+7919,0xc2b2ae35);return ()=>{t=t+0x6d2b79f5|0;let q=Math.imul(t^t>>>15,1|t);q=q+Math.imul(q^q>>>7,61|q)^q;return ((q^q>>>14)>>>0)/4294967296}};
  const dicht=Math.max(1,Math.sqrt(W*H/3.4e6)),pflanzen={};
  for(const [ab0,wo] of [[9.5,true],[15,false]]){const ab=ab0*dicht;for(let j=0;j<H/ab;j++)for(let i=0;i<W/ab;i++){const z=zufall(i+(wo?0:5e4),j),x=-W/2+(i+.5+.84*(z()-.5))*ab,y=H/2-(j+.5+.84*(z()-.5))*ab;if(Math.abs(x)>W/2-2||Math.abs(y)>H/2-2||innen(x,y)!==wo)continue;
    if(!frei[Math.floor((H/2-y)/fs)*fx+Math.floor((x+W/2)/fs)])continue;const st=STIL[arten[K[Math.floor((H/2-y)/s)*knx+Math.floor((x+W/2)/s)]]];if(!st)continue;
    let a=z();for(const [m,t,von,bis] of st.m){if(a<t){const f=.86+.28*z();(pflanzen[m]??=[]).push({x,y,g:(von+(bis-von)*z())*1.3,w:z()*6.3,f:wo?f:f*.9});break}a-=t}}}
  const gruen=new T.Group();szene.add(gruen);
  for(const m in pflanzen)viele(Modelle.BAUM[m](),pflanzen[m],q=>{Q.setFromAxisAngle(O,q.w);M.compose(P.set(q.x,Y(q.x,q.y)-.3,-q.y),Q,S.set(q.g,q.g,q.g))},gruen);
  viele(Modelle.HAUS(),haeuser,q=>{Q.setFromAxisAngle(O,q.w);M.compose(P.set(q.x,Y(q.x,q.y)-1,-q.y),Q,S.set(q.l,Math.min(14,7+q.t*.25),q.t))},gruen);

  // Ansitze als Modelle, Blick vom nächsten Weg weg ist nicht bekannt, also nach Norden
  const mg={};for(const a of ansitze){const art=Modelle.ANSITZ[a.o.art]?a.o.art:'Sonstiger Ansitz';mg[art]??=Modelle.ANSITZ[art]();a.m=new T.Mesh(mg[art],flach);szene.add(a.m);aufbauten.push(()=>a.m.position.set(a.x,Y(a.x,a.y),-a.y))}

  function aufbau(){const p=geo.attributes.position;for(let i=0;i<roh.length;i++)p.setY(i,(roh[i]-tief)/10*faktor);p.needsUpdate=true;geo.computeVertexNormals();geo.computeBoundingSphere();
    wand([rand.map(([i,j])=>[i/(nx-1)*W-W/2,H/2-j/(ny-1)*H])],()=>-W*.03,Y,sockel.geometry);wand(gr.map(zuRing),Y,(x,y)=>Y(x,y)+36,vorhang.geometry);for(const f of aufbauten)f()}

  // Schilder
  const schilder=[];$('schilder').textContent='';let gewaehlt=null;
  const waehl=(b,t,x,y,zusatz,html)=>{gewaehlt?.classList.remove('an');gewaehlt=b;b?.classList.add('an');info(t,[...zusatz,nn(x,y)+' m über NN'].filter(Boolean).join(', '),html)};
  const oeffne=id=>`<div class="k"><a href="../#o=${encodeURIComponent(id)}">In der Karte bearbeiten</a></div>`;
  const pin=(k,name,x,y,zus,id,a)=>{const b=document.createElement('button');b.className='pin '+k;b.append(document.createElement('i'));if(a){const t=document.createElement('b');t.textContent=name;b.append(t)}b.setAttribute('aria-label',name);b.onclick=()=>waehl(b,name,x,y,zus,oeffne(id));$('schilder').append(b);schilder.push({b,x,y,pin:true,a})};
  const imBild=(x,y)=>Math.abs(x)<W/2&&Math.abs(y)<H/2;
  for(const e of daten.ereignisse||[]){const [x,y]=pkt(e);if(imBild(x,y))pin(e.art==='strecke'?'strecke':'sichtung',e.wildart||'Sichtung',x,y,[e.art==='strecke'?'erlegt':'gesehen',e.zeit?new Date(e.zeit).toLocaleDateString('de-DE'):''],e.id)}
  for(const o of daten.objekte)if(o.typ==='ort'){const [x,y]=pkt(o);if(imBild(x,y))pin('ort',o.name||o.art,x,y,[o.name?o.art:''],o.id)}
  for(const a of ansitze)if(imBild(a.x,a.y))pin('ansitz',a.o.name||a.o.art,a.x,a.y,[a.o.name?a.o.art:''],a.o.id,a);
  const gehabt=new Set();for(const q of erg.karte)if(q.name&&!gehabt.has(q.name)&&(q.ebene==='Gewaesserflaeche'||q.ebene==='Name_Punkt'&&q.art==='Ort')){const t=q.teile[0],x=t.reduce((a,c)=>a+c[0],0)/t.length,y=t.reduce((a,c)=>a+c[1],0)/t.length;if(!imBild(x,y))continue;gehabt.add(q.name);const b=document.createElement('span');b.className='ortsname';b.textContent=q.name;$('schilder').append(b);schilder.push({b,x,y})}
  let pins=true;
  zeichne=()=>{
    const w=innerWidth,h=innerHeight,f=h/2/Math.tan(19*Math.PI/180),belegt=[];
    for(const s of schilder){const a=s.a;if(a){const d=kamera.position.distanceTo(P.set(s.x,Y(s.x,s.y),-s.y)),g=Math.max(1.5,46*d/f/6);a.nah=g<7;a.m.visible=pins&&a.nah;a.m.scale.setScalar(g);s.b.classList.toggle('nah',a.nah);s.hoch=a.nah?g*3:12;if(a.nah)s.b.lastChild.style.top=24+g*3.2*f/d+'px'}}
    bild.render(szene,kamera);
    for(const s of schilder){P.set(s.x,Y(s.x,s.y)+(s.hoch??12),-s.y).project(kamera);let ok=P.z<1&&Math.abs(P.x)<1.1&&Math.abs(P.y)<1.1&&(!s.pin||pins);const x=(P.x+1)/2*w,y=(1-P.y)/2*h;
      if(ok&&!s.pin){const br=s.b.textContent.length*7+8;ok=!belegt.some(r=>Math.abs(r[0]-x)<br&&Math.abs(r[1]-y)<20);if(ok)belegt.push([x,y])}
      s.b.hidden=!ok;if(ok)s.b.style.transform=`translate(${x}px,${y}px)`+(s.pin?'':' translate(-50%,-50%)')}
    const a=strg.getAzimuthalAngle()*180/Math.PI;for(const i of ['nadel','nadel2'])$(i).setAttribute('transform',`rotate(${a} 12 12)`);$('oben').setAttribute('aria-pressed',strg.getPolarAngle()<.05);
  };
  const baumAn=a=>{gruen.visible=a;$('baum').setAttribute('aria-pressed',a);male()};

  // Oberfläche: Modell, Luftbild, Satellit
  const tex={modell:boden};let flaeche='modell';
  async function luftbild(){const n0=2**19*256,mpp=40075016.7*Math.cos(R.lat0*Math.PI/180)/n0,z=Math.max(13,Math.min(19,19-Math.ceil(Math.log2(W/2048/mpp)))),n=2**z*256,px=(x,y)=>{const [la,lo]=R.ll(x,y);return [(lo+180)/360*n,(1-Math.asinh(Math.tan(la*Math.PI/180))/Math.PI)/2*n]};
    const [a,b]=px(-W/2,H/2),[c,d]=px(W/2,-H/2),q=document.createElement('canvas');q.width=Math.round(c-a);q.height=Math.round(d-b);const g=q.getContext('2d'),l=[];g.fillStyle='#99a';g.fillRect(0,0,q.width,q.height);
    for(let x=Math.floor(a/256);x<=c/256;x++)for(let y=Math.floor(b/256);y<=d/256;y++)l.push([x,y]);let gut=0;
    await Promise.all(l.map(([x,y])=>new Promise(ok=>{const i=new Image();i.crossOrigin='anonymous';i.onload=()=>{g.drawImage(i,x*256-a,y*256-b);gut++;ok()};i.onerror=ok;i.src=`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`})));
    if(!gut)throw Error('Das Luftbild braucht Empfang.');return new T.CanvasTexture(q)}
  function satellit(){const q=document.createElement('canvas');q.width=knx;q.height=kny;const g=q.getContext('2d'),I=g.createImageData(knx,kny);for(let i=0;i<knx*kny;i++){for(let c=0;c<3;c++)I.data[4*i+c]=erg.bild[3*i+c];I.data[4*i+3]=255}g.putImageData(I,0,0);return new T.CanvasTexture(q)}
  async function oberflaeche(n){try{tex[n]??=n==='luftbild'?await luftbild():satellit()}catch(e){return info(e.message)}
    const t=tex[n];t.encoding=T.sRGBEncoding;t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=Math.min(8,bild.capabilities.getMaxAnisotropy());stoff.map=t;stoff.needsUpdate=true;flaeche=n;baumAn(n==='modell')}

  // Kamera
  const blick=(pol,az)=>{const t=strg.target,d=kamera.position.distanceTo(t);kamera.position.setFromSphericalCoords(d,Math.max(.001,pol),az).add(t);strg.update();male()};
  strg.onchange&&strg.removeEventListener('change',strg.onchange);strg.onchange=()=>{const t=strg.target;t.x=Math.max(-W/2,Math.min(W/2,t.x));t.z=Math.max(-H/2,Math.min(H/2,t.z));male()};strg.addEventListener('change',strg.onchange);
  const groesse=()=>{bild.setSize(innerWidth,innerHeight,false);kamera.aspect=innerWidth/innerHeight;kamera.updateProjectionMatrix();male()};onresize=groesse;
  const start=()=>{const a=innerWidth/innerHeight,t=Math.tan(19*Math.PI/180)*2,d=Math.max((W-300)/t/a,(H+250)/t*.95);strg.target.set(0,Y(0,0)*.6,0);kamera.position.setFromSphericalCoords(Math.min(strg.maxDistance,d),.85,.15).add(strg.target);strg.update()};
  const strahl=new T.Raycaster();let druck=null;strg.onstart&&strg.removeEventListener('start',strg.onstart);strg.onstart=()=>{if($('titel').dataset.start&&!$('i-ein'))$('info').hidden=true};strg.addEventListener('start',strg.onstart); // Hinweis macht beim ersten Ziehen Platz
  $('c').onpointerdown=e=>druck=e.isPrimary?[e.clientX,e.clientY]:null;
  $('c').onpointerup=e=>{if(!druck||Math.hypot(e.clientX-druck[0],e.clientY-druck[1])>7)return;druck=null;strahl.setFromCamera({x:e.clientX/innerWidth*2-1,y:1-e.clientY/innerHeight*2},kamera);const t=strahl.intersectObject(land)[0];if(!t)return;
    const x=t.point.x,y=-t.point.z,f=fl.filter(q=>drin(q.r,x,y)).pop(),k=NAME[erg.K[Math.min(kny-1,Math.floor((H/2-y)/s))*knx+Math.min(knx-1,Math.floor((x+W/2)/s))]],ort=innen(x,y)?'':'außerhalb des Reviers';
    if(f)waehl(null,f.o.name||f.o.art,x,y,[f.o.name?f.o.art:'',offen(f.o)?'automatischer Vorschlag':'',f.o.gatter?'eingegattert':'',ort],oeffne(f.o.id));else waehl(null,k,x,y,['automatisch erkannt',ort],'')};
  $('nord').onclick=()=>blick(strg.getPolarAngle(),0);$('oben').onclick=()=>strg.getPolarAngle()<.05?blick(.85,strg.getAzimuthalAngle()):blick(0,0);
  $('hoch').onclick=()=>{faktor=faktor===2?1:2;$('hoch').textContent='×'+faktor;$('hoch').setAttribute('aria-pressed',faktor===2);aufbau();male()};$('hoch').textContent='×2';
  $('baum').onclick=()=>baumAn(!gruen.visible);$('pins').onclick=()=>{pins=!pins;$('pins').setAttribute('aria-pressed',pins);male()};
  $('mehr').onclick=()=>{
    const ha={};for(let j=0;j<kny;j++)for(let i=0;i<knx;i++)if(innen(-W/2+(i+.5)*s,H/2-(j+.5)*s)){const a=arten[K[j*knx+i]];ha[a]=(ha[a]||0)+s*s/1e4}
    const tag=t=>new Date(t+'T12:00').toLocaleDateString('de-DE',{day:'numeric',month:'long',year:'numeric'}),vor=daten.objekte.some(offen);
    blatt('Ansicht und Flächen',`<div class="seg">${[['modell','Modell'],['luftbild','Luftbild'],['satellit','Satellit']].map(([k,t])=>`<button data-o="${k}" aria-pressed="${k===flaeche}">${t}</button>`).join('')}</div>
     <h3>Flächen im Revier</h3><div class="liste">${Object.entries(ha).sort((a,b)=>b[1]-a[1]).filter(x=>x[1]>=.05).map(([a,h])=>`<div><b style="background:${STIL[a]?.b||'#ccc'}"></b><span>${esc(a)}</span><em>${haText(h)}</em></div>`).join('')}</div>
     <h3>Vorschlag bearbeiten</h3><div class="liste"><button id="v-ein">${vor?'Vorschläge neu übernehmen':'Flächen in die Karte übernehmen'}</button>${vor?'<button id="v-weg" class="weg">Unveränderte Vorschläge entfernen</button>':''}</div>
     <p class="fuss">In der Karte kannst du die Flächen ändern, teilen, zusammenlegen und eingattern. Was du selbst eingezeichnet oder geändert hast, bleibt immer erhalten.</p>
     <h3>Stand</h3><div class="liste"><button id="v-neu">Karte neu berechnen</button></div>
     <p class="fuss">Satellitenbild vom ${tag(erg.datum.sommer)}, auf 10 m genau. Verglichen mit ${tag(erg.datum.winter)} und ${erg.datum.frueher.map(t=>t.slice(0,4)).sort().join(', ')}. Die Einteilung ist eine automatische Schätzung. Bäume sind Symbole, ihre Höhe ist angenommen.</p>
     <p class="fuss">Satellitenbild und Flächen: enthält veränderte Copernicus-Sentinel-Daten ${Math.min(...erg.datum.frueher.map(t=>+t.slice(0,4)))} bis ${erg.datum.sommer.slice(0,4)}. Höhen: <a href="https://mapterhorn.com/attribution" target="_blank" rel="noopener">Mapterhorn und Datengeber</a>. Wege, Gewässer, Häuser: © basemap.de / BKG, CC BY 4.0, verändert. Luftbild: Esri, Vantor, Earthstar Geographics, GIS User Community.</p>`);
    $('blatt').querySelectorAll('[data-o]').forEach(b=>b.onclick=()=>{zuBlatt();oberflaeche(b.dataset.o)});
    $('v-ein').onclick=()=>{zuBlatt();uebernimm(erg)};if($('v-weg'))$('v-weg').onclick=()=>{zuBlatt();entferne(erg)};$('v-neu').onclick=()=>{zuBlatt();frage(true)};
  };
  aufbau();bereit=true;$('knoepfe').hidden=false;groesse();if(!zeigeKarte.war){start();zeigeKarte.war=true}oberflaeche('modell');
  const n=daten.objekte.some(o=>o.quelle==='vorschlag');
  info(daten.name||'Mein Revier','Ziehen dreht, zwei Finger zoomen und verschieben. Tippe auf eine Stelle.',n?'':'<div class="k"><button id="i-ein" class="haupt">Erkannte Flächen in die Karte übernehmen</button></div>');$('titel').dataset.start=1;if($('i-ein'))$('i-ein').onclick=()=>uebernimm(erg);
  window.karte3d={strg,kamera,bild,male,blick,schilder};
}
const zuBlatt=()=>{$('blatt').hidden=true;$('info').hidden=false};
function blatt(t,html){$('info').hidden=true;$('blatt').innerHTML=`<header><h2>${esc(t)}</h2><button id="zu" aria-label="Schließen"><svg viewBox="0 0 24 24"><path d="M4 4l16 16M20 4 4 20"/></svg></button></header>${html}`;$('blatt').hidden=false;$('blatt').scrollTop=0;$('zu').onclick=zuBlatt}

/* ---------- Vorschläge in den Revierplan ---------- */
function speichere(d,erg,text,vorher){
  try{localStorage.setItem(KEY,JSON.stringify(d))}catch{return info('Speichern fehlgeschlagen','Der Speicher des Browsers ist voll.')}
  zeigeKarte(d,erg);info(text,'','<div class="k"><button id="i-zur">Rückgängig</button><a class="haupt" href="../">In der Karte ansehen</a></div>');
  $('i-zur').onclick=()=>{localStorage.setItem(KEY,vorher);zeigeKarte(JSON.parse(vorher),erg)};
}
function uebernimm(erg){
  const vorher=localStorage.getItem(KEY),d=lies();if(!d)return;const jetzt=new Date().toISOString(),bleibt=d.objekte.filter(o=>!offen(o));
  const v=E.vorschlaege(erg,grenzen(d),bleibt.filter(o=>o.typ==='flaeche'&&o.art!=='Nachbarrevier').map(ring));
  const eigen=bleibt.filter(o=>o.typ==='flaeche').map(o=>({id:o.id,ring:ring(o),fest:true})),frei=v.flatMap(x=>{const r=Flaechen.platziere(x.ring,eigen).x;return r.length===1&&r[0]===x.ring?[x]:r.filter(q=>Flaechen.m2(q)>300).map(q=>({...x,ring:q}))}); // eigene Flächen gehen vor
  if(!frei.length)return info('Keine neuen Flächen','Dein Revier ist schon vollständig eingeteilt.');
  const zahl=([a,b])=>[+b.toFixed(7),+a.toFixed(7)],id=Date.now().toString(36);
  const neu=frei.map((x,i)=>({id:`v${id}-${i}`,typ:'flaeche',art:x.art,name:'',notiz:'',gatter:false,quelle:'vorschlag',von:'ich',angelegt:jetzt,geaendert:jetzt,geometrie:{type:'Polygon',coordinates:[[...x.ring,x.ring[0]].map(zahl)]}}));
  d.objekte=[...bleibt.filter(o=>o.typ==='grenze'),...neu,...bleibt.filter(o=>o.typ!=='grenze')];const da=new Set(neu);let z=0;d.objekte=Flaechen.anWegen(d.objekte,()=>`v${id}-w${z++}`,o=>da.has(o)).objekte; // Wege teilen auch Vorschläge
  speichere(d,erg,`${d.objekte.length-bleibt.length} Flächen übernommen`,vorher);
}
function entferne(erg){const vorher=localStorage.getItem(KEY),d=lies();if(!d)return;const n=d.objekte.length;d.objekte=d.objekte.filter(o=>!offen(o));speichere(d,erg,`${n-d.objekte.length} Vorschläge entfernt`,vorher)}

/* ---------- Ablauf ---------- */
const passt=(erg,d)=>{const r=E.rahmen(grenzen(d)),a=erg?.rahmen;return erg?.v===1&&a.W===r.W&&a.H===r.H&&Math.abs(a.lat0-r.lat0)<1e-7&&Math.abs(a.lon0-r.lon0)<1e-7};
function frage(neu){
  info(neu?'Karte neu berechnen?':'3D-Karte erstellen',`Dein Gerät lädt dafür ${neu?'':'einmal '}Satellitenbilder und Karten, meist 30 MB, je nach Lage bis 80 MB, und rechnet alles selbst aus. Am besten im WLAN. Danach geht die Karte auch ohne Empfang.`,`<div class="k">${neu?'<button id="i-ab">Abbrechen</button>':''}<button id="i-los" class="haupt">${neu?'Neu berechnen':'Karte erstellen'}</button></div>`);
  $('i-los').onclick=rechne;if(neu)$('i-ab').onclick=()=>info('3D-Karte','Die bisherige Karte bleibt.');
}
async function rechne(){
  const d=lies();info('3D-Karte wird erstellt','Los geht es …','<progress id="i-bal" max="1" value="0"></progress>');let wach=null;try{wach=await navigator.wakeLock?.request('screen')}catch{}
  const m=(f,t)=>{$('i-bal').value=f;$('text').textContent=t+' …'};
  try{
    if(typeof DecompressionStream==='undefined')throw Error('Dafür braucht dein Gerät mindestens iOS 16.4.');
    const gr=grenzen(d),h=hoehen(E.rahmen(gr));h.catch(()=>{});const erg=await E.erkenne(gr,m);erg.hoehe=await h;m(.97,'Gelände wird gebaut');
    let gemerkt=true;try{await ablage('put',erg,'erg')}catch{gemerkt=false}
    await new Promise(f=>setTimeout(f,30));zeigeKarte(lies(),erg);if(!gemerkt)info('Karte fertig','Sie ließ sich nicht speichern und muss beim nächsten Mal neu geladen werden.');
  }catch(e){console.warn(e);const netz=/fetch|load|network|abort|timeout|server/i.test(e.message+e.name);info('Das hat nicht geklappt',netz?'Die Daten lassen sich gerade nicht laden. Versuch es mit gutem Empfang noch einmal.':e.message,'<div class="k"><button id="i-los" class="haupt">Noch einmal versuchen</button></div>');$('i-los').onclick=rechne}
  finally{wach?.release?.().catch(()=>{})}
}
(async()=>{
  const d=lies();if(!d||!grenzen(d).length)return info('Noch keine Reviergrenze','Zeichne zuerst in der Karte die Grenze deines Reviers ein.','<div class="k"><a class="haupt" href="../">Zur Karte</a></div>');
  try{buehne()}catch{return info('3D geht hier nicht','Dieser Browser kann keine 3D-Grafik anzeigen.')}
  let erg=null;try{erg=await ablage('get','erg')}catch{}
  if(passt(erg,d))zeigeKarte(d,erg);else frage(false);
})();
addEventListener('pageshow',e=>{if(e.persisted)location.reload()}); // nach dem Zurückwischen den neuen Stand zeigen
}
