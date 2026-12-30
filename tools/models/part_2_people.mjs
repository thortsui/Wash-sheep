// 四個工作人員、假扮羊的人
import{clean}from'./part_1_core.mjs';
const NAMES={armR:['upperArmR','lowerArmR','handR'],armL:['upperArmL','lowerArmL','handL'],legR:['upperLegR','lowerLegR','footR'],legL:['upperLegL','lowerLegL','footL'],spine:'spine',chest:'chest',head:'head',root:'hips'};
const ARM=['upperArm.R','lowerArm.R','hand.R','upperArm.L','lowerArm.L','hand.L'];
// o：drop(零件編號)、fingers{R,L}＝四指零件（小指→食指）、palm{R,L}、open{L}＝張開的手掌、height
async function person({L,src,put,r3,T},name,cat,id,o){
 const m=await src(cat,id);L.comps(m);const V=(...a)=>new T.Vector3(...a),dir={};
 for(const s of['R','L']){const f=o.fingers[s],a=L.partCen(m,[f[0]]),b=L.partCen(m,[f[3]]),fc=L.partCen(m,f),p=L.partCen(m,[o.palm[s]]);dir[s]={g:b.sub(a).normalize(),p:p.clone().sub(fc).normalize(),grip:fc.clone().lerp(p,o.open?.[s]?.5:.42)};dir[s].off=dir[s].grip.clone().sub(L.bpos(m,'hand.'+s))}
 L.filt(m,(i,c)=>!o.drop(c));o.pre?.(m);
 // 站直、手放下，烘成新的靜止姿勢
 for(const b of m.bones)b.q=new T.Quaternion();
 for(const[s,x]of[['R',-1],['L',1]]){L.aim(m,'upperLeg.'+s,'lowerLeg.'+s,[x*.05,-1,0]);L.aim(m,'lowerLeg.'+s,'foot.'+s,[x*.03,-1,-.02]);if(o.foot){const y=o.foot[s];L.poseWith(m,[['foot.'+s,m.bones[L.bone(m,'foot.'+s)].q.clone().invert()]]);L.spin(m,'foot.'+s,[0,1,0],y)}
  L.aim(m,'upperArm.'+s,'lowerArm.'+s,[x*(o.wide??.42),-1,-.02]);L.aim(m,'lowerArm.'+s,'hand.'+s,[x*.12,-1,.22]);
  L.orient(m,'hand.'+s,dir[s].g,dir[s].p,o.open?.[s]?[x*-.1,-.15,1]:[x*-.75,-.2,.8],o.open?.[s]?[x*.1,1,0]:[x*.8,.15,.75])}
 o.pose?.(m,L,dir);
 for(const s of['R','L'])for(const k of['g','p','off'])dir[s][k].applyQuaternion(m.bones[L.bone(m,'hand.'+s)].q);
 L.dropBones(m,/^(prop|cape._[012]|skirt|cuff|rag|pony_[012]|hb|scarf|obi|hat|braid|strap)/);for(const b of m.bones)b.q=new T.Quaternion();
 if(o.post){const x=o.post(m);Object.assign(m,x)}
 const face=await L.sharp(o.face?Buffer.from(o.face):m.tex.skin.BaseColorTexture).resize(512).webp({quality:88}).toBuffer();
 m.fm=m.fm.map(f=>f=='skin'?'face':'body');const bb=L.bbox(m);L.move(m,-L.bpos(m,'hips').x,-bb.min[1],-L.bpos(m,'hips').z);const k=(o.height||1.55)/(o.top?o.top-bb.min[1]:bb.size[1]);L.scale(m,k);for(const s of['R','L'])dir[s].off.multiplyScalar(k);
 let s=L.simplify(m,7700,{keep:{face:.95},err:.004});s=L.ownNormals(s,75);
 // 拿工具的姿勢：算成每根骨頭相對靜止姿勢的旋轉
 const h=L.clone(s),toHand=(S,grip,g,p)=>{L.orient(h,'hand.'+S,dir[S].g,dir[S].p,g,p);return grip};
 const solve=(S,grip,g,p,pole)=>{for(let n=0;n<4;n++){const q=h.bones[L.bone(h,'hand.'+S)].q,w=V(...grip).sub(dir[S].off.clone().applyQuaternion(q));L.reach(h,'upperArm.'+S,'lowerArm.'+S,'hand.'+S,w.toArray(),pole);L.orient(h,'hand.'+S,dir[S].g,dir[S].p,g,p)}};
 solve('R',[-.27,.84,.33],[0,1,.25],[-1,0,-.35],[-.6,-1,-.3]);
 if(!o.noHold)solve('L',[.3,.74,.17],o.open?.L?[-.3,0,1]:[0,.35,1],o.open?.L?[1,-.1,-.6]:[1,.2,0],[.8,-.6,-1]); // 左手自然彎在身側
 const hold={},Qs=i=>h.bones[i].q;for(const n of ARM){const i=L.bone(h,n),p=h.bones[i].parent;hold[n.replace('.','')]=r3(Qs(p).clone().invert().multiply(Qs(i)).toArray())}
 const hi=L.bone(h,'hand.R'),gp=L.bpos(h,'hand.R').add(dir.R.off.clone().applyQuaternion(Qs(hi))),lp=L.bpos(h,'hand.L').add(dir.L.off.clone().applyQuaternion(Qs(L.bone(h,'hand.L'))));
 await put(name,s,{mats:{face:{rough:.7,map:face},body:{rough:.85}},bones:NAMES,...(o.noHold?{}:{hand:r3(gp.toArray()),handL:r3(lp.toArray()),handBone:'handR',attach:{bone:'handR',pos:r3(dir.R.off.toArray()),quat:r3(Qs(hi).clone().invert().toArray())},holdPose:hold}),headTop:r3([0,L.bbox(s).max[1],0]),notes:o.notes||'靜止姿勢＝站直、兩手自然放下，骨頭旋轉都是 0。拿工具：把 holdPose 的四元數設到對應骨頭，再把工具放進 attach.bone（位置 pos、旋轉 quat），槍口就會朝 +Z；或直接用 hand（模型座標的握把位置）。走路轉 legR/legL、armR/armL 第一根骨頭的 rotation.x。'});
 return s}
