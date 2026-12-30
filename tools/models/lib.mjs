// 共用工具：把模型庫的 glb 讀成簡單的三角形資料，拆零件、換姿勢、減面，再寫成遊戲用的 glb。
import path from 'node:path';import fs from 'node:fs';import{createRequire}from'node:module';import{pathToFileURL}from'node:url';
const req=createRequire(path.join(process.env.DEPS||process.cwd(),'x.js')),imp=async n=>import(pathToFileURL(req.resolve(n)).href);
export const{NodeIO,Document}=await imp('@gltf-transform/core');
const{ALL_EXTENSIONS}=await imp('@gltf-transform/extensions');export const F=await imp('@gltf-transform/functions');
const{MeshoptSimplifier}=await imp('meshoptimizer');const draco=(await imp('draco3dgltf')).default;
export const sharp=(await imp('sharp')).default;export const THREE=await imp('three');
await MeshoptSimplifier.ready;MeshoptSimplifier.useExperimentalFeatures=true;
export const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'draco3d.decoder':await draco.createDecoderModule(),'draco3d.encoder':await draco.createEncoderModule()});
const V3=THREE.Vector3,Q=THREE.Quaternion,M4=THREE.Matrix4;

// 讀檔 → {tris:[{mat,comp,...}], verts, bones}
// verts：pos,nrm,uv,col(線性),jnt,wgt（每點 3,3,2,3,4,4 個數字）；faces：a,b,c；fm：每面的材質名稱；fc：每面的零件編號
export async function load(file){
 const doc=await io.read(file),R=doc.getRoot(),skin=R.listSkins()[0];
 const m={pos:[],nrm:[],uv:[],col:[],jnt:[],wgt:[],idx:[],fm:[],bones:null,tex:{}};
 if(skin){const js=skin.listJoints();m.bones=js.map(j=>({name:j.getName(),parent:js.indexOf(R.listNodes().find(n=>n.listChildren().includes(j))),world:new M4().fromArray(j.getWorldMatrix())}));const ib=skin.getInverseBindMatrices();m.ib=js.map((_,i)=>new M4().fromArray(ib.getElement(i,[])))}
 for(const n of R.listNodes()){const me=n.getMesh();if(!me)continue;const W=new M4().fromArray(n.getWorldMatrix()),N=new THREE.Matrix3().getNormalMatrix(W);
  for(const p of me.listPrimitives()){const b=m.pos.length/3,A=s=>p.getAttribute(s),P=A('POSITION'),NN=A('NORMAL'),U=A('TEXCOORD_0'),C=A('COLOR_0'),J=A('JOINTS_0'),G=A('WEIGHTS_0'),mt=p.getMaterial(),bc=mt.getBaseColorFactor(),t=[];
   for(const k of['BaseColorTexture','NormalTexture']){const x=mt['get'+k]();if(x)(m.tex[mt.getName()]||={})[k]=x.getImage()}
   for(let i=0;i<P.getCount();i++){P.getElement(i,t);let v=new V3(t[0],t[1],t[2]);if(!skin)v.applyMatrix4(W);m.pos.push(v.x,v.y,v.z);
    NN.getElement(i,t);v.set(t[0],t[1],t[2]);if(!skin)v.applyMatrix3(N);v.normalize();m.nrm.push(v.x,v.y,v.z);
    if(U){U.getElement(i,t);m.uv.push(t[0],t[1])}else m.uv.push(0,0);
    if(C){C.getElement(i,t);m.col.push(t[0]*bc[0],t[1]*bc[1],t[2]*bc[2])}else m.col.push(bc[0],bc[1],bc[2]);
    if(skin&&J){J.getElement(i,t);m.jnt.push(...t.slice(0,4));G.getElement(i,t);m.wgt.push(...t.slice(0,4))}else{m.jnt.push(0,0,0,0);m.wgt.push(1,0,0,0)}}
   const I=p.getIndices().getArray();for(let i=0;i<I.length;i+=3){m.idx.push(b+I[i],b+I[i+1],b+I[i+2]);m.fm.push(mt.getName())}}}
 if(skin){ // 先把目前姿勢烘進頂點（通常本來就相同）
  const S=m.bones.map((b,i)=>b.world.clone().multiply(m.ib[i]));skinVerts(m,S)}
 return m}
