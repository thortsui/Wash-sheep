// 羊、工具
const D=Math.PI/180;
export const SHEEP_BONES={head:'head',neck:'neck',body:'spine',root:'hips',tail:'tail_0',ears:['earL_0','earR_0'],jaw:'jaw',legs:['frontUpperL','frontUpperR','backUpperL','backUpperR'],knees:['frontLowerL','frontLowerR','backLowerL','backLowerR'],feet:['backFootL','backFootR']};
const lum=c=>.3*c[0]+.59*c[1]+.11*c[2];
export async function sheepBase({L,src,T}){
 const m=await src('animal_land','al_sheep');L.comps(m);
 L.spin(m,'head',[0,1,0],-15); // 原本頭歪向一邊，轉正
 const vm=[];m.fm.forEach((f,i)=>{for(let k=0;k<3;k++)vm[m.idx[i*3+k]]=[f,m.fc[i]]});
 const eyeC={};for(const c of m.comps)if(c.mat=='gloss'){const s=c.id<31?'L':'R';}
 // 眼睛放大，比較可愛
 for(const g of[[28,29,30],[31,32,33]]){const set=new Set();m.fc.forEach((c,i)=>{if(g.includes(c))for(let k=0;k<3;k++)set.add(m.idx[i*3+k])});let c=[0,0,0];for(const v of set)for(let q=0;q<3;q++)c[q]+=m.pos[v*3+q]/set.size;for(const v of set)for(let q=0;q<3;q++)m.pos[v*3+q]=c[q]+(m.pos[v*3+q]-c[q])*1.45+(q==2?.004:0)}
 L.tint(m,(c,i)=>{const[f,k]=vm[i];
  if(f=='knit'){const l=Math.min(1,.62+.42*lum(c)/.63);return[l,l,l]} // 中性白，只留凹處的陰影
  if(f=='gloss'){return [28,31].includes(k)?[1,1,1]:[29,32].includes(k)?[.012,.01,.012]:[.2,.09,.03]}
  const l=lum(c);
  if([12,13,14,15].includes(k))return[.16,.06,.055];if(k==10)return[.85,.3,.32];
  if([16,18].includes(k))return[.9,.5,.46];
  if([20,22,24,26].includes(k)&&m.pos[i*3+1]<.075)return[.1,.065,.05];
  const s=Math.min(1.12,.72+.4*l/.06);return[.8*s,.56*s,.4*s].map(x=>Math.min(1,x))});
 m.fm=m.fm.map(f=>f=='knit'?'wool':f=='gloss'?'eye':'skin');
 const b=L.bbox(m);L.move(m,-(b.min[0]+b.max[0])/2,-b.min[1],0);L.scale(m,2.45);return m}
