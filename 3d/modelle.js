/* Einfache 3D-Modelle aus Grundkörpern, Farben je Ecke. Ansitze in echten Metern, Bäume auf Höhe 1. */
(function(aus){
const T=THREE,HOLZ='#9a6b3f',HELL='#b98a57',DUNKEL='#5d4128',GLAS='#24313a',DACH='#4d5a4a',GRUEN='#6d8a45';
function koerper(teile){const p=[],c=[],n=[];for(const [g0,farbe] of teile){const g=g0.index?g0.toNonIndexed():g0;g.computeVertexNormals();const f=new T.Color(farbe).convertSRGBToLinear();
    for(const x of g.attributes.position.array)p.push(x);for(const x of g.attributes.normal.array)n.push(x);for(let i=0;i<g.attributes.position.count;i++)c.push(f.r,f.g,f.b)}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));return g}
const kegel=(r,h,y,s=6)=>new T.ConeGeometry(r,h,s,1,true).translate(0,y+h/2,0),stamm=(r,h)=>new T.CylinderGeometry(r,r,h,4,1,true).translate(0,h/2,0),kugel=(r,y,sy=1,sx=1)=>new T.IcosahedronGeometry(r,0).scale(sx,sy,sx).translate(0,y,0);
const kiste=(b,h,t,x,y,z)=>new T.BoxGeometry(b,h,t).translate(x,y+h/2,z);
function balken(a,b,d=.12){const v=new T.Vector3(...a),w=new T.Vector3(...b),m=v.clone().add(w).multiplyScalar(.5),r=w.clone().sub(v),q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),r.clone().normalize());return new T.BoxGeometry(d,r.length(),d).applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(q)).translate(m.x,m.y,m.z)}
const beine=(h,o,u,d=.16)=>[[1,1],[1,-1],[-1,1],[-1,-1]].map(([x,z])=>[balken([x*u,0,z*u],[x*o,h,z*o],d),HOLZ]);
function leiter(a,b,br=.6){const l=[];for(const s of [-1,1])l.push([balken([s*br/2,a[0],a[1]],[s*br/2,b[0],b[1]],.1),HELL]);const n=Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/.55);for(let i=1;i<n;i++){const f=i/n;l.push([kiste(br,.08,.08,0,a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f),HELL])}return l}
const kabine=(y,b=1.9,h=2)=>[[kiste(b,h*.52,b,0,y,0),HELL],[kiste(b*.94,h*.26,b*.94,0,y+h*.52,0),GLAS],...[[1,1],[1,-1],[-1,1],[-1,-1]].map(([x,z])=>[kiste(.16,h*.26,.16,x*(b/2-.08),y+h*.52,z*(b/2-.08)),HELL]),[kiste(b,h*.22,b,0,y+h*.78,0),HELL],[new T.BoxGeometry(b*1.25,.14,b*1.3).rotateX(.13).translate(0,y+h+.14,0),DACH]];
const gelaender=(y,b,h=.95)=>[[kiste(b,.1,.1,0,y+h,-b/2),HELL],[kiste(.1,.1,b,-b/2,y+h,0),HELL],[kiste(.1,.1,b,b/2,y+h,0),HELL],[kiste(b,h*.55,.06,0,y+h*.2,-b/2),HELL],[kiste(.06,h*.55,b,-b/2,y+h*.2,0),HELL],[kiste(.06,h*.55,b,b/2,y+h*.2,0),HELL],...[[1,1],[1,-1],[-1,1],[-1,-1]].map(([x,z])=>[kiste(.12,h,.12,x*b/2,y,z*b/2),HOLZ])];
const rad=x=>[new T.CylinderGeometry(.48,.48,.24,10).rotateZ(Math.PI/2).translate(x,.48,0),'#2b2b2b'];
const ANSITZ={
 'Kanzel':()=>koerper([...beine(4,.85,1.35),[balken([-1.3,.4,-1.3],[.95,3.4,-.95],.1),HOLZ],[balken([1.3,.4,1.3],[-.95,3.4,.95],.1),HOLZ],...kabine(4),...leiter([0,3],[4.1,1])]),
 'Ansitzleiter':()=>koerper([...leiter([0,1.9],[4.4,.2],.9),[kiste(1,.1,.5,0,3.5,.25),HOLZ],[kiste(1,.7,.08,0,3.7,.62),HELL],[kiste(1.1,.1,.1,0,4.5,-.45),HELL],[balken([-.5,3.5,.3],[-.5,4.5,-.45],.08),HOLZ],[balken([.5,3.5,.3],[.5,4.5,-.45],.08),HOLZ],[balken([-.9,0,-1],[-.4,3.6,.1],.12),HOLZ],[balken([.9,0,-1],[.4,3.6,.1],.12),HOLZ]]),
 'Drückjagdbock':()=>koerper([...beine(1.7,.8,1.05),[kiste(1.8,.12,1.8,0,1.7,0),HOLZ],...gelaender(1.8,1.7),[kiste(1,.1,.4,0,2.3,.35),HOLZ],...leiter([0,1.9],[1.8,.9])]),
 'Fahrbare Kanzel':()=>koerper([rad(-1.15),rad(1.15),[kiste(2,.18,2.3,0,.75,0),'#5b6168'],[kiste(.14,.14,2,0,.72,-2),'#5b6168'],[kiste(.1,.75,.1,0,0,-2.9),'#5b6168'],...kabine(.93),...leiter([0,1.9],[1.1,1.05])]),
 'Ansitzschirm':()=>koerper([...[[0,-1.1,2.3,.16],[-1.1,-.3,.16,1.6],[1.1,-.3,.16,1.6]].map(([x,z,b,t])=>[kiste(b,1.25,t,x,0,z),GRUEN]),...[[-1.1,-1.1],[1.1,-1.1],[-1.1,.5],[1.1,.5]].map(([x,z])=>[kiste(.12,1.6,.12,x,0,z),HOLZ]),[kiste(.5,.5,.4,0,0,.1),HELL]]),
 'Erdsitz':()=>koerper([[new T.IcosahedronGeometry(1.9,1).scale(1.1,.42,1).translate(0,.1,0),'#8a9a55'],[kiste(1.9,1.1,1.9,0,.5,0),HELL],[kiste(1.94,.3,1.94,0,.95,0),GLAS],[new T.BoxGeometry(2.5,.16,2.5).rotateX(.1).translate(0,1.75,0),DACH]]),
 'Klettersitz':()=>koerper([[new T.CylinderGeometry(.22,.32,8,7).translate(0,4,0),DUNKEL],[kugel(2.2,9,.9),'#76a33e'],[kiste(.9,.1,.9,0,3.2,-.65),HELL],[kiste(.9,.1,.5,0,4.1,-.5),HELL],[kiste(.9,.08,.08,0,4.7,-1.05),HOLZ],[balken([-.4,3.2,-1],[-.4,4.7,-1.05],.07),HOLZ],[balken([.4,3.2,-1],[.4,4.7,-1.05],.07),HOLZ]]).rotateY(Math.PI),
 'Sonstiger Ansitz':()=>koerper([...beine(3,.8,1.2),[kiste(1.8,.12,1.8,0,3,0),HOLZ],...gelaender(3.1,1.7),...[[1,1],[1,-1],[-1,1],[-1,-1]].map(([x,z])=>[kiste(.1,2,.1,x*.8,3.1,z*.8),HOLZ]),[new T.BoxGeometry(2.2,.12,2.2).rotateX(.13).translate(0,5.2,0),DACH],...leiter([0,2.4],[3.1,.9])])};
