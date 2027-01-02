/* Leitet Vegetation und Flächenvorschläge aus freien Daten ab, komplett auf dem Gerät.
   Quellen: Copernicus Sentinel-2 (L2A-Kacheln auf AWS), Vektorkacheln von basemap.de / BKG.
   Nichts davon braucht einen eigenen Server. Die Dienste sehen nur, welcher Kartenausschnitt geladen wird. */
(function(aus){
const S2='https://sentinel-cogs.s3.us-west-2.amazonaws.com/',BM='https://sgx.geodatenzentrum.de/gdz_basemapde_vektor/tiles/v2/bm_web_de_3857/';
const KLASSE={NADEL:1,LAUB:2,NADELJUNG:3,JUNGWUCHS:4,SCHLAG:5,WIESE:6,ACKER:7,WASSER:8,ORT:9};
const ART=['','Nadelwald','Laubmischwald','Kultur oder Anpflanzung','Naturverjüngung','Kahlfläche oder Windwurf','Wiese oder Weide','Sonstiges Feld'];
const MY=111195,RAD=Math.PI/180;

/* ---------- Rahmen: örtliche Meter, Mitte = 0, y nach Norden ---------- */
function rahmen(ringe,rand=200){
  const p=ringe.flat(),la=p.map(q=>q[0]),lo=p.map(q=>q[1]),mm=a=>[Math.min(...a),Math.max(...a)],[a,b]=mm(la),[c,d]=mm(lo);
  const lat0=(a+b)/2,lon0=(c+d)/2,mx=MY*Math.cos(lat0*RAD),auf=m=>Math.ceil((m+2*rand)/40)*40;
  return rahmenAus({lat0,lon0,W:auf((d-c)*mx),H:auf((b-a)*MY)});
}
function rahmenAus({lat0,lon0,W,H}){
  const mx=MY*Math.cos(lat0*RAD),s=Math.max(W,H)>4000?10:5;
  return {lat0,lon0,W,H,s,nx:W/s,ny:H/s,ll:(x,y)=>[lat0+y/MY,lon0+x/mx],xy:(la,lo)=>[(lo-lon0)*mx,(la-lat0)*MY]};
}

/* ---------- UTM und Sentinel-Kachelname ---------- */
function utm(la,lo,zone){
  const a=6378137,f=1/298.257223563,k=.9996,e2=f*(2-f),ep=e2/(1-e2),p=la*RAD,l=(lo-(zone*6-183))*RAD,s=Math.sin(p),c=Math.cos(p);
  const N=a/Math.sqrt(1-e2*s*s),T=(s/c)**2,C=ep*c*c,A=c*l;
  const M=a*((1-e2/4-3*e2**2/64-5*e2**3/256)*p-(3*e2/8+3*e2**2/32+45*e2**3/1024)*Math.sin(2*p)+(15*e2**2/256+45*e2**3/1024)*Math.sin(4*p)-35*e2**3/3072*Math.sin(6*p));
  return [5e5+k*N*(A+(1-T+C)*A**3/6+(5-18*T+T*T+72*C-58*ep)*A**5/120),k*(M+N*(s/c)*(A*A/2+(5-T+9*C+4*C*C)*A**4/24+(61-58*T+T*T+600*C-330*ep)*A**6/720))];
}
function kachelName(R){ // die Kachel reicht nach Osten und Süden über ihr Quadrat hinaus, also zählt die Nordwestecke
  const [la,lo]=R.ll(-R.W/2,R.H/2),zone=Math.floor((lo+180)/6)+1,[e,n]=utm(la,lo,zone);
  return {zone,pfad:zone+'/'+'CDEFGHJKLMNPQRSTUVWX'[Math.floor((la+80)/8)]+'/'+'ABCDEFGHJKLMNPQRSTUVWXYZ'[(zone-1)%3*8+Math.floor(e/1e5)-1]+'ABCDEFGHJKLMNPQRSTUV'[(Math.floor(n/1e5)+(zone%2?0:5))%20]};
}

/* ---------- Netz ---------- */
let geladen=0;
async function hole(u,von,bis){
  for(let i=0;;i++){
    try{
      const r=await fetch(u,{...(bis===undefined?{}:{headers:{Range:`bytes=${von}-${bis}`}}),signal:AbortSignal.timeout(60000)});
      if(r.status===404)return null;
      if(!r.ok||bis!==undefined&&r.status!==206)throw Error('Server antwortet mit '+r.status);
      const b=await r.arrayBuffer();geladen+=b.byteLength;return b;
    }catch(e){if(i>1)throw e;await new Promise(f=>setTimeout(f,800*(i+1)))}
  }
}
async function parallel(l,n,f){const a=[];let i=0;await Promise.all(Array.from({length:Math.min(n,l.length)},async()=>{while(i<l.length){const k=i++;a[k]=await f(l[k],k)}}));return a}

/* ---------- GeoTIFF, nur so weit wie für diese Kacheln nötig ---------- */
async function cog(u){
  const kopf=await hole(u,0,32767);if(!kopf)throw Error('Bild fehlt');
  const v=new DataView(kopf);if(v.getUint32(0,true)!==0x002a4949)throw Error('Bildformat unbekannt');
  const o=v.getUint32(4,true),n=v.getUint16(o,true),t={};
  for(let i=0;i<n;i++){
    const p=o+2+12*i,id=v.getUint16(p,true),ty=v.getUint16(p+2,true),c=v.getUint32(p+4,true),g={1:1,2:1,3:2,4:4,12:8}[ty];
    if(!g||![256,257,258,259,277,317,322,323,324,325,33550,33922].includes(id))continue;
    let q=p+8,w=v;if(c*g>4){q=v.getUint32(p+8,true);if(q+c*g>kopf.byteLength){w=new DataView(await hole(u,q,q+c*g-1));q=0}}
    t[id]=Array.from({length:c},(_,k)=>g===1?w.getUint8(q+k):g===2?w.getUint16(q+2*k,true):g===4?w.getUint32(q+4*k,true):w.getFloat64(q+8*k,true));
  }
  if(t[259][0]!==8)throw Error('Bildformat unbekannt');
  const b={u,w:t[256][0],h:t[257][0],k:t[322][0],kh:t[323][0],bit:t[258][0],n:(t[277]||[1])[0],praed:(t[317]||[1])[0],off:t[324],len:t[325],x0:t[33922][3],y0:t[33922][4],m:t[33550][0],kacheln:new Map()};
  b.kachel=i=>{if(!b.kacheln.has(i))b.kacheln.set(i,(async()=>{
    if(!b.len[i])return null;
    const s=new Blob([await hole(u,b.off[i],b.off[i]+b.len[i]-1)]).stream().pipeThrough(new DecompressionStream('deflate'));
    const r=await new Response(s).arrayBuffer(),a=b.bit===16?new Uint16Array(r):new Uint8Array(r),z=b.k*b.n;
    if(b.praed===2)for(let y=0;y<b.kh;y++)for(let x=b.n,p=y*z;x<z;x++)a[p+x]+=a[p+x-b.n];
    return a})());return b.kacheln.get(i)};
  return b;
}
async function werte(b,EN,glatt=true){ // Werte an UTM-Punkten, bilinear oder nächster
  const n=EN.length/2,br=Math.ceil(b.w/b.k),T=new Map(),px=new Float64Array(EN.length);
  for(let i=0;i<n;i++){
    const x=px[2*i]=(EN[2*i]-b.x0)/b.m-(glatt?.5:0),y=px[2*i+1]=(b.y0-EN[2*i+1])/b.m-(glatt?.5:0);
    for(const c of glatt?[Math.floor(x),Math.floor(x)+1]:[Math.floor(x)])for(const d of glatt?[Math.floor(y),Math.floor(y)+1]:[Math.floor(y)])if(c>=0&&d>=0&&c<b.w&&d<b.h)T.set(Math.floor(d/b.kh)*br+Math.floor(c/b.k),null);
  }
  await parallel([...T.keys()],4,async k=>T.set(k,await b.kachel(k)));
  const hol=(x,y,s)=>{x=Math.max(0,Math.min(b.w-1,x));y=Math.max(0,Math.min(b.h-1,y));const t=T.get(Math.floor(y/b.kh)*br+Math.floor(x/b.k));return t?t[((y%b.kh)*b.k+x%b.k)*b.n+s]:0};
  const o=new Float32Array(n*b.n);
  for(let i=0;i<n;i++)for(let s=0;s<b.n;s++){
    const x=px[2*i],y=px[2*i+1],c=Math.floor(x),d=Math.floor(y);
    if(!glatt){o[i*b.n+s]=hol(c,d,s);continue}
    const f=x-c,g=y-d;o[i*b.n+s]=(hol(c,d,s)*(1-f)+hol(c+1,d,s)*f)*(1-g)+(hol(c,d+1,s)*(1-f)+hol(c+1,d+1,s)*f)*g;
  }
  return o;
}

/* ---------- Passende Satellitenszene suchen ---------- */
async function szene(pfad,jahr,monate,probe){
  const l=(await parallel(monate,4,async m=>{
    const b=await hole(`${S2}?list-type=2&delimiter=/&prefix=sentinel-s2-l2a-cogs/${pfad}/${jahr}/${m}/`);
    return [...new TextDecoder().decode(b).matchAll(/<CommonPrefixes><Prefix>([^<]+)</g)].map(x=>x[1]);
  })).flat();
  const w=await parallel(l,8,async p=>{try{const id=p.split('/').at(-2),d=JSON.parse(new TextDecoder().decode(await hole(S2+p+id+'.json')));return {p,tag:d.properties.datetime.slice(0,10),w:d.properties['eo:cloud_cover']??99}}catch{return null}});
  for(const s of w.filter(s=>s&&s.w<45).sort((a,b)=>a.w-b.w).slice(0,8)){
    try{
      const k=await werte(await cog(S2+s.p+'SCL.tif'),probe,false);let schlecht=0;
      for(const c of k)if(c<2||c===3||c>7)schlecht++; // kein Bild, Wolkenschatten, Wolken, Schnee
      if(schlecht<.02*k.length)return s;
    }catch{}
  }
  return null;
}

/* ---------- Vektorkacheln ---------- */
function mvt(buf,ebenen){
  const u=new Uint8Array(buf),v=new DataView(buf),txt=new TextDecoder(),aus=[];
  const vi=s=>{let r=0,m=1,b;do{b=u[s.p++];r+=(b&127)*m;m*=128}while(b>127);return r};
  function* felder(a,e){const s={p:a};while(s.p<e){const t=vi(s),f=Math.floor(t/8),w=t&7;
    if(w===0)yield [f,vi(s)];else if(w===2){const n=vi(s),q=s.p;s.p+=n;yield [f,q,q+n]}else if(w===1){yield [f,s.p];s.p+=8}else if(w===5){yield [f,s.p];s.p+=4}else throw Error('Kachel unlesbar')}}
  for(const [f,a,e] of felder(0,u.length)){if(f!==3)continue;
    let name='',ext=4096;const ft=[],keys=[],vals=[];
    for(const [g,x,y] of felder(a,e)){if(g===1)name=txt.decode(u.subarray(x,y));else if(g===2)ft.push([x,y]);else if(g===3)keys.push(txt.decode(u.subarray(x,y)));else if(g===5)ext=x;
      else if(g===4){let w=null;for(const [k,p,q] of felder(x,y))w=k===1?txt.decode(u.subarray(p,q)):k===2?v.getFloat32(p,true):k===3?v.getFloat64(p,true):p;vals.push(w)}}
    if(!ebenen.includes(name))continue;
    for(const [x,y] of ft){let typ=0,tags=[],geo=[];
      for(const [g,p,q] of felder(x,y)){if(g===3)typ=p;else if(g===2||g===4){const s={p},l=[];while(s.p<q)l.push(vi(s));g===2?tags=l:geo=l}}
      const eig={};for(let i=0;i<tags.length;i+=2)eig[keys[tags[i]]]=vals[tags[i+1]];
      const teile=[];let cx=0,cy=0,i=0;const z=n=>n%2?-(n+1)/2:n/2;
      while(i<geo.length){const c=geo[i++],b=c&7,n=c>>3;if(b===7)continue;for(let k=0;k<n;k++){cx+=z(geo[i++]);cy+=z(geo[i++]);if(b===1)teile.push([[cx/ext,cy/ext]]);else teile.at(-1).push([cx/ext,cy/ext])}}
      aus.push({ebene:name,typ,art:eig.klasse||'',name:eig.name||eig.nummer||'',teile});
    }}
  return aus;
}
async function amtlich(R){
  const Z=14,n=2**Z,tx=lo=>Math.floor((lo+180)/360*n),ty=la=>Math.floor((1-Math.asinh(Math.tan(la*RAD))/Math.PI)/2*n),[a,b]=R.ll(-R.W/2,R.H/2),[c,d]=R.ll(R.W/2,-R.H/2),k=[];
  for(let x=tx(b);x<=tx(d);x++)for(let y=ty(a);y<=ty(c);y++)k.push([x,y]);
  const o=await parallel(k,6,async([x,y])=>{
    const b=await hole(`${BM}${Z}/${x}/${y}.pbf`);if(!b)return [];
    return mvt(b,['Vegetationsflaeche','Siedlungsflaeche','Weitere_Nutzung_Flaeche','Gewaesserflaeche','Gewaesserlinie','Gebaeudeflaeche','Verkehrslinie','Verkehrsflaeche','Bauwerksflaeche','Name_Punkt']).map(f=>{
      // Linien an der Kachelkante kappen, damit Nachbarkacheln nicht doppelt zeichnen. Flächen dürfen überlappen.
      const t=f.typ===2?f.teile.flatMap(schneide):f.typ===1?f.teile.filter(([[u,v]])=>u>=0&&v>=0&&u<1&&v<1):f.teile;
      return {...f,teile:t.map(p=>p.map(([u,v])=>{const q=R.xy(Math.atan(Math.sinh(Math.PI*(1-2*(y+v)/n)))/RAD,(x+u)/n*360-180);return [+q[0].toFixed(1),+q[1].toFixed(1)]}))}}).filter(f=>f.teile.length);
  });
  const im=([x,y])=>Math.abs(x)<=R.W/2&&Math.abs(y)<=R.H/2;
  return o.flat().filter(f=>f.typ===3||f.teile.some(t=>t.some(im)));
}
function schneide(p){
  const t=[];let l=null;
  for(let i=0;i+1<p.length;i++){const [x,y]=p[i],dx=p[i+1][0]-x,dy=p[i+1][1]-y;let a=0,b=1,ok=true;
    for(const [d,q] of [[-dx,x],[dx,1-x],[-dy,y],[dy,1-y]]){if(d===0){if(q<0)ok=false}else{const r=q/d;if(d<0)a=Math.max(a,r);else b=Math.min(b,r)}}
    if(!ok||a>=b){l=null;continue}
    if(!l||a>0)t.push(l=[[x+a*dx,y+a*dy]]);l.push([x+b*dx,y+b*dy]);if(b<1)l=null}
  return t;
}

/* ---------- Raster ---------- */
function fuelle(R,ringe,ziel,wert,s=R.s,nx=R.W/s,ny=R.H/s){ // Ringe (gerade-ungerade) in ein Raster malen
  let lo=ny,hi=-1;for(const r of ringe)for(const q of r){const j=(R.H/2-q[1])/s;lo=Math.min(lo,j);hi=Math.max(hi,j)}
  for(let j=Math.max(0,Math.floor(lo));j<=Math.min(ny-1,Math.ceil(hi));j++){
    const y=R.H/2-(j+.5)*s,x=[];
    for(const r of ringe)for(let i=0,k=r.length-1;i<r.length;k=i++){const [a,b]=r[i],[c,d]=r[k];if(b>y!==d>y)x.push((c-a)*(y-b)/(d-b)+a)}
    x.sort((a,b)=>a-b);
    for(let i=0;i+1<x.length;i+=2)for(let u=Math.max(0,Math.ceil((x[i]+R.W/2)/s-.5)),e=Math.min(nx-1,Math.floor((x[i+1]+R.W/2)/s-.5));u<=e;u++)ziel[j*nx+u]=wert;
  }
  return ziel;
}
function gebiete(K,nx,ny){ // zusammenhängende Gebiete gleicher Klasse, 0 bleibt 0
  const L=new Int32Array(K.length),g=[null],st=[];
  for(let n=0;n<K.length;n++){if(!K[n]||L[n])continue;const id=g.length;let z=0;st.push(n);L[n]=id;
    while(st.length){const m=st.pop(),x=m%nx;z++;for(const q of [x>0?m-1:-1,x<nx-1?m+1:-1,m-nx,m+nx])if(q>=0&&q<K.length&&!L[q]&&K[q]===K[n]){L[q]=id;st.push(q)}}
    g.push({k:K[n],n:z})}
  return {L,g};
}
function mehrheit(K,nx,ny,r,nur){const o=K.slice();
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){if(nur&&!nur[j*nx+i])continue;const z=new Uint16Array(10);let b=0,bn=0;
    for(let y=Math.max(0,j-r);y<=Math.min(ny-1,j+r);y++)for(let x=Math.max(0,i-r);x<=Math.min(nx-1,i+r);x++){if(nur&&nur[y*nx+x])continue;const k=K[y*nx+x];if(++z[k]>bn){bn=z[k];b=k}}
    if(b)o[j*nx+i]=b}
  return o}

async function erkenne(ringe,melde=()=>{},heute=new Date()){
  geladen=0;const t0=Date.now(),R=rahmen(ringe),{nx,ny,s}=R,N=nx*ny;
  if(Math.max(R.W,R.H)>12000)throw Error('Das Revier ist für die 3D-Karte zu groß.');
  const {zone,pfad}=kachelName(R),EN=new Float64Array(2*N),probe=[];
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const [la,lo]=R.ll(-R.W/2+(i+.5)*s,R.H/2-(j+.5)*s),q=utm(la,lo,zone);EN.set(q,2*(j*nx+i));if(i%8===4&&j%8===4)probe.push(...q)}
  melde(.03,'Amtliche Karte wird gelesen');
  const karteP=amtlich(R);karteP.catch(()=>{});
  melde(.06,'Wolkenfreie Satellitenbilder werden gesucht');
  const J=heute.getFullYear(),such=async(jahr,...w)=>{for(const m of w){const f=await szene(pfad,jahr,m,probe);if(f)return f}return null};
  let sommer=heute.getMonth()>=6?await such(J,[7,8],[6]):null,jahr=J;if(!sommer){jahr=J-1;sommer=await such(jahr,[7,8],[6,9])}
  if(!sommer)throw Error('Kein wolkenfreies Satellitenbild gefunden.');
  const frueh=d=>jahr-d<2017?null:such(jahr-d,[7,8],[6,9]);
  const [winter,...alt]=await parallel([0,2,4,6,8],3,d=>d?frueh(d):such(jahr,[2,3],[4]).then(x=>x||such(jahr-1,[3],[4])));
  if(!winter)throw Error('Kein wolkenfreies Winterbild gefunden.');
  for(const d of [3,5,7])if(alt.filter(Boolean).length<4)alt.push(await frueh(d));
  const frueher=alt.filter(Boolean);if(frueher.length<2)throw Error('Zu wenige ältere Satellitenbilder gefunden.');
  const auftr=[[sommer,'B04'],[sommer,'B08'],[sommer,'B11'],[sommer,'TCI'],[winter,'B04'],[winter,'B08'],...frueher.flatMap(f=>[[f,'B08'],[f,'B11']])];
  let fertig=0;const w=await parallel(auftr,3,async([f,b])=>{const a=await werte(await cog(S2+f.p+b+'.tif'),EN);melde(.25+.6*++fertig/auftr.length,'Satellitenbilder werden ausgewertet');return a});
  const karte=await karteP,ix=(a,b,n)=>(a[n]-b[n])/(a[n]+b[n]||1);melde(.88,'Flächen werden gebildet');
  let K=new Uint8Array(N);const steht=new Uint8Array(N);
  for(let n=0;n<N;n++){ // Feuchte der Kronen über die Jahre: bricht sie ein, wurde der Bestand geräumt
    let mn=9;for(let i=6;i<w.length;i+=2)mn=Math.min(mn,ix(w[i],w[i+1],n));
    const st=steht[n]=mn>.07?1:0,gruen=ix(w[5],w[4],n)>.6;
    K[n]=st?gruen?1:2:gruen?3:ix(w[1],w[2],n)>.17?4:5;
  }
  K=mehrheit(K,nx,ny,1);
  {const {L,g}=gebiete(K,nx,ny),nur=new Uint8Array(N),min=300/s/s;for(let n=0;n<N;n++)if(g[L[n]].n<min)nur[n]=1;K=mehrheit(K,nx,ny,4,nur)}
  const maske=(e,f=()=>true)=>{const m=new Uint8Array(N);for(const q of karte)if(q.typ===3&&e.includes(q.ebene)&&f(q.art))fuelle(R,q.teile,m,1);return m};
  const wiese=maske(['Vegetationsflaeche'],a=>a==='Grünland'),ort=maske(['Siedlungsflaeche','Weitere_Nutzung_Flaeche']),wasser=maske(['Gewaesserflaeche']);
  const belegt=maske(['Vegetationsflaeche','Siedlungsflaeche','Weitere_Nutzung_Flaeche','Gewaesserflaeche','Bauwerksflaeche','Verkehrsflaeche','Gebaeudeflaeche']);
  const frei=gebiete(belegt.map(x=>x?0:1),nx,ny);
  for(let n=0;n<N;n++){
    if(wiese[n])K[n]=6;else if(!belegt[n]&&frei.g[frei.L[n]].n*s*s>7500&&!steht[n])K[n]=7;
    if(ort[n]&&K[n]>2)K[n]=9;if(wasser[n])K[n]=8;
  }
  const bild=new Uint8Array(3*N);for(let i=0;i<3*N;i++)bild[i]=Math.min(255,255*(w[3][i]/255)**.72*1.12);
  melde(.95,'Gleich fertig');
  return {v:1,rahmen:{lat0:R.lat0,lon0:R.lon0,W:R.W,H:R.H},K,bild,karte:karte.filter(f=>['Gewaesserflaeche','Gewaesserlinie','Gebaeudeflaeche','Verkehrslinie','Name_Punkt'].includes(f.ebene)),datum:{sommer:sommer.tag,winter:winter.tag,frueher:frueher.map(f=>f.tag)},erstellt:Date.now(),mb:geladen/1e6,sek:(Date.now()-t0)/1000};
}

