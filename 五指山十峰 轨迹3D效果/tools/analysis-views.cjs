'use strict';
// Regenerate the three illustrations directly from the viewer's local terrain
// and GPS record. No external tiles, camera presets or screenshots are required.
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const root=path.join(__dirname,'..');
const target=path.join(root,'assets','analysis');
const edge='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

function renderPlate(name){
  const m=window.plateMap,P=TRACK.points,last=P.length-1;
  const ix=n=>TRACK.photos[n-1].index;
  const nine=ix(24),ten=ix(28);
  let saddle=nine;
  for(let i=nine;i<=ten;i++)if(P[i][2]<P[saddle][2])saddle=i;
  // All labels reference a matching GPX sample. The first two names are estimates.
  const layouts={
    overview:{
      from:0,to:last,yaw:.17,pitch:.66,box:[118,150,1730,534],
      labels:[
        [0,'水满园酒店',20,-78,'start'],[651,'一峰？',-69,-60],[723,'二峰？',16,-118],
        [ix(9),'三峰',-15,73],[ix(12),'四峰',-51,-68],[ix(14),'五峰',-16,96],
        [ix(16),'六峰',48,-118],[ix(17),'七峰',95,56],[ix(22),'八峰',77,59],
        [nine,'九峰',-60,-83],[ten,'十峰',15,-75],[last,'什连',21,-113,'end']
      ]
    },
    ridge:{
      from:nine,to:ten,yaw:.33,pitch:.49,box:[136,180,1295,646],
      labels:[[nine,'九峰',4,-115],[saddle,'段内最低记录',-54,123,'point'],[ten,'十峰',-105,-110]]
    },
    descent:{
      from:ten,to:last,yaw:-.42,pitch:.56,box:[132,158,1308,658],
      labels:[[ten,'十峰',40,-96],[ix(32),'石洞照片点',95,-114,'point'],[last,'什连',-12,90,'end']]
    }
  };
  const {from,to,yaw,pitch,box:[x0,y0,x1,y1],labels}=layouts[name];
  const wide=name==='overview',w=wide?1848:1440,h=wide?660:810;
  const ground=pair=>Mountain.ground(pair[0],pair[1]);
  const path=P.slice(from,to+1).map(ground);
  const center=new THREE.Box3().setFromPoints(path).getCenter(new THREE.Vector3());
  m.resize(w,h);
  m.yaw=yaw;m.pitch=pitch;m.center.copy(center);
  m.dist=Math.max(900,path[0].distanceTo(path.at(-1))*1.3);
  m.exag=1.45;
  m.unif.style.value=0;
  // Frame the selected section only. Suppress unrelated POI and driving layers.
  for(const mesh of m.scene.children)mesh.visible=!!mesh.geometry.getAttribute('sun');
  const bounds=()=>{
    const q=path.map(p=>m.project(p));
    const X=q.map(p=>p.x),Y=q.map(p=>p.y);
    return [Math.min(...X),Math.min(...Y),Math.max(...X),Math.max(...Y)];
  };
  for(let i=0;i<14;i++){
    m.cameraAt();
    const [l,t,r,b]=bounds(),k=m.mpp();
    m.shift((l+r-x0-x1)*.5*k,(t+b-y0-y1)*.5*k,false);
    m.dist*=Math.max(.65,Math.min(1.35,Math.max((r-l)/(x1-x0),(b-t)/(y1-y0))));
  }
  m.cameraAt();m.render();
  const plate=document.createElement('canvas');
  plate.width=w;plate.height=h;
  const g=plate.getContext('2d',{alpha:false});
  g.drawImage(m.canvas,0,0,w,h);
  const tint=g.createLinearGradient(0,0,0,h);
  tint.addColorStop(0,'#071c2670');tint.addColorStop(.35,'#071c2600');
  tint.addColorStop(.7,'#071c2600');tint.addColorStop(1,'#06191fe6');
  g.fillStyle=tint;g.fillRect(0,0,w,h);
  const font=(px,bold=600)=>bold+' '+px+'px "Segoe UI","Microsoft YaHei UI","Microsoft YaHei",sans-serif';
  const text=(label,x,y,size,color,weight=600,align='center')=>{
    g.font=font(size,weight);g.textAlign=align;g.textBaseline='middle';
    g.fillStyle=color;g.fillText(label,x,y);
  };
  function stroke(points,color,width,dashes=[]){
    g.beginPath();
    points.forEach((p,i)=>g[i?'lineTo':'moveTo'](p.x,p.y));
    g.strokeStyle=color;g.lineWidth=width;g.setLineDash(dashes);g.stroke();g.setLineDash([]);
  }
  function dot(p,r,color){
    g.beginPath();g.arc(p.x,p.y,r,0,2*Math.PI);g.fillStyle=color;g.fill();
  }
  function box(x,y,w,h){
    g.fillStyle='#0c232bee';g.strokeStyle='#d4fff145';g.lineWidth=1.5;
    g.beginPath();g.roundRect(x,y,w,h,11);g.fill();g.stroke();
  }
  g.lineJoin='round';g.lineCap='round';
  const point=i=>m.project(path[i-from],1);
  const gold='#ffcf62',white='#fcfff9',mint='#93e6ce';
  let line=[point(from)];
  const arrows=[];
  let space=104,gapCount=0;
  for(let i=from;i<to;i++){
    const p=point(i),q=point(i+1),a=P[i],b=P[i+1];
    if(TRACK.gaps.includes(i)){
      if(line.length>1){stroke(line,'#04171b99',10);stroke(line,gold,5.5)}
      stroke([p,q],'#0b1d20b3',8);stroke([p,q],'#fff3d9',5,[6,8]);
      line=[q];gapCount++;continue;
    }
    // Interpolate the surface for visual draping only. No source readings are added.
    const samples=Math.ceil((b[4]-a[4])/7);
    for(let s=1;s<samples;s++){
      const t=s/samples;
      line.push(m.project(ground([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]),1));
    }
    line.push(q);
    space-=Math.hypot(q.x-p.x,q.y-p.y);
    if(space<=0&&labels.every(([j])=>Math.abs(P[j][4]-a[4])>(wide?270:65))){
      const p0=point(Math.max(from,i-2)),p1=point(Math.min(to,i+2));
      if(Math.hypot(p1.x-p0.x,p1.y-p0.y)>3){
        arrows.push([p,Math.atan2(p1.y-p0.y,p1.x-p0.x)]);space=wide?202:180;
      }
    }
  }
  if(line.length>1){stroke(line,'#04171b99',10);stroke(line,gold,5.5)}
  arrows.forEach(([p,a])=>{
    g.save();g.translate(p.x,p.y);g.rotate(a);
    const points=[{x:-7,y:-7},{x:3,y:0},{x:-7,y:7}];
    stroke(points,'#785524',6);stroke(points,white,3.5);g.restore();
  });
  const rects=[];
  for(const [i,label,dx,dy,kind] of labels){
    const p=point(i),x=Math.round(p.x+dx),y=Math.round(p.y+dy);
    const isEnd=kind==='end'||kind==='start';
    const title=(kind==='start'?'起点  ':kind==='end'?'终点  ':'')+label;
    const body=(P[i][4]/1000).toFixed(2)+' km   ·   '+Math.round(P[i][2]).toLocaleString('en-US')+' m';
    const size=wide?24:30,col=kind==='start'||kind==='point'?mint:gold;
    g.font=font(size);const titleWidth=g.measureText(title).width;
    g.font=font(22,500);const bodyWidth=wide?0:g.measureText(body).width;
    const bw=Math.ceil(Math.max(titleWidth,bodyWidth))+34,bh=wide?44:86;
    const bx=x-bw/2,by=y-bh/2;
    if(bx<4||by<4||bx+bw>w-4||by+bh>h-4)throw new Error('Outside image: '+title);
    for(const b of rects)if(bx<b.x+b.w&&bx+bw>b.x&&by<b.y+b.h&&by+bh>b.y)console.warn('Overlap',title,b.label);
    rects.push({x:bx,y:by,w:bw,h:bh,label});
    const tip={x,y:y-Math.sign(dy)*bh/2};
    stroke([p,tip],'#0620299c',4.5);stroke([p,tip],'#d6ece8bf',1.8);
    dot(p,wide?9:11,'#09232c');dot(p,wide?6.2:8,white);dot(p,wide?4.5:5.5,col);
    box(bx,by,bw,bh);
    text(title,x,y+(wide?0:-17),size,isEnd||!wide?col:white);
    if(!wide)text(body,x,y+19,22,'#e4f0ee',500);
  }
  // North vector from the camera's horizontal forward axis.
  g.save();g.translate(w-64,64);g.rotate(Math.atan2(Math.sin(yaw),Math.cos(yaw)*Math.sin(pitch)));
  dot({x:0,y:0},36,'#081d24bd');
  text('N',0,-17,16,white,700);
  g.fillStyle=gold;g.beginPath();g.moveTo(0,-7);g.lineTo(10,19);g.lineTo(0,12);g.lineTo(-10,19);g.fill();
  g.restore();
  let x=30;
  stroke([{x,y:h-33},{x:x+46,y:h-33}],gold,5);
  text('实测轨迹',x+59,h-33,20,white,500,'left');x+=168;
  if(gapCount){
    stroke([{x,y:h-33},{x:x+46,y:h-33}],white,4,[6,8]);
    text('采样间隔超过 100 m',x+59,h-33,20,white,500,'left');x+=255;
  }
  if(wide)text('？ 峰号推测',x,h-33,20,white,500,'left');
  text('地形高度 ×1.45    ·    '+TERRAIN.source,w-30,h-33,18,'#d6e4e3',500,'right');
  return {url:plate.toDataURL('image/jpeg',.94),bounds:bounds().map(Math.round),gaps:gapCount,from,to};
}