export async function woolMats(L,m){return{wool:{rough:.95,normal:await L.sharp(m.tex.knit.NormalTexture).resize(256).webp({quality:70}).toBuffer()},skin:{rough:.75},eye:{rough:.25}}}
const sheepInfo=(m,L,r3)=>({bones:SHEEP_BONES,back:r3([0,m.top,-.35]),headPos:r3(L.bpos(m,'head').toArray())});
export default{
 async sheep(c,n){const{L,put,r3}=c,m=await sheepBase(c),mats=await woolMats(L,m);let s=L.simplify(m,7700,{keep:{skin:.8,eye:1.2},err:.004});s=L.ownNormals(s,100);s.top=1.92;
  await put(n,s,{mats,...sheepInfo(s,L,r3),notes:'站立、面向 +Z。材質 wool（中性白，帶織紋法線貼圖）、skin（臉和腳，淺膚色，可再乘顏色）、eye（眼睛，不要上色也不要弄髒）。背高約 1.9。骨頭靜止時旋轉都是 0，直接設 rotation.x 就能擺腿、點頭。'})},
 async sheep_lite(c,n){const{L,put,r3}=c,m=await sheepBase(c);let s=L.simplify(m,2350,{keep:{skin:.75,eye:.8},err:.01});s=L.ownNormals(s,100);s.top=1.92;
  await put(n,s,{...sheepInfo(s,L,r3),notes:'羊群用，大小、骨頭、材質名稱都和 sheep 一樣，沒有貼圖。'})},
 async tool_water({L,src,put,r3,T},n){
  const g=await src('tool_garden','tool_garden_foamgun');L.comps(g);g.bones=null;L.filt(g,(i,c)=>[11,12,13,14].includes(c.id));
  L.tint(g,(c,v)=>null);const col={11:'#d8362a',12:'#2b2d31',13:'#2b2d31',14:'#f2b01e'};paint(L,T,g,col);
  L.move(g,0,-.165,.33);L.scale(g,1.45,1.3,1.3); // 握把中心放到原點
  const w=await src('machine','machine_pressure_washer');L.comps(w);const lance=L.filt(w,(i,c)=>[21,33,34].includes(c.id));paint(L,T,lance,{21:'#9aa3ab',33:'#d8362a',34:'#f2b01e'});
  // 噴管原本斜斜靠著機身：先扳直（接頭中心 → 噴嘴中心變成直線），再轉成朝 +Z、加粗
  const c0=L.partCen(lance,[34]),c1=L.partCen(lance,[33]),kx=(c1.x-c0.x)/(c1.y-c0.y),kz=(c1.z-c0.z)/(c1.y-c0.y);for(let i=0;i<lance.pos.length;i+=3){const d=lance.pos[i+1]-c0.y;lance.pos[i]-=c0.x+kx*d;lance.pos[i+2]-=c0.z+kz*d}
  L.move(lance,0,-L.bbox(lance).min[1],0);L.rotX(lance,Math.PI/2);L.scale(lance,2.2,2.2,1.05);L.move(lance,0,.133,.165);
  const hole=L.geo(new T.CircleGeometry(.03,16).translate(0,.133,L.bbox(lance).max[2]+.002),'#17181a','paint'),cone=L.geo(new T.CylinderGeometry(.034,.034,.05,14).rotateX(Math.PI/2).translate(0,.133,.16),'#2b2d31','paint');
  let m=L.join(clean(g),clean(lance),cone,hole);m.fm=m.fm.map(()=>'tool');m=L.simplify(m,1900);m=L.ownNormals(m,45);const q=L.bbox(m);
  await put(n,m,{mats:{tool:{rough:.45}},box:1,muzzle:r3([0,.133,q.max[2]]),hose:r3([0,-.105,-.065]),notes:'原點＝右手握把中心，槍口 +Z。hose＝握把底部接水管的位置。'})},
 async tool_foam({L,src,put,r3,T},n){const m=await src('gun_fantasy','gun_fantasy_bubble_gatling');m.bones=null;L.comps(m);L.filt(m,(i,c)=>c.id<21);
  m.fm=m.fm.map(f=>f=='jelly'?'tank':'tool');m.jnt.fill(0);L.move(m,0,-.062,.21);L.scale(m,1.75);
  let s=L.simplify(m,2700);s=L.ownNormals(s,50);const q=L.bbox(s);await put(n,s,{mats:{tool:{rough:.4},tank:{rough:.2,alpha:.75}},box:1,muzzle:r3([0,(.163-.062)*1.75,q.max[2]]),hose:r3([0,-.1,-.07]),notes:'原點＝右手握把中心，9 個泡泡孔朝 +Z。muzzle 是孔群中心，孔群半徑約 0.12。'})},
 async tool_dryer({L,src,put,r3,T},n){const m=await src('furniture','fu_hair_dryer');L.comps(m);L.filt(m,(i,c)=>![1,2,10].includes(c.id));L.move(m,-.022,-.085,-.02);L.rotY(m,90*D);L.scale(m,2.7);
  m.fm=m.fm.map(()=>'tool');let s=L.simplify(m,2300);s=L.ownNormals(s,50);const q=L.bbox(s);await put(n,s,{mats:{tool:{rough:.4}},box:1,muzzle:r3([0,(.193-.085)*2.7,q.max[2]]),hose:r3([0,-.18,-.01]),notes:'原點＝右手握把中心，出風口 +Z。電線已移除。'})},
};
export function paint(L,T,m,map){const c=new T.Color();m.fc.forEach((k,i)=>{if(map[k]){c.set(map[k]);for(let q=0;q<3;q++){const v=m.idx[i*3+q];m.col[v*3]=c.r;m.col[v*3+1]=c.g;m.col[v*3+2]=c.b}}});return m}
export const clean=m=>{delete m.fc;m.bones=null;return m};