function skinVerts(m,S){const v=new V3(),n=new V3(),a=new V3(),b=new V3(),t=new V3();
 for(let i=0;i<m.pos.length/3;i++){v.fromArray(m.pos,i*3);n.fromArray(m.nrm,i*3);a.set(0,0,0);b.set(0,0,0);
  for(let k=0;k<4;k++){const w=m.wgt[i*4+k];if(!w)continue;const X=S[m.jnt[i*4+k]];a.addScaledVector(t.copy(v).applyMatrix4(X),w);b.addScaledVector(t.copy(n).transformDirection(X),w)}
  a.toArray(m.pos,i*3);b.normalize().toArray(m.nrm,i*3)}}

// 拆零件：同材質、位置相連的面算同一塊
export function comps(m){const key=new Map(),n=m.pos.length/3,par=[...Array(n).keys()],f=x=>{while(par[x]!=x)x=par[x]=par[par[x]];return x};
 const vm=[];for(let i=0;i<m.fm.length;i++)for(let k=0;k<3;k++)vm[m.idx[i*3+k]]=m.fm[i];
 for(let i=0;i<n;i++){const k=vm[i]+[0,1,2].map(q=>Math.round(m.pos[i*3+q]*2e4)).join();if(key.has(k))par[f(i)]=f(key.get(k));else key.set(k,i)}
 for(let i=0;i<m.idx.length;i+=3){const a=f(m.idx[i]);par[f(m.idx[i+1])]=a;par[f(m.idx[i+2])]=f(a)}
 const id=new Map(),L=[];m.fc=m.fm.map((mt,i)=>{const r=f(m.idx[i*3]);if(!id.has(r)){id.set(r,L.length);L.push({id:L.length,mat:mt,tris:0,min:[9,9,9],max:[-9,-9,-9],col:[0,0,0],bone:{}})}
  const c=L[id.get(r)];c.tris++;for(let k=0;k<3;k++){const v=m.idx[i*3+k];for(let q=0;q<3;q++){c.min[q]=Math.min(c.min[q],m.pos[v*3+q]);c.max[q]=Math.max(c.max[q],m.pos[v*3+q]);c.col[q]+=m.col[v*3+q]}
   if(m.bones){let b=0;for(let w=1;w<4;w++)if(m.wgt[v*4+w]>m.wgt[v*4+b])b=w;const nm=m.bones[m.jnt[v*4+b]].name;c.bone[nm]=(c.bone[nm]||0)+1}}return c.id});
 for(const c of L){c.col=c.col.map(x=>x/c.tris/3);c.bone=Object.entries(c.bone).sort((a,b)=>b[1]-a[1]).map(x=>x[0])}
 return m.comps=L}
export function filt(m,fn){const I=[],M=[],C=[];for(let i=0;i<m.fm.length;i++)if(fn(i,m.fc?m.comps[m.fc[i]]:null)){I.push(m.idx[i*3],m.idx[i*3+1],m.idx[i*3+2]);M.push(m.fm[i]);C.push(m.fc?.[i])}m.idx=I;m.fm=M;if(m.fc)m.fc=C;return m}
export const centroid=(m,i)=>[0,1,2].map(q=>(m.pos[m.idx[i*3]*3+q]+m.pos[m.idx[i*3+1]*3+q]+m.pos[m.idx[i*3+2]*3+q])/3);
export function xform(m,M){const N=new THREE.Matrix3().getNormalMatrix(M),v=new V3();for(let i=0;i<m.pos.length;i+=3){v.fromArray(m.pos,i).applyMatrix4(M).toArray(m.pos,i);v.fromArray(m.nrm,i).applyMatrix3(N).normalize().toArray(m.nrm,i)}
 if(M.determinant()<0)for(let i=0;i<m.idx.length;i+=3)[m.idx[i],m.idx[i+1]]=[m.idx[i+1],m.idx[i]];if(m.bones)for(const b of m.bones)b.world.premultiply(M);return m}