/* ---------- Gebiete als Vielecke. Nachbarn teilen sich exakt dieselbe Kante. ---------- */
function dp(p,tol){ // Douglas-Peucker
  const b=new Uint8Array(p.length),st=[[0,p.length-1]];b[0]=b[p.length-1]=1;
  while(st.length){const [a,e]=st.pop();let m=tol,k=-1;const [x,y]=p[a],dx=p[e][0]-x,dy=p[e][1]-y,l=Math.hypot(dx,dy);
    for(let i=a+1;i<e;i++){const d=l?Math.abs((p[i][0]-x)*dy-(p[i][1]-y)*dx)/l:Math.hypot(p[i][0]-x,p[i][1]-y);if(d>m){m=d;k=i}}
    if(k>0){b[k]=1;st.push([a,k],[k,e])}}
  return p.filter((_,i)=>b[i]);
}
function umrisse(L,nx,ny,ids,tol){ // L: Gebietsnummern. Ergebnis: Map id -> äußerer Ring in Gitterkoordinaten
  const at=(i,j)=>i<0||j<0||i>=nx||j>=ny?0:L[j*nx+i],W=nx+1,kn=v=>{const i=v%W,j=(v-i)/W,a=at(i-1,j-1),b=at(i,j-1),c=at(i-1,j),d=at(i,j);return new Set([a,b,c,d]).size>2||a===d&&b===c&&a!==b};
  const kanten=new Map(ids.map(i=>[i,new Map()]));
  const ein=(id,a,b)=>{const m=kanten.get(id);if(!m)return;m.has(a)?m.get(a).push(b):m.set(a,[b])};
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const c=L[j*nx+i];if(!kanten.has(c))continue;const v=j*W+i; // im Uhrzeigersinn, Gebiet rechts
    if(at(i,j-1)!==c)ein(c,v,v+1);if(at(i+1,j)!==c)ein(c,v+1,v+W+1);if(at(i,j+1)!==c)ein(c,v+W+1,v+W);if(at(i-1,j)!==c)ein(c,v+W,v)}
  const aus=new Map();
  for(const [id,m] of kanten){let best=null,bf=0;
    while(m.size){const s=m.keys().next().value,r=[];let v=s,ri=0;
      do{r.push(v);const l=m.get(v);let k=0;if(l.length>1){const re={1:W,[W]:-1,[-1]:-W,[-W]:1}[ri];k=Math.max(0,l.findIndex(q=>q-v===re))}
        const q=l.splice(k,1)[0];if(!l.length)m.delete(v);ri=q-v;v=q}while(v!==s);
      let f=0;r.forEach((a,i)=>{const b=r[(i+1)%r.length];f+=(a%W)*Math.floor(b/W)-(b%W)*Math.floor(a/W)});if(Math.abs(f)>bf){bf=Math.abs(f);best=r}}
    if(!best)continue;
    let st=best.findIndex(kn);const ohne=st<0;if(ohne)st=best.indexOf(Math.min(...best));
    const r=[...best.slice(st),...best.slice(0,st)];r.push(r[0]);const k=[];let a=[r[0]];
    for(let i=1;i<r.length;i++){a.push(r[i]);if(i===r.length-1||kn(r[i])){k.push(a);a=[r[i]]}}
    const p=[];for(let c of k){const um=c[0]>c.at(-1)||c[0]===c.at(-1)&&c[1]>c.at(-2);if(um)c=c.slice().reverse();
      let q=c.map(v=>[v%W,Math.floor(v/W)]);if(q.length>3&&c[0]===c.at(-1)){const h=q.length>>1;q=[...dp(q.slice(0,h+1),tol).slice(0,-1),...dp(q.slice(h),tol)]}else q=dp(q,tol);
      if(um)q.reverse();p.push(...q.slice(0,-1))}
    if(p.length>2)aus.set(id,p);
  }
  return aus;
}
/* erg: Ergebnis von erkenne(), ringe: Reviergrenzen, behalten: Ringe, die der Nutzer selbst festgelegt hat (alles als [lat,lng]) */
function vorschlaege(erg,ringe,behalten=[],minHa=.3){
  const R=rahmenAus(erg.rahmen),{nx,ny,s}=R,N=nx*ny,zu=r=>r.map(q=>R.xy(...q)),M=new Uint8Array(N);
  for(const r of ringe)fuelle(R,[zu(r)],M,1);for(const r of behalten)fuelle(R,[zu(r)],M,0);
  const K=erg.K.map((k,n)=>M[n]&&k<8?k:0),min=minHa*1e4/s/s;
  for(let d=0;d<12;d++){ // kleine Gebiete dem Nachbarn mit der längsten Kante zuschlagen
    const {L,g}=gebiete(K,nx,ny),nb=new Map();
    for(let n=0;n<N;n++){const a=L[n];if(!a||g[a].n>=min)continue;const x=n%nx;for(const q of [x>0?n-1:-1,x<nx-1?n+1:-1,n-nx,n+nx]){const b=q>=0&&q<N?L[q]:0;if(b&&b!==a&&g[b].n>g[a].n){if(!nb.has(a))nb.set(a,new Map());const m=nb.get(a);m.set(b,(m.get(b)||0)+1)}}}
    if(!nb.size)break;const ziel=new Map([...nb].map(([a,m])=>[a,g[[...m].sort((x,y)=>y[1]-x[1])[0][0]].k]));
    for(let n=0;n<N;n++)if(ziel.has(L[n]))K[n]=ziel.get(L[n]);
  }
  const {L,g}=gebiete(K,nx,ny),ids=g.map((_,i)=>i).filter(i=>i&&g[i].n>=min*.5),u=umrisse(L,nx,ny,ids,1.3);
  const kreuzt=p=>{const t=(a,b,c)=>Math.sign((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])),n=p.length;for(let i=0;i<n;i++)for(let j=i+2;j<n;j++){if(!i&&j===n-1)continue;const a=p[i],b=p[i+1],c=p[j],d=p[(j+1)%n];if(t(a,b,c)!==t(a,b,d)&&t(c,d,a)!==t(c,d,b))return true}return false};
  let roh=null; // große zuerst, damit Inseln darin oben liegen und antippbar bleiben
  return [...u].sort((a,b)=>g[b[0]].n-g[a[0]].n).map(([id,p])=>{if(kreuzt(p)){roh??=umrisse(L,nx,ny,ids,.75);p=roh.get(id)}return {art:ART[g[id].k],ha:g[id].n*s*s/1e4,ring:p.map(([i,j])=>R.ll(-R.W/2+i*s,R.H/2-j*s))}});
}
/* Zwei benachbarte Flächen zu einer machen: im 2-m-Raster vereinigen, schmale Spalte schließen */
function vereine(a,b){
  const R0=rahmen([a,b],20),s=Math.max(R0.W,R0.H)>2500?4:2,R={...R0,s},nx=R.W/s,ny=R.H/s,N=nx*ny,M=new Uint8Array(N);
  for(const r of [a,b])fuelle(R,[r.map(q=>R.xy(...q))],M,1,s);
  const weite=(m,v,r)=>{let q=m;for(let d=0;d<r;d++){const o=q.slice();for(let n=0;n<N;n++)if(q[n]!==v){const x=n%nx;if(x>0&&q[n-1]===v||x<nx-1&&q[n+1]===v||q[n-nx]===v||q[n+nx]===v)o[n]=v}q=o}return q};
  const r=Math.round(8/s),g=weite(weite(M,1,r),0,r).map((x,n)=>x|M[n]),{L,g:ge}=gebiete(g,nx,ny);
  const gross=ge.map((x,i)=>[i,x?x.n:0]).sort((x,y)=>y[1]-x[1]);if(gross[1]&&gross[1][1]*s*s>100)return null; // berühren sich nicht
  const p=umrisse(L,nx,ny,[gross[0][0]],1).get(gross[0][0]);return p&&p.map(([i,j])=>R.ll(-R.W/2+i*s,R.H/2-j*s));
}
/* Fläche entlang einer Linie teilen. Ergebnis: zwei Ringe oder null */
function teile(ring,linie){
  const c=[];
  for(let k=0;k+1<linie.length;k++)for(let i=0;i<ring.length;i++){const a=linie[k],b=linie[k+1],p=ring[i],q=ring[(i+1)%ring.length],rx=b[0]-a[0],ry=b[1]-a[1],sx=q[0]-p[0],sy=q[1]-p[1],d=rx*sy-ry*sx;if(!d)continue;
    const t=((p[0]-a[0])*sy-(p[1]-a[1])*sx)/d,u=((p[0]-a[0])*ry-(p[1]-a[1])*rx)/d;if(t>=0&&t<=1&&u>=0&&u<1)c.push({k,t,i,u,p:[a[0]+t*rx,a[1]+t*ry]})}
  if(c.length!==2)return null;c.sort((a,b)=>a.k+a.t-b.k-b.t);const [a,b]=c,innen=linie.slice(a.k+1,b.k+1);
  const lauf=(v,n)=>{const o=[v.p];let i=v.i;if(v.i===n.i&&n.u>v.u)return [...o,n.p];do{i=(i+1)%ring.length;o.push(ring[i])}while(i!==n.i);return [...o,n.p]};
  return [[...lauf(a,b),...innen.slice().reverse()],[...lauf(b,a),...innen]];
}
aus.Erkennung={erkenne,vorschlaege,vereine,teile,rahmen,rahmenAus,fuelle,KLASSE,ART,utm,kachelName};
})(typeof window==='undefined'?globalThis:window);
