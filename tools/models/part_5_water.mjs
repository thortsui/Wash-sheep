// 水槍站：大水泵、大水桶。模型庫的水泵、閥門、水塔都偏寫實、細瘦或太大，所以用程式做成圓胖的（紅輪閥、消防栓圓頂的樣子參考模型庫）
const BLUE='#1596f0',DEEP='#0b62b8',PALE='#a9e4ff',WHITE='#f7fbff',RED='#e2352b',YEL='#ffc62b',DARK='#26323d',STEEL='#b9c6d0';
export default{
 async map_water_pump(c,n){const{L,T,put}=c,{lathe,tube,cyl,ball,drop,wheel,ring}=kit(L,T),P=[],K=[];   // K＝不減面的（圓的東西減面會變多角形）
  P.push(lathe([[0,0],[.62,0],[.66,.04],[.66,.12],[.6,.16],[0,.16]],DARK,28));
  P.push(lathe([[.42,.14],[.52,.2],[.59,.36],[.61,.6],[.61,1.0],[.57,1.24],[.46,1.42],[.3,1.53],[.16,1.56],[0,1.57]],BLUE,32));
  for(const y of[.3,1.32]){const r=y<1?.585:.545;P.push(ring(r,.045,y,WHITE))}
  // 頂端活塞筒
  P.push(cyl([0,1.5,0],[0,1.72,0],.15,DEEP,18),ring(.15,.035,1.72,YEL,18));
  // 壓力錶（面向 +Z）：外框、白面、三段色弧、刻度、水滴
  const gy=1.14,gz=.7,face=(g,z,col)=>{g.translate(0,gy,z);return L.geo(g,col,'paint')};
  P.push(cyl([0,gy,.45],[0,gy,gz-.03],.36,YEL,30));{const t=new T.TorusGeometry(.345,.045,5,24);t.translate(0,gy,gz-.02);K.push(L.geo(t,YEL,'paint'))}
  K.push(face(new T.CircleGeometry(.33,24),gz-.01,WHITE));
  for(const[a,b,k]of[[210,120,'#35c46a'],[120,45,YEL],[45,-30,RED]])K.push(face(new T.RingGeometry(.235,.3,7,1,b*Math.PI/180,(a-b)*Math.PI/180),gz,k));
  for(let i=0;i<=6;i++){const g=new T.PlaneGeometry(.05,.014);g.translate(.262,0,0);g.rotateZ((210-40*i)*Math.PI/180);K.push(face(g,gz+.004,DARK))}
  K.push(drop(.085,BLUE,(x,y)=>[x,gy-.17+y,gz+.004],16,1));
  // 前方輪閥的座
  P.push(cyl([0,.42,.5],[0,.42,.7],.13,DEEP,16),cyl([0,.42,.7],[0,.42,.8],.05,STEEL,10));
  // 右側（+X）進水粗管：接水桶
  const flange=(x0,x1,y,z,r)=>cyl([x0,y,z],[x1,y,z],r,YEL,16);
  K.push(cyl([.5,.5,0],[.76,.5,0],.17,DEEP,14,true),flange(.68,.77,.5,0,.235));
  // 左側（−X）出水：粗彎管轉向前方，接頭就是 hose
  P.push(tube([[-.45,.8,0],[-.68,.8,.0],[-.78,.78,.08],[-.8,.72,.24],[-.8,.7,.42]],.13,DEEP,14,14));K.push(cyl([-.56,.8,0],[-.63,.8,0],.2,YEL,14),cyl([-.8,.7,.36],[-.8,.7,.45],.19,YEL,16),cyl([-.8,.7,.45],[-.8,.7,.56],.115,STEEL,14),cyl([-.8,.7,.56],[-.8,.7,.565],.08,DARK,12));
  const m=L.join(L.simplify(L.join(...P),880,{err:.0008}),...K);
  // 可動零件（原點在轉軸上）
  const vw=wheel(.28,.045,5,RED,YEL),tw=wheel(.44,.05,6,RED,YEL);L.rotX(tw,-Math.PI/2);
  const nd=L.join(tri(L,T,[[-.022,-.05],[.022,-.05],[0,.265]],RED),(()=>{const g=new T.CylinderGeometry(.04,.04,.03,8);g.rotateX(Math.PI/2);return L.geo(g,DARK,'paint')})());
  const ps=L.join(cyl([0,-.2,0],[0,.18,0],.075,STEEL,8,true),ball(0,.24,0,.13,RED,12,7));
  const parts=[{name:'valve_wheel',m:vw,pos:[0,.42,.8]},{name:'top_wheel',m:tw,pos:[0,1.62,0]},{name:'gauge_needle',m:nd,pos:[0,gy,gz+.03]},{name:'piston',m:ps,pos:[0,1.74,0]}];
  await put(n,m,{parts,mats:{paint:{rough:.35}},hose:[-.8,.7,.57],hoseDir:[0,0,1],inlet:[.77,.5,0],
   moving:[{node:'valve_wheel',type:'spin',axis:'z',speed:5,notes:'前面的大輪閥，開水時一直轉（弧度／秒）'},{node:'top_wheel',type:'spin',axis:'y',speed:-3.5,notes:'頂端橫輪，開水時一直轉'},{node:'gauge_needle',type:'swing',axis:'z',range:[2.0,-1.75],notes:'壓力錶指針 rotation.z：range[0]＝沒壓力（綠），range[1]＝滿（紅）；開水時轉到 -1.2 左右再加小抖動'},{node:'piston',type:'slide',axis:'y',range:[0,.16],hz:2.5,notes:'活塞上下：在原本的 position.y 再加 range 之間的值'}],
   notes:'大水泵，正面 +Z。和 map_water_tank 是一組：水桶放在水泵的 +X 側、同樣朝向，中心相距 1.55，兩邊的黃色法蘭會剛好接上。建議：水泵 (-9.05, 0, -4.2)、水桶 (-9.05, 0, -5.75)，都轉 90 度（面向 +X），取代 washer_machine 的位置；水槍架在 (-8.9, -2.6) 旁邊，hose 剛好在靠水槍那一側。原本 (-9.3, -6.2) 的 map_hosereel 會重疊，要移走或拿掉。擋人範圍約半寬 0.75（z）、半深 0.7（x）、高 2.1。moving 是可動節點，烘成一塊時要把這四個節點留下來。'})},
 async map_water_tank(c,n){const{L,T,put}=c,{lathe,tube,cyl,ball,ring}=kit(L,T),{drop}=kit(L,T),P=[],R=.64;
  P.push(lathe([[0,0],[.62,0],[.7,.05],[.7,.2],[.66,.26],[0,.26]],DEEP,32));
  // 桶身：下面是水、上面一段是空的，水面是波浪；看起來像透明桶
  const N=48,wave=a=>1.2+.035*Math.sin(a*6),wall=(y0,y1,col,mat)=>{const pos=[],idx=[];for(let i=0;i<=N;i++){const a=i/N*6.28319;for(const y of[y0,y1])pos.push(Math.sin(a)*R,typeof y=='function'?y(a):y,Math.cos(a)*R)}for(let i=0;i<N;i++)idx.push(i*2,i*2+2,i*2+1,i*2+1,i*2+2,i*2+3);const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);const m=L.geo((g.computeVertexNormals(),g),col,mat);for(let i=0;i<=N;i++)for(let k=0;k<2;k++){const a=i/N*6.28319;m.nrm.splice((i*2+k)*3,3,Math.sin(a),0,Math.cos(a))}return m};
  P.push(wall(.24,wave,'#1f9df5','water'),wall(wave,a=>wave(a)+.035,WHITE,'paint'),wall(a=>wave(a)+.03,1.44,'#cdefff','paint'));
  // 白色桶箍、直條（正面留空）、桶口
  P.push(ring(R+.01,.05,.3,WHITE,40),ring(R+.01,.07,1.46,WHITE,40));for(const d of[62,118,180,242,298]){const a=d*Math.PI/180;P.push(cyl([Math.sin(a)*(R+.01),.28,Math.cos(a)*(R+.01)],[Math.sin(a)*(R+.01),1.45,Math.cos(a)*(R+.01)],.04,WHITE,8))}
  // 桶口內側與上面看到的水面、泡泡
  P.push(lathe([[R-.05,1.47],[R-.05,1.36]],PALE,32));{const g=new T.CircleGeometry(R-.04,32);g.rotateX(-Math.PI/2);g.translate(0,1.4,0);P.push(L.geo(g,'#2aa9ff','water'))}
  {const g=new T.RingGeometry(.2,.24,26);g.rotateX(-Math.PI/2);g.translate(.12,1.405,.08);P.push(L.geo(g,PALE,'paint'));const h=new T.RingGeometry(.36,.39,30);h.rotateX(-Math.PI/2);h.translate(.12,1.404,.08);P.push(L.geo(h,PALE,'paint'))}
  // 正面大水滴：白邊、藍色、亮點，貼著桶身彎曲
  const on=(cy,off)=>(x,y)=>{const a=x/R;return[Math.sin(a)*(R+off),cy+y,Math.cos(a)*(R+off)]};
  P.push(drop(.44,WHITE,on(.79,.018)),drop(.355,'#0f6fd0',on(.775,.03)));const hl=drop(.1,WHITE,on(0,.042));{const a=.17;for(let i=0;i<hl.pos.length;i+=3){hl.pos[i+1]+=.62}L.rotY(hl,-a);P.push(hl)}
  for(const[d,y,r]of[[-46,.55,.05],[-41,.72,.034],[47,.95,.045],[43,.5,.036],[-48,1.02,.03]]){const a=d*Math.PI/180;P.push(ball(Math.sin(a)*R,y,Math.cos(a)*R,r,PALE,10,8))}
  // 提把（像大水桶），立在後上方
  {const pts=[];for(let i=0;i<=12;i++){const a=Math.PI*i/12;pts.push([Math.cos(a)*(R+.04),1.44+Math.sin(a)*.5,-Math.sin(a)*.22])}P.push(tube(pts,.032,STEEL,24,8));P.push(cyl([-.17,1.94,-.22],[.17,1.94,-.22],.06,RED,12));for(const s of[-1,1])P.push(ball(s*(R+.05),1.44,0,.085,YEL,12,8))}
  // 左側（−X）出水口，接水泵
  P.push(cyl([-.6,.5,0],[-.78,.5,0],.17,DEEP,18),cyl([-.69,.5,0],[-.78,.5,0],.235,YEL,20));
  await put(n,L.simplify(L.join(...P),2450,{err:.0008}),{mats:{paint:{rough:.4},water:{rough:.12}},outlet:[-.78,.5,0],waterTop:[0,1.4,0],notes:'大水桶，正面 +Z，正面是大水滴。水是不透明的亮藍色（材質 water），桶口往下看也有水面。放在 map_water_pump 的 +X 側、中心相距 1.55、同樣朝向，出水口就會接上水泵；建議 (-9.05, 0, -5.75) 轉 90 度。擋人範圍半徑約 0.72、高 1.55（提把到 2.0）。'})},
};
const tri=(L,T,p,col)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p.flatMap(([x,y])=>[x,y,0]),3));g.setIndex([0,1,2]);g.computeVertexNormals();return L.geo(g,col,'paint')};
function kit(L,T){const V=a=>new T.Vector3(...a),G=(g,c)=>L.geo(g,c,'paint');
 const cyl=(a,b,r,col,n=16,open=false)=>{const A=V(a),B=V(b),d=B.clone().sub(A),g=new T.CylinderGeometry(r,r,d.length(),n,1,open);g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.clone().normalize()));g.translate(...A.add(B).multiplyScalar(.5).toArray());return G(g,col)};
 const ring=(r,t,y,col,n=32)=>{const g=new T.TorusGeometry(r,t,6,n);g.rotateX(Math.PI/2);g.translate(0,y,0);return G(g,col)};
 const ball=(x,y,z,r,col,a=14,b=10)=>{const g=new T.SphereGeometry(r,a,b);g.translate(x,y,z);return G(g,col)};
 return{cyl,ring,ball,lathe:(p,col,n)=>G(new T.LatheGeometry(p.map(q=>new T.Vector2(...q)),n),col),tube:(p,r,col,s,n)=>G(new T.TubeGeometry(new T.CatmullRomCurve3(p.map(V)),s,r,n),col),
  // 水滴：尖端朝上，高 2h；map 把平面座標放到物體表面
  drop:(h,col,map,K=30,S=4)=>{const pos=[],idx=[];for(let s=0;s<=S;s++)for(let i=0;i<K;i++){const t=i/K*6.28319,k=s/S;pos.push(...map(1.02*h*Math.sin(t)*Math.abs(Math.sin(t/2))**1.25*k,h*(-.3+(Math.cos(t)+.3)*k)))}for(let s=0;s<S;s++)for(let i=0;i<K;i++){const j=(i+1)%K,a=s*K+i,b=s*K+j,c=a+K,d=b+K;idx.push(a,c,d,a,d,b)}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx.reduce((o,_,i)=>i%3?o:[...o,idx[i],idx[i+2],idx[i+1]],[]));g.computeVertexNormals();return G(g,col)},
  // 輪子：面向 +Z，圓心在原點
  wheel:(r,t,n,col,hub)=>{const P=[G(new T.TorusGeometry(r,t,5,18),col)];for(let i=0;i<n;i++){const a=i/n*6.283+Math.PI/2,x=Math.cos(a)*r,y=Math.sin(a)*r;P.push(cyl([0,0,0],[x,y,0],t*.6,col,5,true),ball(x,y,0,t*1.45,hub,5,3))}P.push(cyl([0,0,-t],[0,0,t*1.3],t*1.9,hub,10));return L.join(...P)}}}