export const move=(m,x,y,z)=>xform(m,new M4().makeTranslation(x,y,z)),scale=(m,s,t=s,u=s)=>xform(m,new M4().makeScale(s,t,u)),rotY=(m,a)=>xform(m,new M4().makeRotationY(a)),rotX=(m,a)=>xform(m,new M4().makeRotationX(a)),rotZ=(m,a)=>xform(m,new M4().makeRotationZ(a));
export function bbox(m){const a=[9e9,9e9,9e9],b=[-9e9,-9e9,-9e9];for(const v of m.idx)for(let q=0;q<3;q++){a[q]=Math.min(a[q],m.pos[v*3+q]);b[q]=Math.max(b[q],m.pos[v*3+q])}return{min:a,max:b,size:b.map((x,i)=>x-a[i]),cen:b.map((x,i)=>(x+a[i])/2)}}
export function join(...ms){const o={pos:[],nrm:[],uv:[],col:[],jnt:[],wgt:[],idx:[],fm:[],bones:ms[0].bones,tex:Object.assign({},...ms.map(m=>m.tex||{}))};for(const m of ms){const b=o.pos.length/3;for(const k of['pos','nrm','uv','col','jnt','wgt'])for(const x of m[k])o[k].push(x);for(const i of m.idx)o.idx.push(i+b);for(const f of m.fm)o.fm.push(f)}return o}
// three.js 幾何 → 我們的格式。col 是 sRGB 色碼；flat＝每面獨立法線
export function geo(g,col,mat='paint',flat=false){if(flat&&g.index)g=g.toNonIndexed();if(flat)g.computeVertexNormals();const n=g.attributes.position.count,c=new THREE.Color(col),m={pos:[...g.attributes.position.array],nrm:[...g.attributes.normal.array],uv:g.attributes.uv?[...g.attributes.uv.array]:Array(n*2).fill(0),col:[],jnt:Array(n*4).fill(0),wgt:[],idx:g.index?[...g.index.array]:[...Array(n).keys()],tex:{}};for(let i=0;i<n;i++){m.col.push(c.r,c.g,c.b);m.wgt.push(1,0,0,0)}m.fm=Array(m.idx.length/3).fill(mat);return m}
export function tint(m,fn){const s=new Set(m.idx);for(const i of s){const r=fn([m.col[i*3],m.col[i*3+1],m.col[i*3+2]],i);if(r){m.col[i*3]=r[0];m.col[i*3+1]=r[1];m.col[i*3+2]=r[2]}}return m}

// 骨架：turn(世界座標的旋轉) 套在某骨頭與它的子孫上，頂點跟著動
export const bone=(m,n)=>m.bones.findIndex(b=>b.name==n);
const kids=(m,i)=>{const o=[i];for(let k=0;k<m.bones.length;k++)if(m.bones[k].parent==i)o.push(...kids(m,k));return o};
export const bpos=(m,n)=>new V3().setFromMatrixPosition(m.bones[bone(m,n)].world);
export function poseWith(m,list){const old=m.bones.map(b=>b.world.clone());for(const[n,q]of list){const i=bone(m,n),p=new V3().setFromMatrixPosition(m.bones[i].world),X=new M4().makeTranslation(p.x,p.y,p.z).multiply(new M4().makeRotationFromQuaternion(q)).multiply(new M4().makeTranslation(-p.x,-p.y,-p.z));for(const k of kids(m,i)){m.bones[k].world.premultiply(X);m.bones[k].q=q.clone().multiply(m.bones[k].q||new Q())}}
 skinVerts(m,m.bones.map((b,i)=>b.world.clone().multiply(old[i].invert())));return m}