const F=(R,Lh)=>({R,L:Lh});
// 尷尬的臉：八字眉、眼睛飄向旁邊、臉紅、歪嘴、一滴汗（向量畫，左下角留白給沒有貼圖的皮膚用）
const AWKWARD=`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><defs><radialGradient id="b"><stop offset="0" stop-color="#f0604a" stop-opacity=".75"/><stop offset="1" stop-color="#f0604a" stop-opacity="0"/></radialGradient></defs><rect width="512" height="512" fill="#E9BD9C"/><rect y="460" width="51" height="52" fill="#fff"/>
<ellipse cx="118" cy="352" rx="78" ry="50" fill="url(#b)"/><ellipse cx="394" cy="352" rx="78" ry="50" fill="url(#b)"/>
<g fill="#fff" stroke="#C97F5C" stroke-width="7"><ellipse cx="160" cy="286" rx="50" ry="56"/><ellipse cx="352" cy="286" rx="50" ry="56"/></g>
<g fill="#1c1614"><circle cx="184" cy="280" r="19"/><circle cx="376" cy="280" r="19"/></g><g fill="#fff"><circle cx="178" cy="273" r="6"/><circle cx="370" cy="273" r="6"/></g>
<g fill="none" stroke="#2a1d18" stroke-width="17" stroke-linecap="round"><path d="M96 214 Q140 172 200 174"/><path d="M416 214 Q372 172 312 174"/></g>
<path d="M206 392 q17 -18 34 0 t34 0 t34 0" fill="none" stroke="#8a3f30" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
<path transform="translate(-14 112)" d="M436 178 C462 220 466 246 440 248 C412 246 414 220 436 178Z" fill="#7cc9f2" stroke="#4a9fd0" stroke-width="5"/></svg>`;
export default{
 player_mechanic:(c,n)=>person(c,n,'people_job','people_job_mechanic',{drop:c=>[46,47,48].includes(c.id),fingers:F([33,34,35,36],[40,41,42,43]),palm:F(37,44)}),
 player_cleaner:(c,n)=>person(c,n,'people_job','people_job_cleaner',{drop:c=>c.mat=='wood'||c.id>=5&&c.id<=31&&c.bone[0]=='hand.R',fingers:F([60,61,62,63],[68,69,70,71]),palm:F(64,72)}),
 player_clerk:(c,n)=>person(c,n,'people_job','people_job_clerk',{drop:c=>c.id<=8&&c.bone[0]=='hand.L'||[36,37,38,56].includes(c.id),fingers:F([43,44,45,46],[50,51,52,53]),palm:F(47,54),open:{L:1}}),
 player_lion:(c,n)=>person(c,n,'hero_class','hero_class_lion_2',{drop:c=>/^prop/.test(c.bone[0]||''),fingers:F([239,240,241,242],[246,247,248,249]),palm:F(243,250),foot:{R:0,L:0},wide:.5}),
 // 假扮羊的人：咖啡色大衣、右手抓頭、尷尬的臉，頭上還戴著羊耳朵髮箍
 fake_person:async(c,n)=>{const{L,T}=c;await person({...c,src:async(a,b)=>{const m=await c.src(a,b);return m}},n,'people_villager','people_villager_detective',{noHold:1,face:AWKWARD,height:1.62,
  drop:c=>c.id<=17||c.id>=65&&c.id<=78||c.id==80,fingers:F([52,53,54,55],[59,60,61,62]),palm:F(56,63),
  notes:'假扮羊的人，羊毛掉光後換成這個。靜止姿勢就是右手抓頭（尷尬），骨頭旋轉都是 0；走路只要轉 legR/legL。',
  pre(m){const C=x=>{const k=new T.Color(x);return[k.r,k.g,k.b]},vc=[];m.fc.forEach((k,i)=>{for(let q=0;q<3;q++)vc[m.idx[i*3+q]]=k});const lum=c=>.3*c[0]+.59*c[1]+.11*c[2],coat=C('#5f3a22'),pant=C('#4a2f1f');
   L.tint(m,(c,i)=>{const k=vc[i];if(m.comps[k].mat!='cloth')return;const l=Math.min(1.25,.7+lum(c)*1.6);if(k==39)return pant;if(k>=18&&k<=20||k>=33&&k<=38)return;return coat.map(x=>x*l)})},
  pose(m,L,dir){const s=L.bpos(m,'head');L.reach(m,'upperArm.R','lowerArm.R','hand.R',[s.x-.235,s.y+.13,s.z-.06],[-1,-.1,.15]);L.orient(m,'hand.R',dir.R.g,dir.R.p,[-.1,.5,.9],[-1,.5,-.3]);L.spin(m,'head',[0,0,1],-7);L.spin(m,'head',[1,0,0],5)},
  post(m){const h=L.bone(m,'head'),p=L.bpos(m,'head');const parts=[];const band=L.geo(new T.TorusGeometry(.202,.013,6,24,Math.PI).translate(0,.158,-.02),'#5c3a22','body');parts.push(band);
   for(const x of[-1,1]){const e=new T.SphereGeometry(1,12,8);e.scale(.085,.045,.028);e.translate(.07,0,0);const i=new T.SphereGeometry(1,10,6);i.scale(.058,.028,.02);i.translate(.07,0,.014);for(const[g,c]of[[e,'#6b4226'],[i,'#f0a59a']]){g.rotateZ(-.35);if(x<0)g.rotateY(Math.PI),g.scale(1,1,-1),g.index&&g.setIndex([...g.index.array].reverse());g.translate(x*.16,.3,-.02);parts.push(L.geo(g,c,'body'))}}
   for(const g of parts){const M=new T.Matrix4().makeTranslation(p.x,p.y,p.z).multiply(new T.Matrix4().makeRotationZ(-7*Math.PI/180));L.xform(g,M);for(let i=0;i<g.jnt.length;i+=4)g.jnt[i]=h}
   const o=L.join(m,...parts);return o}})}
};
