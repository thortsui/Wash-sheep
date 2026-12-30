// 洗車店場景與過年裝飾。座標約定：x 左右、z 前後，大門在 +Z；室內 x −10～10、z −8～8、牆高 5
import{clean,paint}from'./part_1_core.mjs';
const FONT="font-family=\"'Noto Sans TC','Microsoft JhengHei'\" font-weight=\"900\"";
const svg=(L,w,h,b,q=90)=>L.sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${b}</svg>`)).webp({quality:q}).toBuffer();
// 四邊形：四個角逆時針（從正面看），uv 以公尺計，除以 rep
const quad=(L,T,a,b,c,d,col,mat='paint',uv=[[0,0],[1,0],[1,1],[0,1]])=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c,...d],3));g.setAttribute('uv',new T.Float32BufferAttribute(uv.map(([u,v])=>[u,1-v]).flat(),2));g.setIndex([0,1,2,0,2,3]);g.computeVertexNormals();return L.geo(g,col,mat)};
const box=(L,T,x0,y0,z0,x1,y1,z1,col,mat='paint')=>{const g=new T.BoxGeometry(x1-x0,y1-y0,z1-z0);g.translate((x0+x1)/2,(y0+y1)/2,(z0+z1)/2);return L.geo(g,col,mat)};
const cyl=(L,T,x,y0,y1,z,r,col,n=14,r2=r)=>{const g=new T.CylinderGeometry(r2,r,y1-y0,n);g.translate(x,(y0+y1)/2,z);return L.geo(g,col,'paint')};
// 模型庫的單件：減面、縮放、合成一個材質
const simple=(cat,id,o)=>async({L,src,put,r3,T},n)=>{const m=await src(cat,id);L.comps(m);if(o.drop)L.filt(m,(i,c)=>!o.drop(c));if(o.color)o.color(L,T,m);clean(m);m.jnt.fill(0);const lamp=new Set(o.lamp||[]);m.fm=m.fm.map(f=>lamp.has(f)?'lamp':o.alpha?.includes(f)?'water':'paint');if(o.yaw)L.rotY(m,o.yaw*Math.PI/180);const b=L.bbox(m),s=o.scale||1;
 L.move(m,-b.cen[0],o.at=='top'?-b.max[1]:-b.min[1],o.at=='wall'?-b.min[2]:-b.cen[2]);L.scale(m,s);let q=L.simplify(m,o.tris,{err:o.err||.006,keep:o.keep||{}});q=L.ownNormals(q,o.crease||50);
 await put(n,q,{mats:{paint:{rough:o.rough??.75,double:!!o.double},lamp:{rough:.6,emissive:[.35,.05,.02]},water:{rough:.15,alpha:.7}},...(o.at&&o.at!='floor'?{box:1,anchor:o.at}:{}),...(o.extra?.(L,q,r3)||{}),notes:o.notes})};
export default{
 async map_shop({L,put,T},n){const P=[],q=(...a)=>P.push(quad(L,T,...a)),b=(...a)=>P.push(box(L,T,...a)),R=2,uw=(w,h)=>[[0,0],[w/R,0],[w/R,h/R],[0,h/R]];
  // 地板（室內＋門外 8 公尺水泥地）
  q([-10,0,8],[10,0,8],[10,0,-8],[-10,0,-8],'#ffffff','floor',uw(20,16));q([-14,0,18],[14,0,18],[14,0,8],[-14,0,8],'#c9ccd0','floor',uw(28,10));
  // 內牆：下半白磁磚、中間一條紅、上半淺藍
  const wall=(a,c,len,h0=5)=>{const pt=(p,y)=>[p[0],y,p[1]];q(pt(a,0),pt(c,0),pt(c,2.2),pt(a,2.2),'#ffffff','tile',uw(len,2.2));q(pt(a,2.2),pt(c,2.2),pt(c,2.5),pt(a,2.5),'#cf2f27');q(pt(a,2.5),pt(c,2.5),pt(c,2.6),pt(a,2.6),'#f2b632');q(pt(a,2.6),pt(c,2.6),pt(c,h0),pt(a,h0),'#a9dbe6')};
  wall([-10,-8],[10,-8],20);wall([-10,8],[-10,-8],16);wall([10,-8],[10,8],16);wall([4,8],[-4,8],0.01,4.2);P.splice(-4);wall([10,8],[4,8],6);wall([-4,8],[-10,8],6);
  q([4,4.2,8],[-4,4.2,8],[-4,5,8],[4,5,8],'#a9dbe6');
  // 外面正面
  const F=8.4;q([-10.4,0,F],[-4,0,F],[-4,5.2,F],[-10.4,5.2,F],'#2f9fb8');q([4,0,F],[10.4,0,F],[10.4,5.2,F],[4,5.2,F],'#2f9fb8');q([-4,4.2,F],[4,4.2,F],[4,5.2,F],[-4,5.2,F],'#2f9fb8');
  q([-10.4,0,F+.01],[-4,0,F+.01],[-4,1.1,F+.01],[-10.4,1.1,F+.01],'#ffffff','tile',uw(6.4,1.1));q([4,0,F+.01],[10.4,0,F+.01],[10.4,1.1,F+.01],[4,1.1,F+.01],'#ffffff','tile',uw(6.4,1.1));
  b(-10.5,5.15,7.7,10.5,5.45,8.75,'#cf2f27');b(-10.5,5.45,7.8,10.5,5.55,8.65,'#f2b632');
  // 大門框（紅）、捲起來的鐵捲門
  b(-4.35,0,7.85,-3.95,4.4,8.55,'#b8261f');b(3.95,0,7.85,4.35,4.4,8.55,'#b8261f');b(-4.35,4.1,7.85,4.35,4.5,8.55,'#b8261f');b(-4,3.72,7.98,4,4.12,8.06,'#b9c2c9');for(let i=0;i<4;i++)b(-3.98,3.74+i*.1,8.05,3.98,3.79+i*.1,8.1,'#8f9aa3');b(-4,3.66,7.95,4,3.74,8.12,'#5b656e');
  P.push(L.xform(cyl(L,T,0,-4,4,0,.26,'#a4aeb6',16),new T.Matrix4().makeTranslation(0,4.35,7.72).multiply(new T.Matrix4().makeRotationZ(Math.PI/2))));
  // 牆頂壓條、柱子
  b(-10.2,4.9,-8.2,10.2,5.15,-7.95,'#cf2f27');b(-10.2,4.9,-8,-9.95,5.15,8,'#cf2f27');b(9.95,4.9,-8,10.2,5.15,8,'#cf2f27');
  for(const x of[-10,10])for(const z of[-7.9,-2.6,2.6,7.9])b(x-.2,0,z-.2,x+.2,5,z+.2,'#e8eef0');for(const x of[-5,5])b(x-.2,0,-8.2,x+.2,5,-7.8,'#e8eef0');
  // 橫樑（掛燈籠用，z＝−4、4）
  for(const z of[-4,4])b(-10,4.72,z-.09,10,4.9,z+.09,'#7f8b94');
  // 地上的黃線框與排水溝
  const ln=(x0,z0,x1,z1,c='#f2b632',y=.012)=>q([x0,y,z1],[x1,y,z1],[x1,y,z0],[x0,y,z0],c);const X=3.4,Z=3.4,t=.14;ln(-X,-Z,X,-Z+t);ln(-X,Z-t,X,Z);ln(-X,-Z,-X+t,Z);ln(X-t,-Z,X,Z);
  for(const x of[-4.3,4.3]){ln(x-.22,-6.5,x+.22,6.5,'#59636b');for(let i=0;i<33;i++)ln(x-.17,-6.4+i*.39,x+.17,-6.4+i*.39+.2,'#23282c',.02)}
  for(let i=0;i<5;i++)ln(-3.4+i*1.5,8.9,-2.6+i*1.5,9.15,'#ffffff');
  const m=L.join(...P),sq=await svg(L,256,256,`<rect width="256" height="256" fill="#c3ccd1"/><g fill="#cdd5d9"><rect x="3" y="3" width="122" height="122" rx="4"/><rect x="131" y="131" width="122" height="122" rx="4"/></g><g fill="#c6cfd4"><rect x="131" y="3" width="122" height="122" rx="4"/><rect x="3" y="131" width="122" height="122" rx="4"/></g><path d="M0 0H256M0 128H256M0 0V256M128 0V256" stroke="#a9b4ba" stroke-width="4"/>`),ti=await svg(L,256,256,`<rect width="256" height="256" fill="#c4d6da"/>${[0,1,2,3].map(i=>[0,1,2,3].map(j=>`<rect x="${i*64+2.5}" y="${j*64+2.5}" width="59" height="59" rx="5" fill="${(i*3+j*5)%4?'#fbfdfd':'#eaf5f7'}"/>`).join('')).join('')}`);
  await put(n,m,{mats:{floor:{rough:.5,map:sq},tile:{rough:.3,map:ti},paint:{rough:.8}},box:1,room:{x:[-10,10],z:[-8,8],wall:5,door:{x:[-3.95,3.95],z:8.2,height:3.66},outside:{x:[-14,14],z:[8.6,18]}},notes:'店面主體，放在原點，不用旋轉。含地板、三面牆、正面（大門在 +Z，門寬 7.9、淨高 3.66，鐵捲門已捲起）、柱子、橫樑、黃線框、排水溝、門外水泥地。牆是單面的：從牆外看會透明，鏡頭退到牆外也看得到裡面。沒有天花板。'})},
 async map_platform({L,put,T},n){const P=[],O=8,ring=(r,y,z=1)=>[...Array(O)].map((_,i)=>{const a=(i+.5)/O*2*Math.PI;return[Math.cos(a)*r,y,Math.sin(a)*r]}),R=2.45/Math.cos(Math.PI/8),A=ring(R+.12,0),B=ring(R,.3),C=ring(R-.2,.3),D=ring(R-.2,.27);
  for(let i=0;i<O;i++){const j=(i+1)%O,k=6,lp=(p,q,t)=>p.map((v,x)=>v+(q[x]-v)*t);P.push(quad(L,T,A[j],A[i],B[i],B[j],'#59636b'));for(let s=0;s<k;s++)P.push(quad(L,T,lp(B[j],B[i],s/k),lp(B[j],B[i],(s+1)/k),lp(C[j],C[i],(s+1)/k),lp(C[j],C[i],s/k),s%2?'#25292d':'#f5b921'));P.push(quad(L,T,C[j],C[i],D[i],D[j],'#3a4147'));
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([0,.27,0,...D[j],...D[i]],3));g.computeVertexNormals();P.push(L.geo(g,'#2c3338','paint'))}
  // 不鏽鋼格柵條
  const r=2.25;for(let i=-8;i<=8;i++){const x=i*.265,lim=Math.min(r,(r*Math.SQRT2)-Math.abs(x));if(lim>.1)P.push(box(L,T,x-.075,.265,-lim,x+.075,.3,lim,'#c3ccd2'))}for(const z of[-1.3,0,1.3]){const w=z?1.85:2.2;P.push(box(L,T,-w,.262,z-.05,w,.297,z+.05,'#9aa5ad'))};
  // 前面的斜坡
  P.push(quad(L,T,[-.95,.01,3.45],[.95,.01,3.45],[.95,.302,2.46],[-.95,.302,2.46],'#8b969e'));for(let i=0;i<5;i++){const t=(i+.5)/5,y=.302-.29*t,z=2.46+.99*t;P.push(box(L,T,-.9,y-.01,z-.03,.9,y+.022,z+.03,'#f5b921'))}for(const s of[-1,1]){const g=new T.BufferGeometry();const v=[[s*.95,0,3.45],[s*.95,0,2.4],[s*.95,.302,2.46]];g.setAttribute('position',new T.Float32BufferAttribute((s>0?v:[v[0],v[2],v[1]]).flat(),3));g.computeVertexNormals();P.push(L.geo(g,'#59636b','paint'))}
  await put(n,L.join(...P),{mats:{paint:{rough:.5,metal:.1}},top:.3,ramp:{x:[-.95,.95],z:[2.46,3.45]},notes:'洗羊台，放正中間原點。八角形，對邊寬 4.9，台面高 0.3（top），斜坡在 +Z。羊放在 y=0.3。'})},
 async map_stand({L,put,T,r3},n){const P=[cyl(L,T,0,0,.12,0,.42,'#4b555d',20,.38),cyl(L,T,0,.12,.17,0,.36,'#f5b921',20,.33),cyl(L,T,0,.17,.86,0,.06,'#aab4bb',10),box(L,T,-.17,.84,-.06,.17,.92,.06,'#cf2f27'),box(L,T,-.17,.84,-.06,-.11,1.06,.06,'#cf2f27'),box(L,T,.11,.84,-.06,.17,1.06,.06,'#cf2f27')];
  await put(n,L.join(...P),{mats:{paint:{rough:.5}},holder:[0,1.1,0],notes:'工具架，放在場地周圍（建議 x=±7～8）。holder＝工具握把放的位置，槍口朝 +Z。'})},
 async map_sign({L,put,T},n){const s=await svg(L,1024,256,`<rect width="1024" height="256" fill="#c9281f"/><rect x="14" y="14" width="996" height="228" rx="26" fill="none" stroke="#f7c545" stroke-width="10"/><text x="512" y="184" text-anchor="middle" font-size="176" fill="#ffe08a" letter-spacing="40" ${FONT}>洗羊羊</text><g fill="#fff"><circle cx="112" cy="140" r="44"/><circle cx="172" cy="96" r="27"/><circle cx="76" cy="72" r="20"/><circle cx="912" cy="130" r="44"/><circle cx="852" cy="176" r="25"/><circle cx="948" cy="60" r="18"/></g><g fill="#c9281f"><circle cx="98" cy="126" r="11"/><circle cx="898" cy="116" r="11"/></g>`,92);
  const m=L.join(box(L,T,-3.3,0,-.12,3.3,1.65,.0,'#8d1a14'),quad(L,T,[-3.2,.03,.01],[3.2,.03,.01],[3.2,1.62,.01],[-3.2,1.62,.01],'#ffffff','sign'));await put(n,m,{mats:{sign:{rough:.6,map:s},paint:{}},box:1,anchor:'wall',notes:'招牌「洗羊羊」，背面貼牆、正面 +Z。大門上方外側：(0, 5.6, 8.5)，立在屋簷上；室內後牆可再放一面：(0, 3.0, -7.75)。'})},
 async map_banner({L,put,T},n){const s=await svg(L,1024,160,`<rect width="1024" height="160" fill="#d3301f"/><rect y="8" width="1024" height="7" fill="#f7c545"/><rect y="145" width="1024" height="7" fill="#f7c545"/><text x="512" y="110" text-anchor="middle" font-size="84" fill="#ffe08a" letter-spacing="8" ${FONT}>洗好羊 過好年 新年快樂</text>`,92);
  const P=[],N=12;for(let i=0;i<N;i++){const x=u=>-3.6+7.2*u,y=u=>-.28*(1-(2*u-1)**2),a=i/N,b=(i+1)/N;P.push(quad(L,T,[x(a),y(a)-1.1,0],[x(b),y(b)-1.1,0],[x(b),y(b),0],[x(a),y(a),0],'#ffffff','sign',[[a,0],[b,0],[b,1],[a,1]]),quad(L,T,[x(b),y(b)-1.1,-.01],[x(a),y(a)-1.1,-.01],[x(a),y(a),-.01],[x(b),y(b),-.01],'#ffffff','sign',[[1-b,0],[1-a,0],[1-a,1],[1-b,1]]))}
  await put(n,L.join(...P),{mats:{sign:{rough:.8,map:s}},box:1,anchor:'top',notes:'布條，頂端兩角在 y=0，掛在橫樑下：(0, 4.7, -4)。兩面的字都是正的。'})},
 map_couplet_right:couplet([.7,1.1],[.3,2.1],'春回大地','大門右邊'),map_couplet_left:couplet([-1.1,-.7],[.3,2.1],'福滿人間','大門左邊'),map_couplet_top:couplet([-.6,.6],[2.2,2.6],'萬事如意（橫批）','門楣正中間'),
 map_gantry:async(c,n)=>{const{L,T,put,src}=c,m=await src('tool_garden','tool_garden_gantry');L.comps(m);L.filt(m,(i,k)=>!(k.id<=15||k.id>=22&&k.id<=28||/^wheel/.test(k.bone[0]||'')&&k.tris<100));clean(m);m.fm=m.fm.map(()=>'paint');L.scale(m,1.4);L.move(m,0,-L.bbox(m).min[1],0);let s=L.simplify(m,3300,{err:.006});s=L.ownNormals(s,50);
  const t=await svg(L,512,72,`<rect width="512" height="72" fill="#f4f2e6"/><text x="256" y="58" text-anchor="middle" font-size="58" fill="#1f5f9a" letter-spacing="14" ${FONT}>自動洗羊</text>`,92);s=L.join(s,quad(L,T,[-1.5,2.79*1.4,.475*1.4],[1.5,2.79*1.4,.475*1.4],[1.5,3.05*1.4,.475*1.4],[-1.5,3.05*1.4,.475*1.4],'#ffffff','sign'));
  await put(n,s,{mats:{paint:{rough:.75},sign:{map:t}},notes:'龍門洗車機，當背景：靠後牆 (0, 0, -6.6)，正面 +Z。字改成「自動洗羊」。中間淨寬約 2.2、淨高約 2.7。'})},
 map_selfwash:simple('tool_garden','tool_garden_selfwash',{drop:c=>c.id<=4||c.id>=10&&c.id<=13||c.id>=53&&c.id<=55,tris:2300,scale:1.25,notes:'投幣自助洗車柱（字是「自助洗車」），靠牆放，正面 +Z。噴槍和軟管已移除，頂上的橘色懸臂保留。'}),
 map_hosereel:simple('wear_tool','wt_hose_reel',{tris:1900,scale:1.8,extra:(L,q,r3)=>({hose:r3([0,.5,.2])}),notes:'水管捲盤，放牆邊地上。'}),
 map_bucket:simple('container','container_pail_galvanized',{tris:1300,scale:1.6,keep:{gloss:.5},alpha:[],notes:'鍍鋅水桶加抹布，散放在工具架旁。'}),
 map_drain:simple('arch_parts','arch_parts_floor_grate',{tris:924,scale:.75,notes:'排水格柵 1.5×1.5，平放地上（可選）。'}),
 map_lantern:simple('fest_asia','fa_lantern_round',{at:'top',tris:1100,scale:2.2,lamp:['paper'],keep:{gold:1.1},notes:'大紅燈籠，原點在頂端掛環，掛在橫樑下 y≈4.7（z=±4，x 每隔 2.5）。材質 lamp 微微發光。'}),
 map_lantern_string:simple('fest_asia','fa_lantern_string',{drop:c=>c.mat=='wood'||c.mat=='stone',at:'top',tris:2400,scale:2.3,lamp:['paper'],notes:'五個燈籠一串，寬約 7，兩端在頂端 y=0。掛在牆與橫樑之間 y≈4.8。'}),
 map_firecracker:simple('fest_asia','fa_firecracker_string',{at:'top',tris:1900,scale:3,notes:'鞭炮串，原點在頂端，掛大門兩側外牆或柱子 y≈3.6。'}),
 map_kumquat:simple('fest_asia','fa_kumquat',{tris:2000,scale:1.9,err:.012,notes:'金桔盆栽，大門兩側或牆角。'}),
 map_red_envelope:simple('fest_asia','fa_red_envelope',{tris:1800,scale:5,notes:'放大的紅包、金幣、元寶堆，放牆邊當裝飾（約 0.85 公尺）。'}),
 map_ingot:simple('fest_asia','fa_ingot',{tris:1300,err:.002,double:true,scale:5,rough:.4,notes:'大金元寶（約 0.6 公尺），放地上或工具架旁。'}),
 map_willow:simple('newyear_tw','newyear_tw_willow',{tris:2000,scale:1.7,err:.01,notes:'銀柳紅包瓶，牆邊或櫃台。'}),
 map_pineapple:simple('newyear_tw','newyear_tw_pineapple',{at:'top',tris:1500,scale:3.2,notes:'旺來好彩頭吊飾，原點在頂端，掛柱子上 y≈3.6。'}),
 map_fu:simple('fest_asia','fa_fu_sign',{at:'top',tris:900,scale:3,notes:'倒福掛飾，原點在頂端，貼牆掛 y≈4.4，離牆 0.08。'}),
 map_knot:simple('fest_asia','fa_chinese_knot',{at:'top',tris:1500,scale:3.2,notes:'中國結，原點在頂端，貼牆掛 y≈4.4，離牆 0.08。'}),
};
function couplet(xr,yr,text,where){return async({L,src,put,T},n)=>{const m=await src('fest_asia','fa_couplets');L.comps(m);L.filt(m,(i,c)=>c.mat=='paper'&&c.min[0]>=xr[0]&&c.max[0]<=xr[1]&&c.min[1]>=yr[0]&&c.max[1]<=yr[1]);clean(m);m.fm=m.fm.map(()=>'paint');const b=L.bbox(m);L.move(m,-b.cen[0],-b.cen[1],-b.min[2]);L.scale(m,2.1);let s=L.simplify(m,1500,{err:.002});s=L.ownNormals(s,40);await put(n,s,{mats:{paint:{rough:.8}},box:1,anchor:'wall',notes:`春聯「${text}」，原點在中心、背面貼牆、正面 +Z。貼${where}（從外面看）：外牆 z=8.42，直聯 x=±4.95、y=2.3，橫批 (0, 4.83, 8.42)。室內要貼時轉 180 度。`})}}