export const aim=(m,n,child,dir)=>poseWith(m,[[n,new Q().setFromUnitVectors(bpos(m,child).sub(bpos(m,n)).normalize(),new V3(...dir).normalize())]]);
export const spin=(m,n,axis,deg)=>poseWith(m,[[n,new Q().setFromAxisAngle(new V3(...axis).normalize(),deg*Math.PI/180)]]);
export const clone=m=>({...m,pos:[...m.pos],nrm:[...m.nrm],col:[...m.col],idx:[...m.idx],fm:[...m.fm],fc:m.fc&&[...m.fc],bones:m.bones?.map(b=>({...b,q:b.q?.clone(),world:b.world.clone()}))});
// 刪掉用不到的骨頭（權重併到父骨頭）
export function dropBones(m,re){const map=m.bones.map((b,i)=>{let k=i;while(re.test(m.bones[k].name)&&m.bones[k].parent>=0)k=m.bones[k].parent;return k}),keep=[...new Set(map)].sort((a,b)=>a-b),ni=new Map(keep.map((k,i)=>[k,i]));m.jnt=m.jnt.map(j=>ni.get(map[j]));m.bones=keep.map(k=>({...m.bones[k],parent:m.bones[k].parent<0?-1:ni.get(map[m.bones[k].parent])}));return m}

export const count=m=>m.idx.length/3;
// 減面：各材質分開，target 是總面數；keep 的材質少減一點
export function simplify(m,target,{keep={},err=.01,lock=false}={}){
 const mats=[...new Set(m.fm)],tot=mats.reduce((s,n)=>s+m.fm.filter(x=>x==n).length*(keep[n]||1),0);const I=[],M=[];
 for(const n of mats){let ix=[];for(let i=0;i<m.fm.length;i++)if(m.fm[i]==n)ix.push(m.idx[i*3],m.idx[i*3+1],m.idx[i*3+2]);
  const goal=Math.round(Math.min(ix.length/3,ix.length/3*(keep[n]||1)*target/tot))*3;
  // 先壓成獨立頂點並焊接完全相同的點
  const map=new Map(),P=[],A=[],src=[],loc=ix.map(v=>{const k=[...[0,1,2].map(q=>Math.round(m.pos[v*3+q]*1e5)),...[0,1,2].map(q=>Math.round(m.nrm[v*3+q]*20)),...[0,1,2].map(q=>Math.round(m.col[v*3+q]*60)),Math.round(m.uv[v*2]*2048),Math.round(m.uv[v*2+1]*2048)].join();let i=map.get(k);if(i===undefined){i=P.length/3;map.set(k,i);src.push(v);P.push(m.pos[v*3],m.pos[v*3+1],m.pos[v*3+2]);A.push(m.nrm[v*3],m.nrm[v*3+1],m.nrm[v*3+2],m.col[v*3],m.col[v*3+1],m.col[v*3+2])}return i});
  let o=new Uint32Array(loc);const Pf=new Float32Array(P),Af=new Float32Array(A);
  for(let e=err,k=0;k<9&&o.length>goal*1.03;k++,e*=1.7){const[r]=MeshoptSimplifier.simplifyWithAttributes(o,Pf,3,Af,6,[.25,.25,.25,.6,.6,.6],null,goal,e,['Permissive','Prune']);if(r.length)o=r}
  for(const i of o)I.push(src[i]);for(let i=0;i<o.length;i+=3)M.push(n)}
 m.idx=I;m.fm=M;delete m.fc;return m}
