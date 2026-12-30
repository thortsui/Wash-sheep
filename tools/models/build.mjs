// 產生 assets/models/ 的全部模型與 manifest.json。
// 用法：DEPS=<裝有 @gltf-transform/core、extensions、functions、meshoptimizer、draco3dgltf、sharp、three 的資料夾> node tools/models/build.mjs [只做名稱含此字的…]
// 來源是 ../3D Model/glb（只讀）。
import fs from'node:fs';import path from'node:path';import{fileURLToPath,pathToFileURL}from'node:url';import*as L from'./lib.mjs';
const H=path.dirname(fileURLToPath(import.meta.url)),ROOT=path.resolve(H,'../..'),LIB=path.resolve(ROOT,'../3D Model/glb'),OUT=path.join(ROOT,'assets/models'),ONLY=process.argv.slice(2);
const MF=path.join(OUT,'manifest.json'),man=fs.existsSync(MF)?JSON.parse(fs.readFileSync(MF,'utf8')):{};
const r3=a=>a.map(x=>+x.toFixed(3));
export const src=(c,id)=>L.load(path.join(LIB,c,id+'.glb'));
async function put(name,m,o={}){const{mats,parts=[],...extra}=o,whole=parts.length?L.join(m,...parts.map(p=>L.move({...L.clone(p.m),bones:null},...p.pos))):m,b=L.bbox(whole),size=await L.save(m,path.join(OUT,name+'.glb'),{mats,parts});m=whole;
 man[name]={file:name+'.glb',scale:1,yaw:0,tris:L.count(m),size:r3(b.size),...(Math.abs(b.min[1])>.01||extra.box?{min:r3(b.min),max:r3(b.max)}:{}),mats:[...new Set(m.fm)],...extra};delete man[name].box;
 console.log(name.padEnd(24),String(L.count(m)).padStart(6),'面',(size/1024).toFixed(0).padStart(4)+'KB',r3(b.size).join('×'),man[name].mats.join())}
const ctx={L,src,put,man,r3,T:L.THREE,ROOT,H};
for(const f of fs.readdirSync(H).filter(f=>/^part_.*\.mjs$/.test(f)).sort()){const jobs=(await import(pathToFileURL(path.join(H,f)).href)).default;
 for(const[n,fn]of Object.entries(jobs))if(!ONLY.length||ONLY.some(o=>n.includes(o)))await fn(ctx,n)}
fs.mkdirSync(OUT,{recursive:true});fs.writeFileSync(MF,'{\n'+Object.keys(man).filter(k=>fs.existsSync(path.join(OUT,man[k].file))).map(k=>JSON.stringify(k)+': '+JSON.stringify(man[k])).join(',\n')+'\n}\n');
let t=0;for(const k in man)t+=fs.statSync(path.join(OUT,man[k].file)).size;console.log('合計',Object.keys(man).length,'件',(t/1048576).toFixed(2),'MB');