async function run(){
  const browser=await chromium.launch({
    executablePath:process.env.BROWSER_PATH||(fs.existsSync(edge)?edge:undefined),
    args:['--enable-unsafe-swiftshader']
  });
  try{
    fs.mkdirSync(target,{recursive:true});
    const p=await browser.newPage({offline:true,viewport:{width:1280,height:720}});
    p.on('pageerror',e=>console.error(e.message));
    p.on('console',msg=>{if(msg.text().startsWith('Overlap'))console.warn(msg.text())});
    await p.goto(pathToFileURL(path.join(root,'index.html')).href);
    await p.locator('#loading').waitFor({state:'hidden',timeout:18000});
    await p.evaluate(()=>{
      const render=Mountain.prototype.render;
      Mountain.prototype.render=function(){
        window.plateMap=this;
        Mountain.prototype.render=render;
        return render.call(this);
      };
    });
    await p.locator('#home').click();
    await p.waitForFunction(()=>window.plateMap?.unif.ready.value===1);
    await p.evaluate(()=>document.fonts.ready);
    for(const name of ['overview','ridge','descent']){
      const {url,...info}=await p.evaluate(renderPlate,name);
      fs.writeFileSync(path.join(target,name+'.jpg'),Buffer.from(url.split(',')[1],'base64'));
      console.log(name,info);
    }
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});