export function ownNormals(m,deg=50){ // 減面後重算法線，超過角度的邊保持銳利
 const n=m.idx.length/3,fn=[],at=new Map(),v=[new V3(),new V3(),new V3()];for(let i=0;i<n;i++){for(let k=0;k<3;k++)v[k].fromArray(m.pos,m.idx[i*3+k]*3);const c=new V3().crossVectors(v[1].clone().sub(v[0]),v[2].clone().sub(v[0]));fn.push(c);for(let k=0;k<3;k++){const q=v[k].toArray().map(x=>Math.round(x*1e4)).join();(at.get(q)||at.set(q,[]).get(q)).push(i)}}
 const un=fn.map(x=>x.clone().normalize()),co=Math.cos(deg*Math.PI/180),o={...m,pos:[],nrm:[],uv:[],col:[],jnt:[],wgt:[],idx:[]};
 for(let i=0;i<n;i++)for(let k=0;k<3;k++){const s=m.idx[i*3+k],p=m.pos.slice(s*3,s*3+3),q=p.map(x=>Math.round(x*1e4)).join(),a=new V3();for(const j of at.get(q))if(un[i].dot(un[j])>=co)a.add(fn[j]);a.normalize();if(!(a.length()>.5))a.fromArray(m.nrm,s*3);o.idx.push(o.pos.length/3);o.pos.push(...p);o.nrm.push(a.x,a.y,a.z);o.uv.push(m.uv[s*2],m.uv[s*2+1]);o.col.push(...m.col.slice(s*3,s*3+3));o.jnt.push(...m.jnt.slice(s*4,s*4+4));o.wgt.push(...m.wgt.slice(s*4,s*4+4))}
 return o}

// 寫檔。mats：名稱→{rough,metal,emissive,map(webp),normal(webp),alpha,double}；沒列的用預設。骨頭靜止時旋轉都歸零，程式直接轉 rotation 就好
// parts：[{name,m,pos}] 可以動的零件，各自是獨立節點，原點在轉軸上
export async function save(m,file,{mats={},uvMats=[],parts=[]}={}){const doc=new Document(),buf=doc.createBuffer(),sc=doc.createScene(),me=doc.createMesh('mesh'),nd=doc.createNode(path.basename(file,'.glb')).setMesh(me),acc=(t,a)=>doc.createAccessor().setType(t).setArray(a).setBuffer(buf),tex={};sc.addChild(nd);
 if(m.bones){const p=m.bones.map(b=>new V3().setFromMatrixPosition(b.world)),js=m.bones.map((b,i)=>doc.createNode(b.name.replace(/[.\s]/g,'')).setTranslation((b.parent<0?p[i]:p[i].clone().sub(p[b.parent])).toArray()));m.bones.forEach((b,i)=>(b.parent<0?nd:js[b.parent]).addChild(js[i]));const root=js[m.bones.findIndex(b=>b.parent<0)];nd.removeChild(root);sc.addChild(root);const ib=new Float32Array(js.length*16);p.forEach((q,i)=>new M4().makeTranslation(-q.x,-q.y,-q.z).toArray(ib,i*16));const sk=doc.createSkin('skin').setInverseBindMatrices(acc('MAT4',ib)).setSkeleton(root);js.forEach(j=>sk.addJoint(j));nd.setSkin(sk)}
 const MT={},all=[[m,me]];for(const p of parts){const q=doc.createMesh(p.name);nd.addChild(doc.createNode(p.name).setTranslation(p.pos).setMesh(q));all.push([p.m,q])}
 for(const[m,me]of all)for(const n of[...new Set(m.fm)]){const o=mats[n]||{},had=MT[n],mt=MT[n]||=doc.createMaterial(n).setRoughnessFactor(o.rough??.8).setMetallicFactor(o.metal??0).setDoubleSided(!!o.double);if(!had&&o.emissive)mt.setEmissiveFactor(o.emissive);if(o.alpha!=null)mt.setBaseColorFactor([1,1,1,o.alpha]).setAlphaMode('BLEND');
  if(!had)for(const[k,s]of[['map','BaseColorTexture'],['normal','NormalTexture']])if(o[k])mt['set'+s](doc.createTexture(n+'_'+k).setImage(o[k]).setMimeType('image/webp'));
  const map=new Map(),A={pos:[],nrm:[],uv:[],col:[],jnt:[],wgt:[]},I=[],uv=!!(o.map||o.normal)||uvMats.includes(n);for(let i=0;i<m.fm.length;i++)if(m.fm[i]==n)for(let k=0;k<3;k++){const v=m.idx[i*3+k],key=[...m.pos.slice(v*3,v*3+3).map(x=>Math.round(x*1e5)),...m.nrm.slice(v*3,v*3+3).map(x=>Math.round(x*100)),...m.col.slice(v*3,v*3+3).map(x=>Math.round(x*250)),...(uv?m.uv.slice(v*2,v*2+2).map(x=>Math.round(x*4096)):[])].join();let j=map.get(key);if(j===undefined){j=A.pos.length/3;map.set(key,j);for(const[a,s]of[['pos',3],['nrm',3],['uv',2],['col',3],['jnt',4],['wgt',4]])for(let q=0;q<s;q++)A[a].push(m[a][v*s+q])}I.push(j)}
  const pr=doc.createPrimitive().setMaterial(mt).setIndices(acc('SCALAR',A.pos.length/3<65536?new Uint16Array(I):new Uint32Array(I))).setAttribute('POSITION',acc('VEC3',new Float32Array(A.pos))).setAttribute('NORMAL',acc('VEC3',new Float32Array(A.nrm))).setAttribute('COLOR_0',acc('VEC3',new Float32Array(A.col)));
  if(uv)pr.setAttribute('TEXCOORD_0',acc('VEC2',new Float32Array(A.uv)));
  if(m.bones)pr.setAttribute('JOINTS_0',acc('VEC4',new Uint8Array(A.jnt))).setAttribute('WEIGHTS_0',acc('VEC4',new Float32Array(A.wgt)));me.addPrimitive(pr)}
 if(Object.values(mats).some(o=>o.map||o.normal))doc.createExtension((await imp('@gltf-transform/extensions')).EXTTextureWebP).setRequired(true);
 await doc.transform(F.draco({quantizePosition:13,quantizeNormal:9,quantizeColor:9,quantizeTexcoord:12}));fs.mkdirSync(path.dirname(file),{recursive:true});await io.write(file,doc);return fs.statSync(file).size}

