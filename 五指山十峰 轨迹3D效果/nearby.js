'use strict';
// An ephemeral texture for the current close-up. No offline export or background prefetch.
class NearbyImagery {
  constructor(map, notify) {
    this.map=map;
    this.notify=notify;
    this.active=false;
    this.key='';
    this.refresh=()=>{if(this.active)this.retry()};
    window.addEventListener('online',this.refresh);
    this.texture=null;
  }
  static region(x,z,distance){
    const level=Math.min(18,Math.max(15,Math.floor(18+Math.log2(415/distance))));
    const n=2**level;
    const lon=109.718+x/105350,lat=18.9055-z/110690;
    const column=Math.round(n*(lon+180)/360)-2;
    const row=Math.round(n*(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2)-2;
    const toLon=i=>360*i/n-180;
    const toLat=j=>Math.atan(Math.sinh(Math.PI*(1-2*j/n)))*180/Math.PI;
    // Convert in double precision; interpolating within just four tiles avoids
    // loss of precision from large absolute Web Mercator coordinates in GLSL.
    const left=Mountain.east(toLon(column)), right=Mountain.east(toLon(column+4));
    const top=Mountain.south(toLat(row)),bottom=Mountain.south(toLat(row+4));
    return {key:[level,column,row].join('/'),level,column,row,left,top,right,bottom};
  }
  cancel(){
    clearTimeout(this.timer);
    this.controller?.abort();
    this.controller=null;
  }
  clear(){
    this.cancel();this.key='';
    this.map.unif.closeReady.value=0;
    this.map.unif.closeImage.value=null;
    this.texture?.dispose();this.texture=null;this.patch=null;
  }
  retry(){
    this.cancel();this.key='';
    this.map.redraw(true);
  }
  update(anchor,moving){
    if(!this.active)return;
    if(moving||this.map.dist>2900){
      if(this.key)this.clear();
      this.notify(moving?'暂停回放后载入近景':'放大后查看在线影像',false);
      return;
    }
    const g=NearbyImagery.region(anchor.x,anchor.z,this.map.dist);
    if(g.key===this.key)return;
    this.cancel();this.key=g.key;
    if(!navigator.onLine){
      this.notify('无网络，显示离线卫星图',true);
      this.map.unif.closeReady.value=0;return;
    }
    this.map.unif.closeReady.value=0;
    this.notify('正在载入近景…',false);
    this.timer=setTimeout(()=>this.load(g),280);
  }
  async load(g){
    const ctrl=this.controller=new AbortController();
    const signal=ctrl.signal;
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=1024;
    const ctx=canvas.getContext('2d');
    const old=this.patch;
    const jobs=[],covered=new Set();
    for(let j=0;j<4;j++)for(let i=0;i<4;i++){
      const col=g.column+i,row=g.row+j,id=[g.level,row,col].join('/');
      if(old?.covered.has(id)){
        ctx.drawImage(old.canvas,(col-old.g.column)*256,(row-old.g.row)*256,256,256,i*256,j*256,256,256);
        covered.add(id);
      }else jobs.push({id,i,j,priority:Math.hypot(i-1.5,j-1.5)});
    }
    jobs.sort((a,b)=>a.priority-b.priority);
    const bind=()=>{
      if(this.patch?.canvas!==canvas){
        this.texture?.dispose();
        this.texture=new THREE.CanvasTexture(canvas);
        this.texture.anisotropy=Math.min(8,this.map.renderer.capabilities.getMaxAnisotropy());
        this.map.unif.closeImage.value=this.texture;
        this.map.unif.closeBounds.value.set(g.left,g.top,1/(g.right-g.left),1/(g.bottom-g.top));
        this.patch={g,canvas,covered};
      }
      this.map.unif.closeReady.value=1;
      this.texture.needsUpdate=true;
      this.map.redraw(true);
    };
    if(covered.size)bind();
    const worker=async()=>{
      while(!signal.aborted&&jobs.length){
        const job=jobs.shift();
        let image;
        const request=new AbortController();
        const stop=()=>request.abort();
        signal.addEventListener('abort',stop,{once:true});
        const timer=setTimeout(stop,24000);
        try{
          const response=await fetch('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/'+job.id,
            {mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',signal:request.signal});
          if(!response.ok||response.headers.get('blank-tile')==='true')continue;
          image=await createImageBitmap(await response.blob());
          if(signal.aborted||image.width!==256||image.height!==256)continue;
          ctx.drawImage(image,job.i*256,job.j*256);
          covered.add(job.id);bind();
          this.notify('在线影像 '+covered.size+' / 16',false);
        }catch{
          // A missing block stays transparent, exposing the local Sentinel image.
        }finally{
          image?.close();clearTimeout(timer);signal.removeEventListener('abort',stop);
        }
      }
    };
    await Promise.all(Array.from({length:5},worker));
    if(signal.aborted)return;
    if(!covered.size){this.map.unif.closeReady.value=0;this.map.redraw(true)}
    this.notify(covered.size===16?'在线近景 · 已载入':covered.size?'部分区域显示离线图':'在线影像不可用，显示离线图',covered.size!==16);
  }
}
