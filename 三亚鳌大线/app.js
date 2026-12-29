'use strict';
const $=id=>document.getElementById(id), all=q=>Array.from(document.querySelectorAll(q));
const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
const icons={
  report:'<path d="M4 3h11l5 5v13H4zM14 3v6h6M8 17v-3m4 3v-6m4 6v-4"/>',
  shrink:'<path d="M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5"/>',
  spin:'<path d="M20 8c-2-2-5-3-8-3C6.5 5 2 8 2 12s4.5 7 10 7 10-3 10-7M20 3v5h-5"/><circle cx="12" cy="12" r="2.1"/>',
  map:'<path d="m2 5 6-2 8 3 6-2v15l-6 2-8-3-6 2zM8 3v15m8-12v15"/>',
  zoom:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M7 10h6m-3-3v6"/>',
  route:'<circle cx="6" cy="6" r="2.6"/><circle cx="18" cy="18" r="2.6"/><path d="M9 6h8a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h8"/>',
  camera:'<path d="M3 7h4l2-3h6l2 3h4a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="4"/>',
  fullscreen:'<path d="M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5"/>',
  fit:'<path d="M9 3H5a2 2 0 0 0-2 2v4m12-6h4a2 2 0 0 1 2 2v4M3 15v4a2 2 0 0 0 2 2h4m6 0h4a2 2 0 0 0 2-2v-4"/><circle cx="12" cy="12" r="3.5"/>',
  plus:'<path d="M5 12h14M12 5v14"/>',minus:'<path d="M5 12h14"/>',
  layers:'<path d="m2 7 10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.4"/>',
  mountain:'<path d="M2 20 9 6l4 7 3-9 6 16ZM7 10l2 2 2-2"/>',
  globe:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  contour:'<path d="M3 9c3-6 7-7 12-6s8 7 6 10-7 9-12 8S0 15 3 9Z"/><path d="M7 10q5-6 9-2t-2 7q-6 5-8 0-1-3 1-5Z"/><circle cx="12" cy="12" r="1"/>',
  play:'<path d="M6 4.6A1.2 1.2 0 0 1 8 3.5l12 7.4q1.4 1.1 0 2.2L8 20.5a1.2 1.2 0 0 1-2-1.1Z" fill="currentColor" stroke="none"/>',
  pause:'<path stroke-width="4.5" d="M8 5v14m8-14v14"/>',
  eye:'<path d="M2 12q10-16 20 0-10 16-20 0Z"/><circle cx="12" cy="12" r="3"/>',
  chart:'<path d="M2 19 8 8l3 5 5-9 6 15Z"/>',
  chev:'<path d="m6 9 6 6 6-6"/>',left:'<path d="m15 5-7 7 7 7"/>',right:'<path d="m9 5 7 7-7 7"/>',x:'<path d="m6 6 12 12M6 18 18 6"/>'
};
const icon=name=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+icons[name]+'</svg>';
const mountIcons=()=>all('i[data-icon]').forEach(e=>{e.innerHTML=icon(e.dataset.icon)});
mountIcons();
const fmt=n=>Math.round(n).toLocaleString('en-US');
const km=d=>(d/1000).toFixed(2);
const two=n=>String(n).padStart(2,'0');
function dateStr(time,sec=false){
  const d=new Date(Math.round(time+8*3600)*1000);
  return (d.getUTCMonth()+1)+'月'+d.getUTCDate()+'日 '+two(d.getUTCHours())+':'+two(d.getUTCMinutes())+(sec?':'+two(d.getUTCSeconds()):'');
}
function hours(t){return (t>=3600?Math.floor(t/3600)+' 小时 ':'')+Math.floor(t/60)%60+' 分 '+two(Math.floor(t)%60)+' 秒'}
function escaped(value){
  const node=document.createElement('span');
  node.textContent=value;
  return node.innerHTML;
}
function notice(msg){
  $('toast').textContent=msg;$('toast').hidden=false;
  clearTimeout(notice.timer);notice.timer=setTimeout(()=>$('toast').hidden=true,2800);
}
function boot(){
 const {points:P,photos,meta:M,gaps}=TRACK, N=P.length-1, D=P[N][4], gapSet=new Set(gaps);
 const high=Math.max(...P.map(p=>p[2])),low=Math.min(...P.map(p=>p[2]));
 const photoStop=(n,name,note)=>{
   const photo=photos[n-1];
   return {i:photo.index,name,note:note||photo.name,photo,n};
 };
 const stops=[
  {i:0,name:M.start,note:'起点'},
  {i:P.findIndex(p=>p[2]===high),name:'记录最高点',note:'设备记录 '+high.toFixed(2)+' 米'},
  photoStop(1,'牛棚','照片 01'),
  photoStop(3,'山间小路','照片 03、04'),
  photoStop(24,'林间视频','视频 24'),
  photoStop(30,'回撤点'),
  photoStop(36,'绳索处','照片 36 记录绳索，37 记录红布'),
  photoStop(40,'围网','照片 40、41 · 当时路迹不明显'),
  photoStop(44,'小月湾','海边石刻 · 照片 44'),
  photoStop(46,'试剑峰','石刻 · 照片 46'),
  photoStop(48,'金顶路牌','路牌标示距金顶 400 米'),
  {i:908,name:'金顶附近',note:'据路牌、地名点及局部高点推定'},
  photoStop(54,'三岔路口','照片 54 · 附近可见高速路'),
  photoStop(63,'槟榔园','照片 63、64'),
  photoStop(72,'健康步道','照片 72 · 步道起点标牌'),
  {i:N,name:M.end,note:'终点'}
 ];
 const origin=P.map(p=>Mountain.ground(p[0],p[1]));
 const surfaceProfile=P.map((p,i)=>origin[i].y);
 let compare=true;
 $('compare').onclick=()=>{
   compare=!compare;$('compare').setAttribute('aria-pressed',String(compare));redraw();
 };
 const W=()=>innerWidth,H=()=>innerHeight;
 const map=new Mountain($('world'),()=>redraw(true));
 const nearbyPlaces=new Surroundings(map,(item,point,detail)=>focusTerrain(point,detail,item));
 const ctx=$('overlay').getContext('2d'),chart=$('plot').getContext('2d');
 let dirty=true,cameraDirty=true,projected=[],preview=null,dist=0,playing=false,selected=-1;
 let flight=null,locked=false,probe=null,hitPath=[],hitStops=[],hitCurrent=null;
 let showPins=true,showPhotos=false,colored=false,whichPanel='',lastFrame=0;
 let followAngle=null,hoverPause=false,progressByTime=false,clock=P[0][3],precise=null;
 let plotW=0,plotH=0,chartLeft=42,chartRight=18,small=false;
 const panel=$('panel'),mode=$('mode'),tip=$('tip'),plot=$('graph');
 $('total').textContent=km(M.distance);
 $('gain').textContent=fmt(M.gain);$('high').textContent=fmt(high);
 const elapsed=seconds=>[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(two).join(':');
 const totalSeconds=Math.round(M.duration),pausedSeconds=Math.round(M.pause);
 $('activeTime').textContent=elapsed(totalSeconds-pausedSeconds);
 $('pauseTime').textContent=elapsed(pausedSeconds);
 $('duration').textContent=elapsed(totalSeconds);
 $('count').textContent=photos.length;
 $('ofTotal').textContent='/ '+km(D)+' km';
 $('mileage').parentElement.title='按轨迹点间水平距离累计，详见轨迹详情';
 $('total').parentElement.title='两步路导出文件的原始统计';
 $('credits').textContent=TERRAIN.source;
 $('credits').title=TERRAIN.attribution;
 function redraw(terrain=false){dirty=true;cameraDirty=cameraDirty||terrain}
 function nearest(value,slot=4){
   let a=0,b=N;
   while(a<b){let m=(a+b)>>1;if(P[m][slot]<value)a=m+1;else b=m}
   return a;
 }
 function sample(value,slot=4){
   if(value>=P[N][slot])return atIndex(N);
   const j=nearest(value,slot),i=Math.max(0,j-1),a=P[i],b=P[j];
   const t=clamp((value-a[slot])/(b[slot]-a[slot]||1),0,1);
   const x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t;
   return {x,y,ele:a[2]+(b[2]-a[2])*t,time:a[3]+(b[3]-a[3])*t,d:a[4]+(b[4]-a[4])*t,i,j,t,
     gap:gapSet.has(i)&&t>0&&t<1,pos:Mountain.ground(x,y)};
 }
 function atIndex(i){
   const p=P[i];
   return {x:p[0],y:p[1],ele:p[2],time:p[3],d:p[4],i,j:i,t:0,gap:false,pos:origin[i]};
 }
 function atPhoto(photo){
   return {...atIndex(photo.index),x:photo.lon,y:photo.lat,ele:photo.ele,time:photo.time,
     pos:Mountain.ground(photo.lon,photo.lat),photo:true};
 }
 const current=()=>preview||precise||(progressByTime?sample(clock,3):sample(dist));
 const grade=d=>{
   const b=sample(Math.min(D,d+40)),a=sample(Math.max(0,d-40));
   return 100*(b.ele-a.ele)/(b.d-a.d||1);
 };
 const grades=P.map(p=>grade(p[4]));
 const steadyGrades=[];
 for(let d=40;d<D-40;d+=10){
   if(gaps.some(i=>P[i][4]<d+40&&P[i+1][4]>d-40))continue;
   steadyGrades.push(grade(d));
 }
 const meanSlope=steadyGrades.reduce((s,g)=>s+Math.abs(g),0)/steadyGrades.length;
 function sizeCanvas(canvas,context,w,h){
   const r=Math.min(devicePixelRatio||1,2);
   canvas.width=Math.round(w*r);canvas.height=Math.round(h*r);
   context.setTransform(r,0,0,r,0,0);
 }
 function overview(){
   flight=null;locked=false;clearProbe();
   const w=W(),h=H(),top=$('intro').getBoundingClientRect().bottom;
   const bottom=$('viewbar').getBoundingClientRect().top;
   const margin=small?22:Math.max(58,w*.072);
   const right=small&&w<h?(h<=610?84:105):w<=690?142:172;
   const lowEdge=bottom-(small&&w>=h?26:42);
   map.fit(origin,{left:margin,right:w-right,top:Math.min(lowEdge-92,top+35),bottom:lowEdge});
   followAngle=null;redraw(true);
 }
 function resize(){
   small=W()<=690;map.resize(W(),H());sizeCanvas($('overlay'),ctx,W(),H());
   plotW=plot.clientWidth;plotH=plot.clientHeight;chartLeft=small?33:42;chartRight=small?12:21;
   sizeCanvas($('plot'),chart,plotW,plotH);
   if(mode.value==='overview')overview();
   redraw(true);
 }
 const imagery=new NearbyImagery(map,(text,failed)=>{
   if($('nearStatus').textContent!==text)$('nearStatus').textContent=text;
   $('retry').hidden=!failed;
   const baseOnly=!map.unif.closeReady.value;
   $('credits').textContent=baseOnly?SATELLITE.source:'Powered by Esri · World Imagery © Esri, Vantor';
 });
 let cleanView=false;
 function nearFocus(c,changeTime=false){
   play(false);closePanel();free();clearProbe();locked=true;
   if(changeTime)seek(c,true);
   map.center.copy(c.pos);map.pitch=1.22;map.dist=small?235:328;map.yaw=0;
   followAngle=null;
   imagery.update(map.center,false);
   redraw(true);
 }
 $('village').onclick=()=>nearFocus(atIndex(0),true);
 $('forest').onclick=()=>nearFocus(atIndex(stops[8].i),true);
 $('here').onclick=()=>nearFocus(current());
 $('clean').onclick=()=>{
   cleanView=!cleanView;
   $('clean').textContent=cleanView?'显示轨迹':'隐藏轨迹';
   $('clean').setAttribute('aria-pressed',String(cleanView));tip.hidden=true;
   redraw();
 };
 $('retry').onclick=()=>imagery.retry();
 function setMap(type){
   const near=type==='near';
   imagery.active=near;
   if(!near)imagery.clear();
   $('viewer').classList.toggle('closeup',near);
   $('nearby').hidden=!near;
   map.unif.style.value=near?1:['relief','satellite','contour'].indexOf(type);
   if(near){
     if(mode.value==='free'){
       // Keep a chosen hillside or an in-flight destination when changing layers.
       const target=flight?.to||(locked?map.center:map.pick(W()/2,H()/2));
       play(false);closePanel();flight=null;locked=true;
       if(target)map.center.copy(target);
       else map.center.y=Mountain.sample(map.center.x,map.center.z);
       map.pitch=Math.max(map.pitch,1.02);map.dist=Math.min(map.dist,360);
     }else nearFocus(current());
   }
   all('[data-map]').forEach(b=>{b.classList.toggle('active',b.dataset.map===type);b.setAttribute('aria-pressed',b.dataset.map===type)});
   $('credits').textContent=near?'Powered by Esri · World Imagery © Esri, Vantor':type==='satellite'?SATELLITE.source:TERRAIN.source;
   $('credits').title=near?'Esri, Vantor, Earthstar Geographics, and the GIS User Community · '+SATELLITE.source:type==='satellite'?SATELLITE.source:TERRAIN.attribution;
   redraw(true);
 }
 all('[data-map]').forEach(b=>b.onclick=()=>setMap(b.dataset.map));
 const pinItems=[];
 function addPin(label,point,classes,action,title,meta){
   const el=document.createElement('button');
   el.className='pin '+classes;el.dataset.pin=String(pinItems.length);el.innerHTML=label;el.onclick=e=>{if(!e.detail)action()};el.title=title;el.setAttribute('aria-label',title);
   $('pins').append(el);pinItems.push({point,el,...meta});
 }
 stops.forEach((s,k)=>{
   const end=k===0||k===stops.length-1;
   const label=end?'<i>'+s.note.slice(0,1)+'</i>'+escaped(s.name):icon(s.photo?.video?'play':k===1||k===11?'mountain':'route')+escaped(s.name);
   const pt=s.photo?Mountain.ground(s.photo.lon,s.photo.lat):origin[s.i];
   addPin(label,pt,end?'endpoint':k===1||k===11?'summit':'',()=>focusStop(k),s.name+' · '+s.note+' · '+fmt(s.photo?.ele??P[s.i][2])+' m',{k,end});
 });
 photos.forEach((p,k)=>addPin(icon(p.video?'play':'camera'),Mountain.ground(p.lon,p.lat),'pic',()=>showImage(k,true),p.name||'沿途影像 '+two(k+1),{photo:k}));
 function updateCamera(c,dt){
   const m=mode.value;
   map.setFov(m==='first');
   if(m==='overview'||m==='free'){map.cameraAt(m==='free'&&locked&&!flight,flight?.minEye);return}
   const a=sample(Math.max(0,c.d-(m==='first'?7:110))).pos,b=sample(Math.min(D,c.d+(m==='first'?35:140))).pos;
   let target=Math.atan2(a.x-b.x,a.z-b.z);
   if(followAngle==null)followAngle=target;
   const delta=Math.atan2(Math.sin(target-followAngle),Math.cos(target-followAngle));
   followAngle+=delta*clamp(dt*3.5,.05,1);
   if(m==='orbit'){
     map.yaw+=dt*.19;map.pitch=.53;map.dist=1250;map.center.copy(c.pos);
   }else if(m==='first'){
     const ahead=sample(Math.min(D,c.d+29)).pos;
     const eye=c.pos.clone();eye.y=eye.y*map.exag+9;
     const tx=eye.x-Math.sin(followAngle)*30,tz=eye.z-Math.cos(followAngle)*30;
     map.camera.position.copy(eye);
     const targetHeight=.65*Mountain.sample(tx,tz)+.35*ahead.y;
     map.camera.lookAt(tx,targetHeight*map.exag+1.6,tz);
     map.camera.updateMatrixWorld();map.yaw=followAngle;map.dist=170;return;
   }else{
     map.yaw=followAngle;map.pitch=m==='drone'?.85:.42;
     map.dist=m==='drone'?1180:360;
     map.center.copy(sample(Math.min(D,c.d+(m==='drone'?110:36))).pos);
   }
   map.cameraAt();
 }
 function free(){
   flight=null;
   if(mode.value==='first'){map.center.copy(current().pos);map.dist=360;map.pitch=.45}
   mode.value='free';followAngle=null;locked=false;
 }
 function clearProbe(){
   probe=null;$('probe').hidden=true;
 }
 function seek(c,exact=false){
   clearProbe();
   preview=null;precise=exact?c:null;dist=c.d;clock=c.time;selected=-1;
   followAngle=null;redraw(!['overview','free'].includes(mode.value));
 }
 function home(){
   rotation.stop();controls.cancelTap();$('toast').hidden=true;mode.value='overview';selected=-1;tip.hidden=true;
   overview();
 }
 function flyTo(target,distance,pitch,instant=false){
   const from=map.center.clone(),to=target.clone();
   locked=true;
   // Preserve the user's bearing and pitch, unless a close-up was requested.
   const length=Math.hypot(to.x-from.x,to.z-from.z);
   const arc=Math.min(5500,Math.max(0,length*.34-Math.max(map.dist,distance)*.36));
   const duration=clamp(300+length*.035+80*Math.abs(Math.log(distance/map.dist)),300,780);
   if(instant||window.matchMedia('(prefers-reduced-motion: reduce)').matches){
     flight=null;map.center.copy(to);map.dist=distance;map.pitch=pitch;
   }else{
     const startEye=map.camera.position.y;
     const endEye=map.orbitPose(to,distance,pitch).eye;
     flight={start:performance.now(),duration,from,to,startDist:map.dist,distance,startPitch:map.pitch,pitch,arc,startEye,endEye};
   }
   redraw(true);
 }
 function moveFlight(now){
   const f=flight,t=clamp((now-f.start)/f.duration,0,1),s=t*t*(3-2*t);
   map.center.lerpVectors(f.from,f.to,s);
   f.minEye=f.startEye+(f.endEye-f.startEye)*s;
   map.dist=f.startDist+(f.distance-f.startDist)*s+4*s*(1-s)*f.arc;
   map.pitch=f.startPitch+(f.pitch-f.startPitch)*s;
   if(t===1){map.center.copy(f.to);flight=null}
   redraw(true);
 }
 function focusRoute(c,{instant=false,detail=false,stop=-1}={}){
   play(false);free();seek(c,true);selected=stop;
   $('toast').hidden=true;
   if(!panel.hidden&&(stop<0||W()<1100))closePanel();
   const base=imagery.active?(small?235:328):(small?980:1260);
   const limit=detail?(imagery.active?(small?160:210):550):stop>=0?base:imagery.active?950:map.dist;
   const distance=Math.max(105,Math.min(limit,map.dist*(detail ? .50 : 1)));
   flyTo(c.pos,distance,map.pitch,instant);
   all('.stop').forEach((b,i)=>b.classList.toggle('active',i===selected));
 }
 function focusStop(k,detail=false){
   const s=stops[k];
   focusRoute(s.photo?atPhoto(s.photo):atIndex(s.i),{stop:k,detail});
   notice(s.name+' · '+s.note+'  '+fmt(s.photo?.ele??P[s.i][2])+' m');
 }
 function focusTerrain(point,detail,item=null){
   play(false);free();selected=-1;
   if(!panel.hidden)closePanel();
   probe=point;$('toast').hidden=true;
   $('probePlace').hidden=!item;
   if(item)$('probePlace').textContent=item.name+' · '+item.type;
   const lat=Mountain.lat(point.z),lon=Mountain.lon(point.x);
   $('probeHeight').textContent=fmt(Mountain.sample(point.x,point.z))+' m';
   $('probeCoords').textContent=lat.toFixed(6)+'° N  '+lon.toFixed(6)+'° E';
   const limit=imagery.active?(detail?240:950):detail?1350:map.dist;
   const range=item?(imagery.active?(detail?215:480):detail?560:1250):
     Math.max(105,Math.min(limit,map.dist*(detail ? .45 : 1)));
   flyTo(point,range,item?Math.max(map.pitch,.78):map.pitch);
 }
 function drawProbe(){
   const box=$('probe');
   if(!probe){box.hidden=true;return}
   const p=map.project(probe);
   if(!p.ok||p.x<0||p.x>W()||p.y<0||p.y>H()||(!flight&&map.center.distanceToSquared(probe)>.001&&(map.pick(p.x,p.y)?.distanceTo(probe)??Infinity)>1)){
     box.hidden=true;return;
   }
   dot(ctx,p.x,p.y,10,'#163d44ab','#ffffff',1.5);
   dot(ctx,p.x,p.y,5,'#78f0dc');
   box.hidden=false;
   box.style.left=clamp(p.x-box.offsetWidth/2,6,W()-box.offsetWidth-6)+'px';
   box.style.top=clamp(p.y-box.offsetHeight-18,6,H()-box.offsetHeight-8)+'px';
 }
 $('clearProbe').onclick=()=>{clearProbe();redraw()};
 function play(value){
   rotation.stop();playing=value;hoverPause=false;preview=null;tip.hidden=true;
   if(imagery.active)redraw(true);
   if(playing){
     flight=null;clearProbe();
     if(mode.value==='free'&&(selected>=0||precise?.photo)){mode.value='drone';followAngle=null;redraw(true)}
     if((progressByTime?clock>=P[N][3]:dist>=D))seek(atIndex(0));
     selected=-1;precise=null;lastFrame=performance.now();
   }
   $('play').innerHTML=icon(playing?'pause':'play');
   $('play').setAttribute('aria-label',playing?'暂停回放':'播放轨迹');redraw();
 }
 $('play').onclick=()=>play(!playing);
 mode.onchange=()=>{
   rotation.stop();followAngle=null;flight=null;locked=false;clearProbe();
   if(mode.value==='overview')home();
   else if(mode.value==='free'){map.center.copy(current().pos);map.dist=1250;map.pitch=.6}
   if(mode.value!=='first')$('toast').hidden=true;
   if(mode.value==='first')notice('第一人称为地形模拟，视点在地表上方约 9 米');
   redraw(true);
 };
 function manual(kind){
   const orbit=kind==='orbit'||kind==='multi';
   const keep=locked||mode.value==='first';
   $('toast').hidden=true;
   // A quick turn after selecting a point must use the destination, even
   // when the selection flight has not yet reached it.
   if(orbit&&flight){
     map.center.copy(flight.to);map.dist=flight.distance;map.pitch=flight.pitch;
   }
   play(false);free();
   map.setFov(false);map.cameraAt(keep);
   locked=orbit||(keep&&kind==='centerZoom');
   if((orbit&&!keep)||(!locked&&keep))map.groundPivot();
   if(!locked)selected=-1;
   redraw(true);
 }
 function zoom(mult){
   manual('centerZoom');map.dist=clamp(map.dist*mult,105,37000);redraw(true);
 }
 $('zoomIn').onclick=()=>zoom(.72);$('zoomOut').onclick=()=>zoom(1.4);$('home').onclick=home;
 const rotation=new ViewRotation(map,()=>manual('orbit'));
 $('expand').onclick=async()=>{
   try{if(document.fullscreenElement)await document.exitFullscreen();else await $('viewer').requestFullscreen()}
   catch{notice('当前窗口不支持全屏，可按 F11')}
 };
 const canvas=$('world');
 // Hit-test the same draped polyline used for drawing, including interpolated
 // vertices. Perspective correction matters when looking along a steep slope.
 function closest(e){
   if(imagery.active&&cleanView)return null;
   // Recentring the playhead must preserve the exact timestamp even on a
   // switchback or during a recorded stop at the same coordinates.
   if(hitCurrent&&Math.hypot(hitCurrent.x-e.clientX,hitCurrent.y-e.clientY)<(e.pointerType==='touch'?15:9)){
     return hitCurrent.sample;
   }
   let best=e.pointerType==='touch'?20:12,result=null;
   for(let j=1;j<hitPath.length;j++){
     const a=hitPath[j-1],b=hitPath[j];
     if(!a.ok||!b.ok)continue;
     const x=e.clientX-a.x,y=e.clientY-a.y,u=b.x-a.x,v=b.y-a.y;
     const t=clamp((x*u+y*v)/(u*u+v*v||1),0,1),r=Math.hypot(x-t*u,y-t*v);
     if(r>=best)continue;
     const w=t*b.invDepth/((1-t)*a.invDepth+t*b.invDepth);
     best=r;result=sample(a.d+(b.d-a.d)*w);
   }
   return result;
 }
 // The small leader dots can be offset from the route (photo coordinates).
 function stopAt(e){
   let best=e.pointerType==='touch'?14:7,stop=null;
   for(const {x,y,k} of hitStops){
     const r=Math.hypot(e.clientX-x,e.clientY-y);
     if(r<best){stop=k;best=r}
   }
   return stop;
 }
 const controls=new MapControls(map,{
   manual,interrupt:()=>rotation.stop(),
   hideTip:()=>{tip.hidden=true},
   hover(e){
     if(flight||$('lightbox').open)return;
     const k=stopAt(e),s=stops[k];
     const c=s?(s.photo?atPhoto(s.photo):atIndex(s.i)):closest(e);
     canvas.style.cursor=c?'pointer':'grab';
     if(c)tooltip(c,e.clientX,e.clientY);else tip.hidden=true;
   },
   resolve(e,pin){
     if(!panel.hidden)closePanel();
     if(pin?.dataset.place!=null){
       const place=nearbyPlaces.items[Number(pin.dataset.place)],point=place.anchor;
       play(false);flight=null;
       return detail=>focusTerrain(point,detail,place);
     }
     const item=pinItems[pin?Number(pin.dataset.pin):stopAt(e)];
     if(item){
       play(false);flight=null;
       return detail=>item.photo!=null?showImage(item.photo,true):focusStop(item.k,detail);
     }
     const c=closest(e);
     const terrain=c?null:map.pick(e.clientX,e.clientY);
     if(!c&&!terrain)return null;
     play(false);
     flight=null;tip.hidden=true;
     return detail=>c?focusRoute(c,{detail}):focusTerrain(terrain,detail);
   }
 });
 function tooltip(c,x,y){
   tip.innerHTML='<b>'+km(c.d)+' km · '+fmt(c.ele)+' m</b><br>'+dateStr(c.time,true)+' · '+grade(c.d).toFixed(1)+'%<br>'+c.y.toFixed(5)+'° N　'+c.x.toFixed(5)+'° E'+(compare?'<br>地形模型 '+fmt(c.pos.y)+' m':'');
   tip.hidden=false;
   tip.style.left=clamp(x+15,6,W()-tip.offsetWidth-8)+'px';
   tip.style.top=clamp(y-tip.offsetHeight-14,6,H()-tip.offsetHeight-8)+'px';
 }

 function line(context,pts,color,width,dash=[]){
   if(!pts.length)return;
   context.beginPath();let started=false;
   for(const p of pts){
     if(!p.ok){started=false;continue}
     if(!started){context.moveTo(p.x,p.y);started=true}else context.lineTo(p.x,p.y);
   }
   context.strokeStyle=color;context.lineWidth=width;context.setLineDash(dash);
   context.stroke();context.setLineDash([]);
 }
 function dot(context,x,y,r,color,border,w=1.5){
   context.beginPath();context.arc(x,y,r,0,Math.PI*2);context.fillStyle=color;context.fill();
   if(border){context.strokeStyle=border;context.lineWidth=w;context.stroke()}
 }
 // A screen-space overlay keeps the full route readable, including the far side of ridges.
 function projectPoint(point) {
   const pov=mode.value==='first', low=pov||mode.value==='chase'||(mode.value==='free'&&(map.pitch<.36||map.dist<1350));
   const lift=pov?1:low?2.5:5;
   const p=map.project(point,pov?lift:Math.min(lift,map.mpp()*.5));
   if(p.ok&&low){
     const eye=map.camera.position,d=Math.hypot(point.x-eye.x,point.z-eye.z);
     if(d>(pov?850:Math.max(2000,map.dist*2.25))||!map.inSight(point,lift))p.ok=false;
   }
   return p;
 }
 function drawPath(c,rects,ymax){
   ctx.clearRect(0,0,W(),H());
   const hide=imagery.active&&cleanView;
   hitStops=[];hitCurrent=null;
   $('pins').hidden=hide;if(hide){hitPath=[];return}
   ctx.lineCap='round';ctx.lineJoin='round';
   const active=mode.value==='first',width=small?2.7:3.5;
   // Densify long intervals for the close-up camera, without adding KMZ samples.
   const detailed=active||map.dist<3000;
   const parts=[];
   if(detailed){
     for(let i=0;i<N;i++){
       const d0=P[i][4],d1=P[i+1][4];
       if(active&&(d1<c.d||d0>c.d+1050))continue;
       const step=active?2.5:9;
       if(d1-d0<step*1.5)continue;
       const mid=[];
       for(let s=active?Math.max(c.d,d0)+step:d0+step;s<d1;s+=step)mid.push({...projectPoint(sample(s).pos),d:s});
       if(mid.length)parts[i]=mid;
     }
   }
   const section=(i,j)=>{
     if(!detailed)return projected.slice(i,j+1);
     const arr=[projected[i]];
     for(let k=i;k<j;k++){if(parts[k])arr.push(...parts[k]);arr.push(projected[k+1])}
     return arr;
   };
   const path=section(0,N);hitPath=path;
   line(ctx,path,'rgba(4,22,24,.62)',width+3);
   line(ctx,path,'rgba(255,170,44,.21)',width+1.5);
   let from=0;
   const color=i=>colored?(grades[i]>6?'#ff9d4b':grades[i]<-6?'#63dcd5':'#ffdc79'):'#ffcf59';
   while(from<N){
     const gap=gapSet.has(from),stroke=color(from);
     let end=from+1;
     while(!gap&&end<N&&!gapSet.has(end)&&stroke===color(end))end++;
     line(ctx,section(from,end),gap?'#fff1c8':stroke,gap?width*.86:width,gap?[4,5]:[]);
     from=end;
   }
   if(!active&&!colored&&c.d>1){
     const passed=section(0,c.i);if(!c.photo)passed.push(projectPoint(c.pos));
     line(ctx,passed,'rgba(255,251,215,.68)',1.65,[3,6]);
   }
   // Spaced chevrons indicate travel direction on the visible, continuously sampled path.
   if(!active){
     let next=90;
     for(let i=1;i<=N;i++){
       const a=projected[i-1],b=projected[i];
       if(!a.ok||!b.ok||gapSet.has(i-1))continue;
       const len=Math.hypot(b.x-a.x,b.y-a.y);
       next-=len;
       if(next>0||len<.6)continue;
       const before=projected[Math.max(0,i-4)],after=projected[Math.min(N,i+4)];
       if(!before.ok||!after.ok||Math.hypot(after.x-before.x,after.y-before.y)<4)continue;
       if(stops.some(s=>Math.abs(P[s.i][4]-P[i][4])<120))continue;
       ctx.save();ctx.translate(b.x,b.y);ctx.rotate(Math.atan2(after.y-before.y,after.x-before.x));
       ctx.beginPath();ctx.moveTo(-3,-3.3);ctx.lineTo(1.5,0);ctx.lineTo(-3,3.3);
       ctx.lineWidth=3.5;ctx.strokeStyle='#614524a0';ctx.stroke();ctx.lineWidth=1.8;ctx.strokeStyle='#fffbe5';ctx.stroke();
       ctx.restore();next=small?93:144;
     }
   }
   const initial=mode.value==='overview';
   const priority=[0,8,1,11,13,5,12,2,6,14,7,9,10,4,3,15];
   // At this scale, both ends are just a few pixels apart.
   const combined=initial&&selected===-1;
   const startLabel=pinItems[0].el.querySelector('i');
   const startText=combined?'起终':'起';
   if(startLabel.textContent!==startText)startLabel.textContent=startText;
   const major=new Set(W()<365||H()<355?[0,8,1,11,5]:small||H()<540?[0,8,1,11,13,5,12]:[0,8,1,11,13,5,12,2,6,14]);
   const leaders=small&&W()<H()?{1:[18,38],5:[29,29],8:[0,34],11:[22,-32],12:[0,-34],13:[-6,-34]}:{1:[34,45],2:[-12,46],5:[-5,52],6:[-21,-46],8:[-22,43],11:[-57,-33],12:[-20,-44],13:[0,-44],14:[12,-45]};
   const cursor=map.project(c.pos);
   if(!active&&cursor.ok&&!initial)rects.push({x:cursor.x-10,y:cursor.y-10,w:20,h:20});
   if(selected!==-1){priority.splice(priority.indexOf(selected),1);priority.unshift(selected)}
   const photosShown=showPhotos||whichPanel==='gallery';
   const list=priority.map(k=>pinItems[k]).concat(pinItems.slice(stops.length));
   const displayed=[];
   for(const item of list){
     const {el,point,k,end,photo}=item;
     if(photo!=null?!photosShown:((!showPins||initial&&!major.has(k))&&selected!==k)){
       el.hidden=true;continue;
     }
     const p=projectPoint(point);
     if(!p.ok){el.hidden=true;continue}
     if(!p.ok||p.x<0||p.x>W()||p.y<0||p.y>H()){
       el.hidden=true;continue;
     }
     const pic=photo!=null;
     const x=p.x,y=p.y;
     if(!pic){
       hitStops.push({x,y,k});
       dot(ctx,x,y,end?5.6:3.4,end?(k===0?'#8de2c1':'#ffce68'):'#ffce68','#132128',2);
     }
     el.hidden=false;el.classList.toggle('selected',selected===k);
     const w=el.offsetWidth,h=el.offsetHeight;
     const offsets=pic?[[0,26],[0,-26],[-24,10],[24,10]]:end?[[0,-36],[0,34],[0,-69],[0,67],[-52,23],[-65,-26],[61,24],[61,-26]]:
       [[0,-38],[0,-73],[0,35],[0,70],[0,-108],[-29,-55],[29,-55],[-38,49],[38,49],[0,104],[-49,-90],[49,-90],[-56,86],[56,86]];
     if(initial&&end){
       offsets.push([0,94],[-79,64],[-98,33],[-80,-63],[-100,-25],[-90,86],[-115,-77],[62,64],[70,-72]);
     }else if(initial&&!pic&&!end){
       if(leaders[k])offsets.unshift(leaders[k]);
       if(small)offsets.unshift(...(k===8?[[0,27],[24,23]]:k===11?[[-33,-24]]:[]));
       if(!small)offsets.push([-81,-58],[80,-70],[75,65],[-65,80],[71,-35],[70,29],[-36,-102],[40,-104],[0,123],[46,97]);
     }else if(!initial&&!pic&&!end){
       offsets.unshift([-56,-30],[56,-30],[-61,25],[61,25]);
     }
     let box=null,fallback=null;
     for(const [dx,dy] of offsets){
       const bx=Math.round(clamp(x+dx-w/2,5,W()-w-5)),by=Math.round(y+dy-h/2);
       if(by<6||by+h>ymax||rects.some(b=>bx+w+5>b.x&&bx<b.x+b.w+5&&by+h+4>b.y&&by<b.y+b.h+4))continue;
       if(end&&!fallback)fallback={x:bx,y:by,w,h};
       if(initial&&!pic&&projected.some(p=>p.ok&&p.x>bx-4&&p.x<bx+w+4&&p.y>by-4&&p.y<by+h+4))continue;
       if(!end&&!pic&&priority.some(n=>{
         const m=projected[stops[n].i];
         return m?.ok&&m.x>bx-3&&m.x<bx+w+3&&m.y>by-3&&m.y<by+h+3
       }))continue;
       box={x:bx,y:by,w,h};break;
     }
     box=box||fallback;
     if(!box){el.hidden=true;continue}
     rects.push(box);el.style.left=box.x+'px';el.style.top=box.y+'px';
     displayed.push({x,y,box,pic});
   }
   for(const {x,y,box:b,pic} of displayed){
     const t=b.y>y?b.y:b.y+b.h;
     ctx.beginPath();ctx.moveTo(x,y+(t>y?3:-3));ctx.lineTo(b.x+b.w*.5,t);
     ctx.strokeStyle=pic?'#e8fafb80':'#fff8dfb0';ctx.lineWidth=1;ctx.stroke();
   }
   const centered=locked&&!flight&&map.center.distanceToSquared(c.pos)<.001;
   const marker=centered?map.project(c.pos):projectPoint(c.pos);
   if(!active&&marker.ok){
     hitCurrent={x:marker.x,y:marker.y,sample:c};
     dot(ctx,marker.x,marker.y,14,'#fdf4d935');
     dot(ctx,marker.x,marker.y,7,'#132e33','#fff',2);
     dot(ctx,marker.x,marker.y,4,'#ffcb5b');
   }
 }
 const chartX=d=>chartLeft+(plotW-chartLeft-chartRight)*d/D;
 const chartTop=Math.ceil(Math.max(high,...surfaceProfile)/50)*50;
 const chartY=ele=>6+(plotH-26)*(chartTop-ele)/(chartTop+25);
 function drawPlot(c){
   const g=chart,w=plotW,h=plotH;
   g.clearRect(0,0,w,h);g.font=(small?10:11)+'px "Segoe UI", sans-serif';g.lineWidth=1;
   g.textAlign='right';g.textBaseline='middle';
   for(const z of (small||h<80?[0,200,400]:[0,100,200,300,400])){
     const y=chartY(z);g.fillStyle='#a5b8b8';g.fillText(fmt(z),chartLeft-8,y+2);
     g.beginPath();g.moveTo(chartLeft,y);g.lineTo(w-chartRight,y);g.strokeStyle='#a4c6c62b';g.setLineDash([3,4]);g.stroke();
   }
   g.setLineDash([]);g.textAlign='center';g.fillStyle='#aabcb9';g.textBaseline='bottom';
   const step=w<275?8:w<540?4:2;
   for(let n=0;n*1000<=D;n+=step)g.fillText(n+(n+step>D/1000?' km':''),chartX(n*1000),h);
   if(compare){
     g.beginPath();P.forEach((p,i)=>g[i?'lineTo':'moveTo'](chartX(p[4]),chartY(surfaceProfile[i])));
     g.strokeStyle='#76d9cece';g.lineWidth=1.35;g.setLineDash([4,2]);g.stroke();g.setLineDash([]);
   }
   const grad=g.createLinearGradient(0,0,0,h-15);
   grad.addColorStop(0,'#ffcb5f70');grad.addColorStop(1,'#ffcb5f06');
   g.beginPath();P.forEach((p,i)=>g[i?'lineTo':'moveTo'](chartX(p[4]),chartY(p[2])));
   g.strokeStyle='#f7c66c';g.lineWidth=1.65;g.lineJoin='round';g.stroke();
   g.lineTo(chartX(D),h-17);g.lineTo(chartLeft,h-17);g.closePath();g.fillStyle=grad;g.fill();
   for(const s of stops.slice(1,-1))dot(g,chartX(P[s.i][4]),chartY(P[s.i][2]),2.2,'#fff2c8','#8b6b39',.7);
   const pos=chartX(c.d);
   g.beginPath();g.moveTo(pos,2);g.lineTo(pos,h-16);g.strokeStyle='#fef9e5';g.lineWidth=1;g.stroke();
   if(compare)dot(g,pos,chartY(c.pos.y),3,'#70ddd4','#162b31',1);
   dot(g,pos,chartY(c.ele),4.4,'#ffce68','#fff',1.6);
 }
 function showCurrent(c){
   $('mileage').textContent=km(c.d);$('when').textContent=dateStr(c.time,true);
   const slope=grade(c.d);
   $('live').innerHTML=(c.photo?'影像':'记录')+' <b>'+fmt(c.ele)+' m</b>'+(compare?'　<span class="surfaceValue">地形 '+fmt(c.pos.y)+' m</span>':'')+'　坡度 <b>'+(slope>0?'+':'')+slope.toFixed(1)+'%</b>';
   plot.setAttribute('aria-valuenow',Math.round(c.d/D*100));
   plot.setAttribute('aria-valuetext',km(c.d)+' 公里，海拔 '+fmt(c.ele)+' 米');
   $('dial').style.transform='rotate('+map.yaw+'rad)';
   const max=map.mpp()*(small?68:105);
   const units=[1,2,5,10,20,50,100,200,500,1000,2000,5000,10000].filter(m=>m<=max).at(-1)||1;
   $('scale').style.width=units/map.mpp()+'px';
   $('scale').textContent=units<1000?units+' m':units/1000+' km';
 }
 let scrubId=null,scrubStart=0,scrubMoved=false;
 function graphPoint(e){
   const rect=plot.getBoundingClientRect();
   const pos=clamp((e.clientX-rect.left-chartLeft)/(plotW-chartRight-chartLeft),0,1);
   const c=sample(pos*D);
   if(scrubId!==null){
     if(Math.abs(e.clientX-scrubStart)>2)scrubMoved=true;
     focusRoute(c,{instant:scrubMoved});
   }else{
     preview=c;hoverPause=true;redraw(!['overview','free'].includes(mode.value));
   }
   tooltip(c,e.clientX,rect.top);
 }
 plot.onpointerdown=e=>{
   if(e.button!==0||!e.isPrimary||scrubId!==null)return;
   scrubId=e.pointerId;scrubStart=e.clientX;scrubMoved=false;
   plot.setPointerCapture(scrubId);graphPoint(e);
 };
 plot.onpointermove=e=>{
   if(scrubId===e.pointerId||scrubId===null&&e.isPrimary&&!e.buttons)graphPoint(e);
 };
 function endScrub(e){
   if(e&&scrubId!==e.pointerId)return;
   if(e?.type==='pointerup'&&Math.abs(e.clientX-scrubStart)>2)graphPoint(e);
   scrubId=null;tip.hidden=true;hoverPause=false;preview=null;
   redraw(!['overview','free'].includes(mode.value)||imagery.active);
 }
 plot.onpointerup=plot.onpointercancel=plot.onlostpointercapture=endScrub;
 plot.onpointerleave=()=>{if(scrubId===null)endScrub()};
 addEventListener('blur',()=>endScrub());
 function setTime(t){
   progressByTime=t;notice(t?'按记录时间回放，保留长时间停留':'按水平距离回放，跳过原地停留');redraw();
 }
 function openPanel(type){
   if(whichPanel===type){closePanel();return}
   whichPanel=type;panel.hidden=false;tip.hidden=true;redraw();
   all('[data-panel]').forEach(el=>el.classList.toggle('on',el.dataset.panel===type));
   $('ptitle').textContent={around:'景点、村镇与交通',stops:'环线路标',gallery:'71 张照片 · 1 段视频',layers:'图层与显示',info:'轨迹详情'}[type];
   const box=$('body');box.innerHTML='';box.scrollTop=0;
   const row=(key,val)=>'<div class="row"><span>'+key+'</span><b>'+val+'</b></div>';
   if(type==='around'){
     play(false);
     const c=current();
     nearbyPlaces.panel(box,probe||c.pos,probe?'所选地点':' '+km(c.d)+' km 轨迹点');
   }else if(type==='stops'){
     box.innerHTML='<p>点击路标定位。里程为起点至此的水平距离，分段统计从上一个路标算起。路标依据轨迹和现场影像整理。起终点相距约 17 米，全景合并显示。</p>';
     stops.forEach((s,k)=>{
       const p=P[s.i],prev=stops[k-1],button=document.createElement('button');
       const t=s.photo?.time??p[3];
       let delta='';
       if(prev){
         const a=P[prev.i],tm=prev.photo?.time??a[3];
         const seg=P.slice(prev.i,s.i+1);let up=0,down=0;
         for(let j=1;j<seg.length;j++){
           const d=seg[j][2]-seg[j-1][2];if(d>0)up+=d;else down-=d;
         }
         delta='<small>本段 '+km(p[4]-a[4])+' km · '+hours(t-tm)+'</small><small>↑ '+fmt(up)+' m　↓ '+fmt(down)+' m</small>';
       }
       button.className='stop'+(k===selected?' active':'');
       button.innerHTML='<span class="number">'+(k===0?'起':k===stops.length-1?'终':two(k))+'</span><span><b>'+escaped(s.name)+'</b><small>'+escaped(s.note)+' · '+dateStr(t)+'</small>'+delta+'</span><span>'+fmt(s.photo?.ele??p[2])+' m<small>'+km(p[4])+' km</small></span>';
       button.onclick=()=>focusStop(k);box.append(button);
     });
     box.insertAdjacentHTML('beforeend','<p>分段升降按轨迹点原始高差逐段累加，含定位波动，可能与两步路的汇总不同。时间包含停留。</p>');
   }else if(type==='gallery'){
     box.innerHTML='<p>按拍摄时间排列。第 24 项是视频。查看影像后，地图会移到拍摄地点。</p><div class="album"></div>';
     photos.forEach((p,k)=>{
       const b=document.createElement('button'),img=new Image(),span=document.createElement('span');
       img.alt=p.name||'沿途影像 '+two(k+1);img.loading='lazy';img.src=p.thumb;
       if(p.video)b.className='movie';
       const stop=stops.find(s=>s.photo===p);
       span.textContent=two(k+1)+' · '+(p.video?'视频':p.name||stop?.name||dateStr(p.time).split(' ')[1]);
       b.append(img,span);b.onclick=()=>showImage(k,true);box.lastElementChild.append(b);
     });
   }else if(type==='layers'){
     const check=(id,v)=>'<input id="'+id+'" type="checkbox" '+(v?'checked':'')+'>';
     box.innerHTML=row('地形高度 <b id="factor">'+map.exag.toFixed(2)+'×</b>','<input id="height" type="range" aria-label="地形高度" min="1" max="2.5" step=".05" value="'+map.exag+'">')+
      row('显示路标与起终点',check('pinCheck',showPins))+row('显示沿途影像',check('picCheck',showPhotos))+
      row('按坡度着色',check('slopeCheck',colored))+row('保留记录中的停留时间',check('timeCheck',progressByTime))+
      '<h3>颜色与比例</h3><p>坡度着色时，橙色为上坡，青色为下坡，黄色为平缓路段（±6% 以内）。坡度采用前后各 40 米的平均值。</p><p>高度 1× 为自然比例。等高线每 25 米一条，每 100 米加粗。比例尺按画面中心处估算。</p><p>1× 约用 2 分钟回放全程。默认按水平距离匀速回放，保留停留时间时按记录时间推进。</p>';
     $('height').oninput=e=>{map.exag=+e.target.value;$('factor').textContent=map.exag.toFixed(2)+'×';if(mode.value==='overview')overview();redraw(true)};
     $('pinCheck').onchange=e=>{showPins=e.target.checked;selected=-1;redraw()};
     $('picCheck').onchange=e=>{showPhotos=e.target.checked;redraw()};
     $('slopeCheck').onchange=e=>{
       colored=e.target.checked;
       $('legend').innerHTML=colored?'<span style="border-color:#ff9d4b"></span>上坡 <span style="border-color:#63dcd5;border-top-style:solid"></span>下坡 · 黄线平缓':'<span></span>环线轨迹 <i class="key-arrow">›</i> 行进方向';redraw();
     };
     $('timeCheck').onchange=e=>setTime(e.target.checked);
   }else{
     box.innerHTML='<p>两步路 · 鳌山步道穿大小洞天金顶大环线<br>2026 年 12 月 19 日 · 北京时间</p>'+
       row('起点 → 终点',escaped(M.start)+' → '+escaped(M.end))+row('两步路记录里程',(M.distance/1000).toFixed(3)+' km')+
       row('采样点水平累计',(D/1000).toFixed(3)+' km')+row('累计上升 / 下降',fmt(M.gain)+' / '+fmt(M.loss)+' m')+
       row('最低 / 最高海拔',fmt(low)+' / '+fmt(high)+' m')+
       row('平均绝对坡度',meanSlope.toFixed(1)+'%')+
       row('最大上坡 / 下坡',Math.max(...steadyGrades).toFixed(1)+'% / '+Math.min(...steadyGrades).toFixed(1)+'%')+row('总计时',elapsed(totalSeconds))+
       row('扣除暂停',elapsed(totalSeconds-pausedSeconds))+row('暂停',M.pause+' 秒')+
       row('定位 / 照片 / 视频',fmt(P.length)+' / 71 / 1')+
       '<h3>查看地图</h3><p>左键拖动平移，按住 Ctrl 加左键拖动旋转、调整俯仰角。滚轮以鼠标位置为中心缩放。点选后围绕选中点旋转，也可长按指南针四周的方向键。拖动指南针旋转，单击朝北。右侧“环绕”按当前视距转一圈，支持暂停、继续和调速，手动操作时停止。点路线或海拔剖面自动居中，拖动剖面同步移动。点其他地形查看坐标与地形海拔，双击地形或路标拉近。触屏用单指平移，双指捏合、旋转或上下滑动调整俯仰。空格播放或暂停，左右键前后移动，R 恢复全景。</p>'+
       '<h3>怎样读剖面</h3><p>顶部里程和爬升来自两步路。下方里程按定位点间的水平距离累计。金色线保留 KMZ 设备海拔，青色虚线表示地形模型，点击「地形对照」可隐藏。轨迹在三维山体上贴地显示。</p>'+
       '<p>09:39 至 10:02，部分设备海拔偏低，与模型最多相差约 269 米。小月湾附近记录最低值为 −12.44 米。坡度按前后各 40 米的记录高差估算，受设备误差影响。此图仅用于复盘，无法确认现场通行条件。</p>'+
       '<h3>地图来源</h3><p>地形采用 Copernicus DEM GLO-30，原始分辨率约 30 米，海面作零米处理。卫星图采集于 '+SATELLITE.date+'，约 10 米分辨率。周边地名取自高德地图，位置可能有偏差。只有选择「在线近景」才会向 Esri 请求视野附近的影像。</p><p>'+TERRAIN.attribution+'</p><p>'+SATELLITE.source+'</p><p>Powered by Esri · Esri, Vantor, Earthstar Geographics, and the GIS User Community.</p>';
   }
 }
 function closePanel(){
   panel.hidden=true;whichPanel='';all('[data-panel]').forEach(el=>el.classList.remove('on'));redraw();
 }
 all('[data-panel]').forEach(b=>b.onclick=()=>openPanel(b.dataset.panel));$('close').onclick=closePanel;
 let photoIndex=0;
 function showImage(k,open=false){
   photoIndex=(k+photos.length)%photos.length;
   const p=photos[photoIndex];play(false);seek(atPhoto(p),true);free();locked=true;
   map.center.copy(Mountain.ground(p.lon,p.lat));map.dist=imagery.active?320:930;map.pitch=imagery.active?1.22:.69;redraw(true);
   const clip=$('clip');
   clip.pause();clip.hidden=!p.video;$('fullImage').hidden=!!p.video;
   if(p.video){clip.poster=p.src;clip.preload='metadata';clip.src=p.video}
   else if(clip.hasAttribute('src')){clip.removeAttribute('src');clip.load()}
   $('fullImage').src=p.src;$('fullImage').alt=p.name||'沿途影像 '+two(photoIndex+1);
   $('caption').textContent=two(photoIndex+1)+' / '+photos.length+'　'+(p.name||stops.find(s=>s.photo===p)?.name||'沿途影像');
   const detail=document.createElement('small');
   detail.textContent=dateStr(p.time,true)+'　'+km(P[p.index][4])+' km　'+fmt(p.ele)+' m　'+p.lat.toFixed(5)+'° N　'+p.lon.toFixed(5)+'° E';
   $('caption').append(detail);
   if(open)$('lightbox').showModal();
 }
 $('closeImage').onclick=()=>$('lightbox').close();$('prevImage').onclick=()=>showImage(photoIndex-1);
 $('nextImage').onclick=()=>showImage(photoIndex+1);
 $('lightbox').onclick=e=>{if(e.target===$('lightbox'))$('lightbox').close()};
 $('lightbox').onclose=()=>{$('clip').pause();if(small)closePanel()};
 document.addEventListener('keydown',e=>{
   if($('analysis').open)return;
   if($('lightbox').open){
     if(e.target.tagName==='VIDEO')return;
     if(e.key==='ArrowLeft')showImage(photoIndex-1);
     if(e.key==='ArrowRight')showImage(photoIndex+1);
     return;
   }
   if(e.key==='Escape'){rotation.stop();controls.cancelTap();flight=null;closePanel();clearProbe();tip.hidden=true;redraw(true);return}
   if(/INPUT|SELECT/.test(e.target.tagName))return;
   if(e.code==='Space'&&e.target.tagName!=='BUTTON'){e.preventDefault();play(!playing)}
   if(e.key==='r'||e.key==='R')home();
   if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
     e.preventDefault();controls.cancelTap();
     focusRoute(sample(e.key==='Home'?0:e.key==='End'?D:clamp(dist+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?500:50),0,D)));
   }
 });
 // Keep the exact camera, flight and playback position behind the reading dialog.
 let readingSince=null;
 installAnalysis(stops,()=>{
   readingSince=performance.now();closePanel();
   controls.reset();rotation.cancelGesture();tip.hidden=true;
 },()=>{
   const now=performance.now();
   if(flight)flight.start+=now-readingSince;
   if(rotation.turn)rotation.turn.last=now;
   lastFrame=now;readingSince=null;
 },index=>focusStop(index),index=>showImage(index,true));
 function frame(now){
   if(readingSince!==null){requestAnimationFrame(frame);return}
   const dt=Math.min(.35,Math.max(0,(now-lastFrame)/1000));lastFrame=now;
   if(playing&&!hoverPause&&!document.hidden){
     const step=dt*Number($('rate').value)/120;
     if(progressByTime){
       clock=Math.min(P[N][3],clock+step*(P[N][3]-P[0][3]));dist=sample(clock,3).d;
     }else{dist=Math.min(D,dist+step*D);clock=sample(dist).time}
     if(progressByTime?clock>=P[N][3]:dist>=D)play(false);
     redraw(!['overview','free'].includes(mode.value));
   }
   if(!document.hidden)rotation.frame(now,dt);
   if(flight)moveFlight(now);
   if(mode.value==='orbit'&&!document.hidden)redraw(true);
   if(dirty){
     const c=current();
     if(cameraDirty){
       updateCamera(c,dt);
       if(!flight&&scrubId===null)imagery.update(mode.value==='first'?c.pos:map.center,playing);
       map.render();
       projected=origin.map((p,i)=>{
         if(mode.value==='first'&&(P[i][4]<c.d||P[i][4]>c.d+1050))return {ok:false};
         const screen=projectPoint(p);screen.d=P[i][4];return screen;
       });
       cameraDirty=false;
     }
     const rects=[];
     const reserve=node=>{
       const rect=node.getBoundingClientRect();
       rects.push({x:rect.left,y:rect.top,w:rect.width,h:rect.height});
     };
     reserve($('intro'));reserve($('tools'));all('#nav > *').forEach(reserve);
     if(imagery.active)reserve($('nearby'));
     const ymax=$('viewbar').getBoundingClientRect().top-7;
     drawPath(c,rects,ymax);drawProbe();
     if(!$('probe').hidden){
       reserve($('probe'));
       const pin=map.project(probe);
       rects.push({x:pin.x-12,y:pin.y-12,w:24,h:24});
     }
     if(!panel.hidden)reserve(panel);
     $('localLabels').hidden=imagery.active&&cleanView;
     if(!$('localLabels').hidden)nearbyPlaces.layout(rects,ymax,hitPath);
     drawPlot(c);showCurrent(c);dirty=false;$('loading').hidden=true;
   }
   requestAnimationFrame(frame);
 }
 addEventListener('resize',resize);resize();requestAnimationFrame(frame);
}
window.addEventListener('error',e=>{
  console.error(e.message);
  $('loading').textContent='地图载入失败。请确认已完整保留 assets 和 vendor 目录，并用支持 WebGL 的浏览器打开。'+(e.message||'');
  $('loading').hidden=false;
});
boot();