// 兩節 IK：讓 hand 到 target，手肘朝 pole
export function reach(m,up,low,hand,target,pole){const S=bpos(m,up),E=bpos(m,low),H=bpos(m,hand),a=S.distanceTo(E),b=E.distanceTo(H),d=new V3(...target).sub(S),D=Math.min(d.length(),(a+b)*.985);d.normalize();const x=(a*a-b*b+D*D)/(2*D),h=Math.sqrt(Math.max(0,a*a-x*x)),p=new V3(...pole);p.addScaledVector(d,-p.dot(d)).normalize();
 const e=S.clone().addScaledVector(d,x).addScaledVector(p,h),t=S.clone().addScaledVector(d,D);aim(m,up,low,e.clone().sub(S).toArray());aim(m,low,hand,t.sub(bpos(m,low)).toArray())}
// 把手轉成：握把軸 g0 朝 g1、手背方向 p0 朝 p1（g0、p0 是模型原本姿勢量到的方向，會跟著骨頭已累積的旋轉走）
const basis=(g,p)=>{g=g.clone().normalize();p=p.clone().addScaledVector(g,-p.dot(g)).normalize();return new M4().makeBasis(g,p,new V3().crossVectors(g,p))};
export function orient(m,hand,g0,p0,g1,p1){const q=m.bones[bone(m,hand)].q||new Q();const A=basis(g0.clone().applyQuaternion(q),p0.clone().applyQuaternion(q)),B=basis(new V3(...g1),new V3(...p1));poseWith(m,[[hand,new Q().setFromRotationMatrix(B.multiply(A.transpose()))]])}
export const partCen=(m,ids)=>{const s=new Set();m.fc.forEach((c,i)=>{if(ids.includes(c))for(let k=0;k<3;k++)s.add(m.idx[i*3+k])});const c=new V3();for(const v of s)c.add(new V3().fromArray(m.pos,v*3));return c.divideScalar(s.size)};
