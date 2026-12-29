/* Werkstatt zum Ausprobieren: Fräsen, Drehen, Laserschneiden auf einer Zeichenfläche. Eigener Code, speichert und sendet nichts. */
(function(){
 var d=document,cv=d.getElementById('wcv');
 if(!cv||!cv.getContext)return;
 var g=cv.getContext('2d'),W=0,H=0,D=1,mode='mill',S={},bits=[],falls=[],demo=null,seen=false,vis=false,raf=0,t0=0,spin=0;
 var calm=window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches;
 var tool={x:0,y:0,on:false,show:false};
 var info=d.getElementById('winfo'),tabs=[].slice.call(d.querySelectorAll('[data-w]')),hint=d.getElementById('whint');
 var HINT={
  mill:['Beim Fräsen dreht sich das Werkzeug. Zieh den Fräser mit Finger oder Maus über die Platte.','In milling, the tool rotates. Drag the cutter across the plate with your finger or mouse.'],
  turn:['Beim Drehen dreht sich das Werkstück. Zieh den Meißel von außen an das Metall und forme ein Teil.','In turning, the workpiece rotates. Drag the tool into the metal from the outside and shape a part.'],
  laser:['Der Laser schneidet Blech ohne Berührung. Zeichne eine geschlossene Form, dann fällt das Teil heraus.','A laser cuts sheet metal without touching it. Draw a closed shape and the part drops out.']
 };
 function bi(a){return '<span class="de">'+a[0]+'</span><span class="en">'+a[1]+'</span>'}
 function layer(){var c=d.createElement('canvas');c.width=W*D;c.height=H*D;var x=c.getContext('2d');x.scale(D,D);x.lineCap=x.lineJoin='round';c.x=x;return c}
 function clamp(v,a,b){return Math.max(a,Math.min(b,v))}
 // Gebürstetes Metall
 function metal(x,a,b,x0,y0,w,h){
  var gr=x.createLinearGradient(x0,y0,x0+w,y0+h);gr.addColorStop(0,a);gr.addColorStop(.5,b);gr.addColorStop(1,a);
  x.fillStyle=gr;x.fillRect(x0,y0,w,h);
  for(var i=0;i<h*1.2;i++){x.fillStyle=Math.random()<.5?'rgba(255,255,255,.07)':'rgba(0,0,0,.06)';x.fillRect(x0+Math.random()*w*.6,y0+Math.random()*h,w*(.2+Math.random()*.4),1)}
 }
 function plate(a,b,m){
  var c=layer(),x=c.x;x.save();x.beginPath();
  if(x.roundRect)x.roundRect(m,m,W-2*m,H-2*m,12);else x.rect(m,m,W-2*m,H-2*m);
  x.clip();metal(x,a,b,m,m,W-2*m,H-2*m);x.restore();return c;
 }
 var M=14;
 function reset(){
  bits=[];falls=[];S={};
  var i;
  if(mode==='mill'){
   S.r=clamp(W/42,9,16);S.base=plate('#9AA5AD','#CBD3D8',M);S.hi=layer();S.lo=layer();S.cut=layer();
   var p=d.createElement('canvas');p.width=p.height=64;var q=p.getContext('2d');q.fillStyle='#5E6A72';q.fillRect(0,0,64,64);
   q.strokeStyle='rgba(255,255,255,.10)';for(i=0;i<5;i++){q.beginPath();q.arc(32,32,6+i*6,0,7);q.stroke()}
   S.pat=S.cut.x.createPattern(p,'repeat');S.cell=6;S.map={};S.n=0;S.all=Math.floor((W-2*M)/6)*Math.floor((H-2*M)/6);
  }else if(mode==='turn'){
   S.x0=Math.round(W*.13);S.x1=Math.round(W*.93);S.cy=H/2;S.R=H*.34;S.min=S.R*.16;S.p=[];
   for(i=0;i<=S.x1-S.x0;i++)S.p.push(S.R);
   S.vol=S.p.length*S.R*S.R;S.strip=[];
   for(i=0;i<4;i++){
    var c=d.createElement('canvas');c.width=1;c.height=128;var y=c.getContext('2d');
    for(var k=0;k<128;k++){var u=(k-63.5)/64,l=.22+.78*Math.pow(Math.max(0,1-Math.pow(u+.35,2)/1.75),1.4)+(Math.random()-.5)*.05;var v=Math.round(225*l);y.fillStyle='rgb('+Math.round(v*.93)+','+Math.round(v*.98)+','+v+')';y.fillRect(0,k,1,1)}
    S.strip.push(c);
   }
  }else{S.sheet=plate('#8E99A1','#BFC8CE',M);S.path=null;S.parts=0}
  tool.on=false;tool.show=false;stat();
 }
 function pct(v){return v<.01?0:v<1?'<1':Math.round(v)}
 function stat(){
  var a;
  if(mode==='laser')a=['Ausgeschnittene Teile: '+S.parts,'Parts cut out: '+S.parts];
  else{var v=mode==='mill'?100*S.n/S.all:100*(1-S.p.reduce(function(s,r){return s+r*r},0)/S.vol);a=['Abgetragen: '+pct(v)+' %','Removed: '+pct(v)+'%']}
  if(S.txt!==a[0]){S.txt=a[0];info.innerHTML=bi(a)}
 }
 function chips(x,y,n,hot){
  if(calm)return;
  for(var i=0;i<n&&bits.length<260;i++){var a=Math.random()*6.28,s=1+Math.random()*3.2;bits.push({x:x,y:y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-1.4,a:a,w:(Math.random()-.5)*.5,l:1,s:2+Math.random()*4,hot:hot})}
 }
 // Werkzeug von der letzten zur neuen Stelle führen
 function move(x,y,first){
  var ox=first?x:tool.x,oy=first?y:tool.y;tool.x=x;tool.y=y;tool.show=true;
  if(!tool.on)return;
  if(mode==='mill')mill(ox,oy,x,y);else if(mode==='turn')turn(ox,oy,x,y);else laser(x,y,first);
  stat();
 }
 function mill(ox,oy,x,y){
  var r=S.r;
  [[S.hi,'#F4F7F8',1.4],[S.lo,'#39434A',-1.4],[S.cut,S.pat,0]].forEach(function(z){
   var c=z[0].x;c.save();c.beginPath();c.rect(M,M,W-2*M,H-2*M);c.clip();
   c.strokeStyle=z[1];c.lineWidth=2*r;c.beginPath();c.moveTo(ox+z[2],oy+z[2]);c.lineTo(x+z[2]+.01,y+z[2]);c.stroke();c.restore();
  });
  var L=Math.hypot(x-ox,y-oy),n=Math.ceil(L/4)||1,fresh=0,c=S.cell,nx=Math.floor((W-2*M)/c),ny=Math.floor((H-2*M)/c);
  for(var i=0;i<=n;i++){
   var px=ox+(x-ox)*i/n-M,py=oy+(y-oy)*i/n-M;
   for(var a=Math.floor((px-r)/c);a<=(px+r)/c;a++)for(var b=Math.floor((py-r)/c);b<=(py+r)/c;b++){
    if(a<0||b<0||a>=nx||b>=ny||Math.hypot((a+.5)*c-px,(b+.5)*c-py)>r)continue;
    var k=a+b*nx;if(!S.map[k]){S.map[k]=1;S.n++;fresh++}
   }
  }
  if(fresh)chips(x,y,Math.min(7,1+fresh));
 }
 function turn(ox,oy,x,y){
  var n=Math.max(1,Math.ceil(Math.abs(x-ox)/2)),cut=0;
  for(var i=0;i<=n;i++){
   var px=Math.round(ox+(x-ox)*i/n-S.x0),dist=Math.max(S.min,Math.abs(oy+(y-oy)*i/n-S.cy));
   for(var k=-26;k<=26;k++){
    var j=px+k;if(j<8||j>=S.p.length)continue;
    var to=dist+Math.max(0,Math.abs(k)-3)*.9;if(S.p[j]>to){cut+=S.p[j]-to;S.p[j]=to}
   }
  }
  if(cut>.5)chips(x,S.cy+(y<S.cy?-1:1)*Math.max(S.min,Math.abs(y-S.cy)),Math.min(6,1+Math.round(cut/20)));
 }
 function laser(x,y,first){
  x=clamp(x,M+4,W-M-4);y=clamp(y,M+4,H-M-4);tool.x=x;tool.y=y;
  if(first||!S.path){S.path=[[x,y]];S.len=0;return}
  var q=S.path[S.path.length-1],L=Math.hypot(x-q[0],y-q[1]);if(L<2)return;
  var c=S.sheet.x;c.globalCompositeOperation='source-atop';c.strokeStyle='#20272C';c.lineWidth=2.4;c.beginPath();c.moveTo(q[0],q[1]);c.lineTo(x,y);c.stroke();c.globalCompositeOperation='source-over';
  S.path.push([x,y]);S.len+=L;chips(x,y,3,true);
  if(S.len>90&&Math.hypot(x-S.path[0][0],y-S.path[0][1])<12)close();
 }
 function trace(c,p){c.beginPath();p.forEach(function(q,i){if(i)c.lineTo(q[0],q[1]);else c.moveTo(q[0],q[1])});c.closePath()}
 function close(){
  var p=S.path,a=0,xs=0,ys=0;S.path=null;
  p.forEach(function(q,i){var n=p[(i+1)%p.length];a+=q[0]*n[1]-n[0]*q[1];xs+=q[0];ys+=q[1]});
  if(Math.abs(a/2)<250)return;
  var part=layer();part.x.save();trace(part.x,p);part.x.clip();part.x.drawImage(S.sheet,0,0,W,H);part.x.restore();
  var c=S.sheet.x;c.globalCompositeOperation='destination-out';trace(c,p);c.fill();c.lineWidth=2;c.stroke();c.globalCompositeOperation='source-over';
  S.parts++;if(!calm)falls.push({c:part,x:xs/p.length,y:ys/p.length,t:0});stat();
 }
 function up(){if(mode==='laser'&&S.path){var p=S.path,q=p[p.length-1];if(S.len>70&&Math.hypot(q[0]-p[0][0],q[1]-p[0][1])<30)close();S.path=null}tool.on=false}
 // Zeichnen
 function draw(){
  g.setTransform(D,0,0,D,0,0);g.clearRect(0,0,W,H);
  var i;
  if(mode==='mill'){[S.base,S.hi,S.lo,S.cut].forEach(function(c){g.drawImage(c,0,0,W,H)})}
  else if(mode==='turn')drawTurn();
  else{
   falls.forEach(function(f){var s=1-f.t*.55;g.save();g.globalAlpha=1-f.t;g.translate(f.x,f.y+f.t*26);g.rotate(f.t*.5);g.scale(s,s);g.translate(-f.x,-f.y);g.drawImage(f.c,0,0,W,H);g.restore()});
   g.drawImage(S.sheet,0,0,W,H);
   if(S.path){g.strokeStyle='rgba(110,231,168,.9)';g.lineWidth=1.5;g.beginPath();g.arc(S.path[0][0],S.path[0][1],9,0,7);g.stroke()}
  }
  bits.forEach(function(b){g.save();g.translate(b.x,b.y);g.rotate(b.a);g.globalAlpha=Math.min(1,b.l*1.6);
   if(b.hot){g.fillStyle=b.l>.6?'#FFF3C4':'#FF9D3C';g.fillRect(-b.s*.6,-.8,b.s*1.2,1.6)}
   else{g.strokeStyle=mode==='turn'?'#C9B27A':'#E8EEF1';g.lineWidth=1.6;g.beginPath();g.arc(0,0,b.s*.8,0,3.6);g.stroke()}
   g.restore()});
  if(tool.show)drawTool();
 }
 function drawTurn(){
  var cy=S.cy,f=calm?0:Math.floor(spin*3)%4,p=S.p;
  for(var i=0;i<p.length;i+=2){
   var r=p[i],s=(p[Math.min(p.length-1,i+2)]-p[Math.max(0,i-2)])/4;
   g.drawImage(S.strip[f],0,0,1,128,S.x0+i,cy-r,2.5,2*r);
   if(Math.abs(s)>.05){g.fillStyle=s<0?'rgba(0,0,0,'+Math.min(.38,-s*.35)+')':'rgba(255,255,255,'+Math.min(.22,s*.2)+')';g.fillRect(S.x0+i,cy-r,2,2*r)}
  }
  // Spannfutter
  var w=S.x0-4,R=S.R*1.28,gr=g.createLinearGradient(0,cy-R,0,cy+R);gr.addColorStop(0,'#3A4349');gr.addColorStop(.35,'#8B979E');gr.addColorStop(1,'#22292D');
  g.fillStyle=gr;g.fillRect(4,cy-R,w,2*R);
  for(i=0;i<3;i++){var a=spin+i*2.094,y=Math.sin(a)*R*.72;if(Math.cos(a)>0){g.fillStyle='#1B2125';g.fillRect(w*.45,cy+y-8*Math.cos(a),w*.55+14,16*Math.cos(a))}}
  g.strokeStyle='rgba(110,231,168,.35)';g.setLineDash([12,5,2,5]);g.lineWidth=1;g.beginPath();g.moveTo(S.x0,cy);g.lineTo(S.x1+W*.05,cy);g.stroke();g.setLineDash([]);
 }
 function drawTool(){
  var x=tool.x,y=tool.y;g.save();g.translate(x,y);
  if(mode==='mill'){
   var r=S.r;g.shadowColor='rgba(0,0,0,.45)';g.shadowBlur=10;g.shadowOffsetY=4;g.fillStyle='#2B3338';g.beginPath();g.arc(0,0,r,0,7);g.fill();g.shadowColor='transparent';
   g.rotate(spin*2);g.strokeStyle='#6EE7A8';g.lineWidth=2.4;for(var i=0;i<4;i++){g.rotate(1.571);g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(r*.6,1,r*.92,r*.3);g.stroke()}
  }else if(mode==='turn'){
   var s=y<S.cy?-1:1,dist=Math.max(S.min,Math.abs(y-S.cy));g.translate(0,S.cy+s*dist-y);g.scale(1,s);
   g.fillStyle='#2B3338';g.fillRect(-9,16,18,H);g.fillStyle='#D9B44A';g.beginPath();g.moveTo(-3,0);g.lineTo(3,0);g.lineTo(13,20);g.lineTo(-13,20);g.closePath();g.fill();
  }else{
   if(tool.on){var gr=g.createRadialGradient(0,0,0,0,0,22);gr.addColorStop(0,'rgba(255,250,220,1)');gr.addColorStop(.25,'rgba(255,170,70,.8)');gr.addColorStop(1,'rgba(255,120,40,0)');g.fillStyle=gr;g.beginPath();g.arc(0,0,22,0,7);g.fill()}
   g.strokeStyle='#E0402F';g.lineWidth=1.6;g.beginPath();g.arc(0,0,7,0,7);g.moveTo(-12,0);g.lineTo(12,0);g.moveTo(0,-12);g.lineTo(0,12);g.stroke();
  }
  g.restore();
 }
 // Kurze Vorführung, bis jemand selbst anfasst
 function path(){
  var a=[],i,h=H*.5,k=h/2,cx=W/2-h*.62,cy=H/2,u;
  if(mode==='mill'){
   for(i=0;i<=20;i++){u=-.5-i/20*4.1;a.push([cx+Math.cos(u)*k*.55,cy-k*.5+Math.sin(u)*k*.5])}
   for(i=0;i<=20;i++){u=-1.57+i/20*4.2;a.push([cx+Math.cos(u)*k*.55,cy+k*.5+Math.sin(u)*k*.5])}
   var x=W/2+h*.28,w=h*.62;return [a,[[x,cy-k],[x,cy+k]],[[x+w,cy-k],[x+w,cy+k]],[[x,cy],[x+w,cy]]];
  }
  if(mode==='turn'){for(i=0;i<=60;i++){u=i/60;a.push([W*.9-u*W*.62,cy+S.R*(.74+.2*Math.cos(u*11))])}return [a]}
  for(i=0;i<=6;i++){u=i*1.0472-.52;a.push([W/2+Math.cos(u)*h*.5,cy+Math.sin(u)*h*.5])}return [a];
 }
 function start(){
  var p=path().map(function(l){var o=[l[0]];for(var i=1;i<l.length;i++){var A=l[i-1],B=l[i],n=Math.max(1,Math.round(Math.hypot(B[0]-A[0],B[1]-A[1])/4));for(var j=1;j<=n;j++)o.push([A[0]+(B[0]-A[0])*j/n,A[1]+(B[1]-A[1])*j/n])}return o});
  demo={p:p,i:0,j:0};
  if(calm){while(demo)step()}
 }
 function step(){
  var l=demo.p[demo.i],q=l[demo.j],m=demo;
  tool.on=true;move(q[0],q[1],m.j===0);
  if(++m.j>=l.length){up();m.j=0;if(++m.i>=m.p.length){demo=null;tool.show=false}}
 }
 function stop(){if(demo){demo=null;up()}}
 function frame(t){
  raf=0;var dt=Math.min(3,(t-(t0||t))/16.7);t0=t;
  if(!calm)spin+=.16*dt;
  if(demo){for(var i=0;i<Math.max(1,Math.round(dt*1.4))&&demo;i++)step()}
  bits=bits.filter(function(b){b.x+=b.vx*dt;b.y+=b.vy*dt;b.vy+=.16*dt;b.a+=b.w*dt;b.l-=.022*dt;return b.l>0});
  falls=falls.filter(function(f){f.t+=.022*dt;return f.t<1});
  draw();
  if(vis&&!d.hidden&&!calm&&(mode==='turn'||demo||tool.show||bits.length||falls.length))go();else t0=0;
 }
 function go(){if(!raf)raf=requestAnimationFrame(frame)}
 function size(){
  var w=Math.round(cv.clientWidth),h=Math.round(cv.clientHeight);if(!w||(w===W&&h===H))return;
  W=w;H=h;D=Math.min(2,window.devicePixelRatio||1);cv.width=W*D;cv.height=H*D;demo=null;reset();if(seen)start();go();
 }
 function set(m,play){
  mode=m;stop();tabs.forEach(function(b){var on=b.dataset.w===m;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
  hint.innerHTML=bi(HINT[m]);
  if(W){reset();if(play!==false){seen=true;start()}go()}
 }
 function at(e){var b=cv.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top]}
 cv.addEventListener('pointerdown',function(e){
  if(e.button)return;stop();try{cv.setPointerCapture(e.pointerId)}catch(x){}
  var p=at(e);tool.on=true;move(p[0],p[1],true);go();
 });
 cv.addEventListener('pointermove',function(e){
  if(demo)return;if(e.pointerType!=='mouse'&&!tool.on)return;
  (tool.on&&e.getCoalescedEvents&&e.getCoalescedEvents().length?e.getCoalescedEvents():[e]).forEach(function(x){var p=at(x);move(p[0],p[1])});go();
 });
 ['pointerup','pointercancel'].forEach(function(n){cv.addEventListener(n,function(e){if(demo)return;up();if(e.pointerType!=='mouse')tool.show=false;go()})});
 cv.addEventListener('pointerleave',function(){if(!demo&&!tool.on){tool.show=false;go()}});
 // Tastatur: Pfeile bewegen, Leertaste setzt an oder hebt ab
 cv.addEventListener('keydown',function(e){
  var k={ArrowLeft:[-6,0],ArrowRight:[6,0],ArrowUp:[0,-6],ArrowDown:[0,6]}[e.key];
  if(!k&&e.key!==' ')return;
  e.preventDefault();stop();
  if(!tool.show){tool.x=mode==='turn'?W*.6:W/2;tool.y=mode==='turn'?S.cy+S.R+6:H/2;tool.show=true}
  if(k)move(clamp(tool.x+k[0],0,W),clamp(tool.y+k[1],0,H));
  else if(tool.on)up();else{tool.on=true;move(tool.x,tool.y,true)}
  go();
 });
 cv.addEventListener('blur',function(){if(!demo){up();tool.show=false;go()}});
 tabs.forEach(function(b){b.onclick=function(){set(b.dataset.w)}});
 d.getElementById('wnew').onclick=function(){stop();reset();go()};
 d.getElementById('wsave').onclick=function(){
  var s=tool.show;tool.show=false;bits=[];draw();tool.show=s;
  cv.toBlob(function(b){var a=d.createElement('a');a.href=URL.createObjectURL(b);a.download='werkstatt-'+{mill:'fraesen',turn:'drehen',laser:'laser'}[mode]+'.png';a.click();setTimeout(function(){URL.revokeObjectURL(a.href)},5000)});
 };
 set('mill',false);size();
 addEventListener('resize',size);d.addEventListener('visibilitychange',go);
 if('IntersectionObserver' in window)new IntersectionObserver(function(e){vis=e[e.length-1].isIntersecting;if(vis&&!seen){seen=true;start()}if(vis)go()},{threshold:.35}).observe(cv);
 else{vis=seen=true;start();go()}
 window.werkstatt=set;
})();