const BAUM={
 fichte:()=>koerper([[stamm(.03,.2),'#6b4a30'],[kegel(.25,.55,.14),'#245a40'],[kegel(.18,.5,.5),'#2f6e4c']]),
 laub:()=>koerper([[stamm(.04,.45),'#77573a'],[kugel(.34,.66),'#76a33e']]),
 kiefer:()=>koerper([[stamm(.035,.7),'#a8693f'],[kugel(.26,.8,.7),'#4d7d52']]),
 laerche:()=>koerper([[stamm(.03,.2),'#6b4a30'],[kegel(.2,.86,.14),'#c2b04a']]),
 birke:()=>koerper([[stamm(.03,.5),'#eeeae0'],[kugel(.24,.68,1.3),'#a5c552']]),
 jung:()=>koerper([[kegel(.34,1,0,5),'#4fa070']]),
 busch:()=>koerper([[kugel(.5,.35,.8),'#93b455']]),
 schilf:()=>koerper([[kegel(.22,1,0,4),'#c9c987']]),
 stubben:()=>koerper([[new T.CylinderGeometry(.42,.5,1,6).translate(0,.5,0),'#a07c55']])};
const HAUS=()=>koerper([[new T.BoxGeometry(1,.6,1).translate(0,.3,0),'#f2eadb'],[(()=>{const g=new T.BufferGeometry(),a=[-.52,.6,.52],b=[.52,.6,.52],c=[.52,.6,-.52],d=[-.52,.6,-.52],e=[-.52,1,0],f=[.52,1,0];g.setAttribute('position',new T.Float32BufferAttribute([a,b,f,a,f,e,c,d,e,c,e,f,b,c,f,d,a,e].flat(),3));return g})(),'#b5563c']]);
aus.Modelle={ANSITZ,BAUM,HAUS};
})(window);
