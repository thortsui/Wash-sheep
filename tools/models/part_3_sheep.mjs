// 舞獅裝、紙折羊、泥巴、清洗機
import{sheepBase,SHEEP_BONES,clean}from'./part_1_core.mjs';
export default{
 async lion_costume(c,n){const{L,src,put,r3,T}=c,sh=await sheepBase(c),jHead=L.bone(sh,'head');
  // 羊毛表面半徑表：沿 z 切片、依角度記最大半徑，讓彩衣一定在羊毛外面
  const YC=1.15,NZ=40,NA=48,Z0=-1.7,Z1=1.1,tab=new Float32Array(NZ*NA),wool=[];const zi=z=>Math.max(0,Math.min(NZ-1,Math.floor((z-Z0)/(Z1-Z0)*NZ))),ai=a=>((Math.floor((a+Math.PI)/(2*Math.PI)*NA)%NA)+NA)%NA;
  {const seen=new Set();sh.fm.forEach((f,i)=>{if(f=='wool')for(let k=0;k<3;k++)seen.add(sh.idx[i*3+k])});for(const v of seen){let b=0;for(let w=1;w<4;w++)if(sh.wgt[v*4+w]>sh.wgt[v*4+b])b=w;if(sh.jnt[v*4+b]==jHead)continue;const x=sh.pos[v*3],y=sh.pos[v*3+1],z=sh.pos[v*3+2];wool.push([x,y,z,v]);const q=zi(z)*NA+ai(Math.atan2(y-YC,x));tab[q]=Math.max(tab[q],Math.hypot(x,y-YC))}}
  const rad=(a,z)=>{let r=0;for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const Z=zi(z)+i;if(Z>=0&&Z<NZ)r=Math.max(r,tab[Z*NA+(ai(a)+j+NA)%NA])}return r};
  const near=(x,y,z)=>{let d=9,b=0;for(const w of wool){const q=(w[0]-x)**2+(w[1]-y)**2+(w[2]-z)**2;if(q<d){d=q;b=w[3]}}return b};
  // 彩衣：照 fa_lion_dance 的紅、金、白條紋重做成平滑的布（原本的布減面後條紋會碎掉），接縫一排白毛球，下緣一圈金色流蘇
  const sm=[];{const A0=-28*Math.PI/180,A1=208*Math.PI/180,NN=30,zs=[.62,.34,.12,-.02,-.3,-.52,-.66,-.94,-1.16,-1.3,-1.46],col=['#c8281e','#e79a26','#f6efe0','#c8281e','#e79a26','#f6efe0','#c8281e','#e79a26','#f6efe0','#c8281e'];
   const rs=(a,z)=>{let s=0,w=0;for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){const k=Math.exp(-(i*i+j*j)/5);s+=k*Math.max(.45,rad(a+j*.13,z+i*.07));w+=k}return s/w+.075},P=(a,z)=>{const r=rs(a,z);return[Math.cos(a)*r,YC+Math.sin(a)*r,z]};
   const skinTo=m=>{for(let v=0;v<m.pos.length/3;v++){const w=near(...m.pos.slice(v*3,v*3+3));for(let q=0;q<4;q++){m.jnt[v*4+q]=sh.jnt[w*4+q];m.wgt[v*4+q]=sh.wgt[w*4+q]}}return m},rigid=(m,p)=>{const w=near(...p);for(let v=0;v<m.pos.length/3;v++)for(let q=0;q<4;q++){m.jnt[v*4+q]=sh.jnt[w*4+q];m.wgt[v*4+q]=sh.wgt[w*4+q]}return m};
   const mk=(pos,idx,c)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos.flat(),3));g.setIndex(idx);g.computeVertexNormals();return L.geo(g,c,'costume')};
   for(let i=0;i<col.length;i++){const pos=[],idx=[],W=NN+1;for(const z of[zs[i],zs[i+1]])for(let k=0;k<=NN;k++)pos.push(P(A0+(A1-A0)*k/NN,z));for(let k=0;k<NN;k++)idx.push(k,k+W,k+1,k+1,k+W,k+W+1);sm.push(skinTo(mk(pos,idx,col[i])));
    for(const a of[A0,A1])for(let t=0;t<2;t++){const z0=zs[i]+(zs[i+1]-zs[i])*t/2,z1=zs[i]+(zs[i+1]-zs[i])*(t+1)/2,p=P(a,z0),q=P(a,z1),d=[(p[0]+q[0])/2*.97,Math.min(p[1],q[1])-.17,(p[2]+q[2])/2],f=mk([p,q,d],[0,1,2],t?'#f6efe0':'#e79a26');sm.push(rigid(f,p))}}
   for(const z of[.62,-.02,-.66,-1.3])for(let k=0;k<=10;k++){const a=A0+(A1-A0)*k/10,p=P(a,z),g=new T.OctahedronGeometry(.075,1);g.deleteAttribute('uv');g.translate(...p.map((x,i)=>i<2?x+(i?Math.sin(a):Math.cos(a))*.02:x));sm.push(rigid(L.geo(g,'#fbf6ea','costume'),p))}}
  const body=L.join(...sm);
  const head=await src('fest_asia','fa_lion_head');L.comps(head);L.filt(head,(i,c)=>c.id!=12);
  const jv=new Set();head.fc.forEach((k,i)=>{const c=head.comps[k];if(k==13||/^(jaw|beard)/.test(c.bone[0]||''))for(let q=0;q<3;q++)jv.add(head.idx[i*3+q])});
  for(const v of jv){head.pos[v*3+1]-=.2;head.pos[v*3+2]-=.05}
  L.scale(head,1.5);L.move(head,0,1.0,.97);for(let i=0;i<head.jnt.length;i+=4){head.jnt[i]=jHead;head.jnt[i+1]=head.jnt[i+2]=head.jnt[i+3]=0;head.wgt[i]=1;head.wgt[i+1]=head.wgt[i+2]=head.wgt[i+3]=0}
  head.fm=head.fm.map(f=>f=='gloss'?'gl':'costume');delete head.fc;
  let h=L.simplify(head,2900,{err:.01,keep:{gl:2.2}}),b=body;h.fm=h.fm.map(()=>'costume');h.bones=b.bones=sh.bones;let m=L.join(h,b);m.bones=sh.bones;m=L.ownNormals(m,60);
  await put(n,m,{mats:{costume:{rough:.7,double:true}},box:1,bones:SHEEP_BONES,notes:'舞獅的獅頭和彩衣，座標和骨架與 sheep、sheep_lite 完全相同（骨頭順序也一樣）。用法：costumeMesh.bind(sheepMesh.skeleton, sheepMesh.bindMatrix) 直接共用羊的骨架；或整個模型和羊放同一位置、設一樣的骨頭旋轉。羊的嘴巴會從獅子嘴裡伸出來。材質 costume（雙面）。'})},

 // 紙折羊：一片一片的平面，每個零件只跟一根骨頭
 async sheep_paper(c,n){const{L,put,r3,T}=c,sh=await sheepBase(c),B=k=>L.bone(sh,k),out=[];
  const add=(tris,mat,bn,col)=>{const pos=[];for(const t of tris)for(const p of t)pos.push(...p);const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.computeVertexNormals();const m=L.geo(g,col,mat);
   for(let i=0;i<m.fm.length;i++){const k=[1,.93,.97,.89][(i*7+(i>>2))%4];for(let q=0;q<9;q++)m.col[i*9+q]*=k}
   const j=B(bn);for(let i=0;i<m.jnt.length;i+=4)m.jnt[i]=j;out.push(m)};
  const mir=t=>t.map(tr=>[tr[0],tr[2],tr[1]].map(([x,y,z])=>[-x,y,z])),both=(t,mat,b1,b2,col)=>{add(t,mat,b1,col);add(mir(t),mat,b2,col)};
  // 身體：前後交錯的摺紙風琴，凸圈寬、凹圈窄
  const Z=[.78,.55,.3,.05,-.2,-.45,-.7,-.95,-1.2,-1.42],rings=Z.map((z,i)=>{const t=i/(Z.length-1),f=i==0?.62:i==Z.length-1?.55:1,out=i%2?1:.8,w=.74*f*out*(1-.1*Math.abs(t-.45)),top=1.17+(.74*out)*f,bot=1.17-.62*f*out;
   return[[0,top,z],[w*.72,1.17+(top-1.17)*.62,z],[w,1.2,z],[w*.62,bot+.1,z],[0,bot,z],[-w*.62,bot+.1,z],[-w,1.2,z],[-w*.72,1.17+(top-1.17)*.62,z]]});
  const bod=[];for(let i=0;i<rings.length-1;i++)for(let k=0;k<8;k++){const a=rings[i][k],b=rings[i][(k+1)%8],d=rings[i+1][k],e=rings[i+1][(k+1)%8];(i+k)%2?bod.push([a,b,d],[b,e,d]):bod.push([a,b,e],[a,e,d])}
  for(const[i,s]of[[0,1],[rings.length-1,-1]]){const R=rings[i],cz=Z[i]+s*.16;for(let k=0;k<8;k++){const a=R[k],b=R[(k+1)%8];bod.push(s>0?[b,a,[0,1.2,cz]]:[a,b,[0,1.2,cz]])}}
  const front=bod.filter(t=>t.every(p=>p[2]>.2)),rest=bod.filter(t=>!front.includes(t));const fix=a=>a.map(t=>orientOut(T,t,[0,1.17,(t[0][2]+t[1][2]+t[2][2])/3]));
  add(fix(rest),'wool','spine','#ffffff');add(fix(front),'wool','spine','#ffffff');
  // 頭：楔形，中間一條摺線
  const H=[[0,1.98,.82],[.24,1.78,.86],[.2,1.42,.9],[0,1.32,.92]],M=[[0,1.62,1.46],[.1,1.52,1.45],[.075,1.36,1.42],[0,1.31,1.4]],F=[[0,1.9,1.1],[.21,1.72,1.12],[.16,1.4,1.12],[0,1.33,1.12]];
  const hd=[];for(const[A,C]of[[H,F],[F,M]])for(let k=0;k<3;k++)hd.push([A[k],A[k+1],C[k]],[A[k+1],C[k+1],C[k]]);hd.push([M[0],M[1],M[2]],[M[0],M[2],M[3]],[H[0],H[1],[0,1.65,.62]],[H[1],H[2],[0,1.65,.62]],[H[2],H[3],[0,1.65,.62]]);
  const HC=[0,1.62,1.05],hf=hd.map(t=>orientOut(T,t,HC));both(hf,'skin','head','head','#fbf3e4');
  // 瀏海：三片小三角
  const tuft=[[[0,2.12,.95],[.2,1.86,.98],[0,1.84,1.17]],[[0,2.12,.95],[0,1.9,.76],[.22,1.8,.8]],[[0,2.12,.95],[.22,1.8,.8],[.2,1.86,.98]]].map(t=>orientOut(T,t,[0,1.8,.95]));both(tuft,'wool','head','head','#ffffff');
  const ear=(a,b,c,d)=>[[a,b,d],[b,c,d],[a,d,b],[b,d,c]];
  both(ear([.19,1.8,.93],[.32,1.86,.9],[.56,1.66,.93],[.25,1.68,.97]),'skin','ear.L_0','ear.R_0','#f3d9cf');
  // 眼睛：貼在臉側的黑色菱形
  {const A=F[0],Bp=F[1],Cc=M[1],D=M[0];const P=(u,v)=>[0,1,2].map(q=>(A[q]*(1-u)+Bp[q]*u)*(1-v)+(D[q]*(1-u)+Cc[q]*u)*v);const no=new T.Vector3().crossVectors(new T.Vector3(...Bp).sub(new T.Vector3(...A)),new T.Vector3(...D).sub(new T.Vector3(...A))).normalize();if(no.x<0)no.negate();
   const q=(u,v)=>P(u,v).map((x,i)=>x+no.getComponent(i)*.02),e=[q(.42,.3),q(.72,.02),q(1.0,.3),q(.72,.52)];both([[e[0],e[1],e[2]],[e[0],e[2],e[3]]].map(t=>orientOut(T,t,HC)),'eye','head','head','#1c1614');
   const z=M[0][2]+.012;both([[[.015,1.47,z],[.07,1.5,z-.005],[.045,1.43,z-.004]]].map(t=>orientOut(T,t,HC)),'eye','head','head','#8a4a3c')}
  // 腳：三角柱，膝蓋一條摺線
  const leg=(x,z,up,lo,ft)=>{const r=(y,s)=>[[x+.13*s,y,z+.13*s],[x+.13*s,y,z-.13*s],[x-.15*s,y,z]],pr=(A,C,cx)=>{const o=[];for(let k=0;k<3;k++){const j=(k+1)%3;o.push([A[k],A[j],C[k]],[A[j],C[j],C[k]])}return o.map(t=>orientOut(T,t,[x,(A[0][1]+C[0][1])/2,z]))};const a=r(.95,1.15),b=r(.46,.8),d=r(.14,.95),e=r(0,1.1),cap=orientOut(T,[e[0],e[1],e[2]],[x,.3,z]);
   both(pr(a,b),'skin',up+'.L',up+'.R','#fbf3e4');both(pr(b,d),'skin',lo+'.L',lo+'.R','#fbf3e4');both([...pr(d,e),cap],'skin',ft+'.L',ft+'.R','#b98f6d')};
  leg(.32,.27,'frontUpper','frontLower','frontLower');leg(.32,-.81,'backUpper','backLower','backFoot');
  const tl=[[0,1.62,-1.5],[.14,1.42,-1.5],[0,1.2,-1.82],[0,1.44,-1.4]];both([[tl[0],tl[1],tl[2]],[tl[1],tl[3],tl[2]]].map(t=>orientOut(T,t,[0,1.42,-1.45])),'wool','tail_0','tail_0','#ffffff');
  let m=L.join(...out);m.bones=sh.bones;await put(n,m,{mats:{wool:{rough:.9,double:true},skin:{rough:.9,double:true},eye:{rough:.6,double:true}},bones:SHEEP_BONES,back:[0,1.91,-.35],notes:'紙折羊，平面稜角。骨頭名稱、大小和 sheep 相同，材質也是 wool、skin、eye。身體是風琴摺，整隻壓扁（scale.y）就像軟掉。'})},

 async mudball({L,put,T},n){const g=new T.IcosahedronGeometry(.13,3),p=g.attributes.position;for(let i=0;i<p.count;i++){const v=new T.Vector3().fromBufferAttribute(p,i),d=v.clone().normalize(),k=1+.07*Math.sin(d.x*5+1)*Math.sin(d.y*6)*1.2+.06*Math.sin(d.z*7+d.x*4);v.multiplyScalar(k);p.setXYZ(i,v.x,v.y,v.z)}
  let m=L.geo(g,'#6d4222','mud');m=L.simplify(m,320,{err:.02});m=L.ownNormals(m,180);await put(n,m,{mats:{mud:{rough:.6}},box:1,notes:'原點＝球心，半徑約 0.13。拿在手上時中心放在 hand 位置再往前 0.05。純色。'})},
 async mud_pile({L,put,T},n){const g=new T.SphereGeometry(1,40,14,0,Math.PI*2,0,Math.PI/2),p=g.attributes.position;for(let i=0;i<p.count;i++){const v=new T.Vector3().fromBufferAttribute(p,i),a=Math.atan2(v.z,v.x),h=v.y,r=Math.hypot(v.x,v.z),e=1+.09*Math.sin(a*3+.6)+.06*Math.sin(a*5+2);p.setXYZ(i,v.x*.95*e,Math.max(0,(Math.pow(h,1.5)*.55)*(1+.12*Math.sin(a*4)*r)),v.z*.8*e)}
  const parts=[L.geo(g,'#5f3a1e','mud')];for(const[x,y,z,r]of[[.1,.56,.05,.15],[-.2,.5,.12,.13],[.3,.42,.2,.13],[-.05,.42,.38,.13],[-.42,.33,-.12,.12],[.72,.1,.42,.13],[-.68,.1,.45,.12],[.12,.45,-.3,.13]]){const s=new T.SphereGeometry(r,14,10);s.translate(x,y,z);parts.push(L.geo(s,'#7a4b28','mud'))}
  let m=L.join(...parts);m=L.simplify(m,1500,{err:.004});m=L.ownNormals(m,80);await put(n,m,{mats:{mud:{rough:.6}},notes:'泥巴球堆，直徑約 2 公尺，放地上。純色。'})},
 async washer_machine({L,src,put,r3},n){const m=await src('machine','machine_pressure_washer');L.comps(m);L.filt(m,(i,c)=>!(c.id==21||c.id>=30&&c.id<=35||c.id>=47));L.scale(m,1.5);clean(m);m.fm=m.fm.map(()=>'paint');let s=L.simplify(m,2700,{err:.004});s=L.ownNormals(s,50);
  await put(n,s,{mats:{paint:{rough:.55}},hose:r3([.095,1.03,-.42]),notes:'黃色高壓清洗機（噴槍已拆成 tool_water）。hose＝捲盤位置，水管從這裡接到水槍的 hose 點。放地上，正面 +Z。'})},
};
function orientOut(T,t,c){const[a,b,d]=t.map(p=>new T.Vector3(...p)),n=new T.Vector3().crossVectors(b.clone().sub(a),d.clone().sub(a)),m=a.clone().add(b).add(d).divideScalar(3).sub(new T.Vector3(...c));return n.dot(m)<0?[t[0],t[2],t[1]]:t}
