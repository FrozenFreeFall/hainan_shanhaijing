'use strict';
// Pointer state is shared by the canvas and its HTML labels. A drag that starts
// over a label must still move the map and must never end as a click on it.
class MapControls {
  constructor(map,actions){
    this.map=map;
    this.actions=actions;
    this.canvas=map.canvas;
    this.surface=this.canvas.parentElement;
    this.points=new Map();
    this.pending=null;
    this.dragging=false;
    const relevant=e=>e.target===this.canvas||e.target.closest('.pin,.geoTag');
    this.surface.addEventListener('contextmenu',e=>{if(relevant(e))e.preventDefault()});
    this.surface.addEventListener('pointerdown',e=>{
      if(!relevant(e)){this.cancelTap();return}
      // Suppress browser auto-scroll and ignore all non-primary buttons
      // before capturing a pointer or interrupting the current orbit.
      e.preventDefault();
      if(e.button!==0||this.points.size>=2)return;
      this.actions.interrupt();
      const pin=e.target.closest('.pin,.geoTag');
      const orbit=e.pointerType==='mouse'&&e.ctrlKey;
      if(this.pending){
        const {x,y,timer}=this.pending;
        if(!orbit&&Math.hypot(x-e.clientX,y-e.clientY)<(e.pointerType==='touch'?24:9))clearTimeout(timer);
        else this.cancelTap();
      }
      this.canvas.focus({preventScroll:true});
      this.canvas.setPointerCapture(e.pointerId);
      this.points.set(e.pointerId,{x:e.clientX,y:e.clientY,orbit,pin});
      this.actions.hideTip();
      if(this.points.size===2){
        this.begin('multi');
        this.anchor=null;
      }
    });
    this.canvas.addEventListener('pointermove',e=>this.move(e));
    this.canvas.addEventListener('pointerleave',()=>this.actions.hideTip());
    for(const event of ['pointerup','pointercancel','lostpointercapture']){
      this.canvas.addEventListener(event,e=>this.end(e));
    }
    window.addEventListener('blur',()=>this.reset());
    this.surface.addEventListener('wheel',e=>{
      if(!relevant(e)||this.points.size)return;
      e.preventDefault();this.cancelTap();this.actions.hideTip();
      this.actions.manual('zoom');
      const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?map.h:1);
      map.zoomAt(Math.exp(Math.max(-220,Math.min(220,delta))*.0015),e.clientX,e.clientY);
      map.redraw(true);
    },{passive:false});
  }
  begin(kind){
    this.cancelTap();
    this.kind=kind;this.dragging=true;
    this.canvas.classList.add('drag');
    this.canvas.style.cursor='';
    this.actions.manual(kind);
  }
  move(e){
    const p=this.points.get(e.pointerId),m=this.map;
    if(!p){
      if(!this.points.size&&e.pointerType==='mouse'&&!e.buttons)this.actions.hover(e);
      return;
    }
    // Stop immediately if the mouse chord is broken mid-drag.
    if(e.pointerType==='mouse'&&(!(e.buttons&1)||(p.orbit&&!e.ctrlKey))){
      this.reset();return;
    }
    const dx=e.clientX-p.x,dy=e.clientY-p.y;
    if(!this.dragging){
      if(Math.hypot(dx,dy)<(e.pointerType==='touch'?7:4))return;
      this.begin(p.orbit?'orbit':'pan');
      this.anchor=p.orbit?null:m.pick(p.x,p.y);
    }
    if(this.points.size===2){
      const q=Array.from(this.points.values()).find(item=>item!==p);
      const x=p.x-q.x,y=p.y-q.y;
      const len=Math.hypot(x,y),next=Math.hypot(x+dx,y+dy);
      if(len>8&&next>8){
        m.dist=THREE.MathUtils.clamp(m.dist*len/next,105,37000);
        m.rotate(Math.atan2(x*dy-y*dx,x*(x+dx)+y*(y+dy)),0);
      }
      // Single-finger drag pans. Two-finger vertical movement tilts.
      m.rotate(0,-dy*.0025);
    }else if(this.kind==='orbit'){
      m.rotate(dx*.005,-dy*.004);
    }else if(this.kind==='afterMulti'){
      if(Math.hypot(dx,dy)<7)return;
      this.begin('pan');this.anchor=m.pick(p.x,p.y);
      if(this.anchor)m.dragAnchor(this.anchor,e.clientX,e.clientY);
    }else if(this.anchor){
      m.dragAnchor(this.anchor,e.clientX,e.clientY);
    }else{
      // When the initial pointer touches sky, translate across the current
      // view plane until the terrain is available again.
      m.shift(-dx*m.mpp(),-dy*m.mpp(),false);m.cameraAt();
    }
    p.x=e.clientX;p.y=e.clientY;
    m.redraw(true);
  }
  end(e){
    const p=this.points.get(e.pointerId);
    if(!p)return;
    this.points.delete(e.pointerId);
    if(this.points.size){
      this.kind='afterMulti';this.map.cameraAt(true);
      return;
    }
    if(this.dragging){
      if(this.kind==='pan')this.map.groundPivot();
      this.map.redraw(true);
    }else if(e.type==='pointerup'&&e.button===0&&!p.orbit){
      this.tap(e,p.pin);
    }else this.cancelTap();
    this.dragging=false;this.anchor=null;this.canvas.classList.remove('drag');
  }
  tap(e,pin){
    const x=e.clientX,y=e.clientY;
    const pending=this.pending;
    if(pending&&Math.hypot(x-pending.x,y-pending.y)<(e.pointerType==='touch'?24:9)){
      this.cancelTap();
      pending.activate(true);
      return;
    }
    this.cancelTap();
    // Resolve a point on the frame actually clicked, before playback changes it.
    const activate=this.actions.resolve(e,pin);
    if(!activate)return;
    const timer=setTimeout(()=>{this.pending=null;activate(false)},260);
    this.pending={x,y,activate,timer};
  }
  cancelTap(){
    if(this.pending)clearTimeout(this.pending.timer);
    this.pending=null;
  }
  reset(){
    this.cancelTap();
    for(const id of this.points.keys()){
      if(this.canvas.hasPointerCapture(id))this.canvas.releasePointerCapture(id);
    }
    this.points.clear();this.dragging=false;this.anchor=null;
    this.canvas.classList.remove('drag');
  }
}

// Inspection is independent of route playback. Consume one revolution from a
// fixed bearing so pause/resume, frame rate and speed changes cannot move the pivot.
class ViewRotation {
  constructor(map,begin){
    this.map=map;
    this.begin=begin;
    this.pad=document.getElementById('turnPad');
    this.north=document.getElementById('north');
    this.button=document.getElementById('spin');
    this.speed=document.getElementById('spinRate');
    this.progress=document.getElementById('spinProgress');
    this.turn=null;
    this.hold=null;
    this.dialDrag=null;
    this.button.onclick=()=>this.toggle();
    this.pad.addEventListener('contextmenu',e=>e.preventDefault());
    this.pad.addEventListener('pointerdown',e=>this.press(e));
    this.pad.addEventListener('pointermove',e=>this.drag(e));
    for(const event of ['pointerup','pointercancel','lostpointercapture']){
      this.pad.addEventListener(event,e=>this.release(e));
    }
    // Pointer activation happens on press or release. Use click only for
    // keyboard and assistive technology, never to reset north after a drag.
    this.pad.addEventListener('click',e=>{
      if(e.detail)return;
      const b=e.target.closest('button');
      if(!b)return;
      this.begin();
      if(b===this.north)this.faceNorth();
      else this.step(b.dataset.turn);
    });
    window.addEventListener('blur',()=>this.cancelGesture());
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){
        this.cancelGesture();
        if(this.turn?.running)this.toggle();
      }
    });
  }
  press(e){
    const button=e.target.closest('button');
    if(!button||e.button!==0||!e.isPrimary||this.hold||this.dialDrag)return;
    e.preventDefault();
    button.setPointerCapture(e.pointerId);
    this.begin();
    const id=e.pointerId;
    if(button===this.north){
      const b=button.getBoundingClientRect();
      const cx=b.left+b.width/2,cy=b.top+b.height/2;
      const x=e.clientX-cx,y=e.clientY-cy;
      this.dialDrag={id,cx,cy,x,y,arc:Math.hypot(x,y)>8,moved:false};
    }else{
      this.hold={id,dir:button.dataset.turn,after:performance.now()+280};
      this.step(this.hold.dir);
    }
  }
  drag(e){
    const d=this.dialDrag;
    if(!d||d.id!==e.pointerId)return;
    const x=e.clientX-d.cx,y=e.clientY-d.cy;
    if(!d.moved&&Math.hypot(x-d.x,y-d.y)<4)return;
    d.moved=true;
    // Drag the needle around its edge or swipe horizontally from the middle.
    if(d.arc&&Math.hypot(x,y)<6)d.arc=false;
    const delta=d.arc?Math.atan2(d.x*y-d.y*x,d.x*x+d.y*y):(x-d.x)*.012;
    this.map.rotate(delta,0);
    d.x=x;d.y=y;
  }
  release(e){
    if(this.hold?.id===e.pointerId)this.hold=null;
    if(this.dialDrag?.id===e.pointerId){
      if(e.type==='pointerup'&&!this.dialDrag.moved)this.faceNorth();
      this.dialDrag=null;
    }
  }
  cancelGesture(){
    this.hold=null;this.dialDrag=null;
  }
  faceNorth(){
    this.map.yaw=0;this.map.redraw(true);
  }
  step(dir,dt){
    const yaw=(dir==='right'?1:dir==='left'?-1:0)*(dt===undefined?15:dt*70);
    const pitch=(dir==='up'?1:dir==='down'?-1:0)*(dt===undefined?8:dt*38);
    this.map.rotate(yaw*Math.PI/180,pitch*Math.PI/180);
  }
  toggle(){
    if(!this.turn){
      this.begin();
      this.turn={origin:this.map.yaw,radians:0,running:false};
    }
    this.turn.running=!this.turn.running;
    this.turn.last=performance.now();
    this.updateButton();
  }
  updateButton(){
    const playing=!!this.turn?.running;
    const label=playing?'暂停':this.turn?'继续':'环绕';
    const title=playing?'暂停环绕':this.turn?'继续环绕':'自动环绕一周';
    this.button.querySelector('span').textContent=label;
    this.button.querySelector('i').innerHTML=icon(playing?'pause':this.turn?'play':'spin');
    this.button.title=title;
    this.button.setAttribute('aria-label',title);
    this.button.parentNode.classList.toggle('active',playing);
    if(!this.turn)this.progress.style.transform='scaleX(0)';
  }
  stop(){
    this.cancelGesture();
    if(!this.turn)return;
    this.turn=null;
    this.updateButton();
  }
  frame(now,dt){
    if(this.hold&&now>this.hold.after)this.step(this.hold.dir,Math.min(dt,(now-this.hold.after)/1000));
    const t=this.turn;
    if(!t?.running)return;
    const elapsed=Math.max(0,now-t.last)/1000;
    t.last=now;
    t.radians+=elapsed*Number(this.speed.value)*Math.PI/18;
    if(t.radians>=Math.PI*2){
      this.map.yaw=t.origin;
      this.stop();
    }else{
      this.map.yaw=t.origin+t.radians;
      this.progress.style.transform='scaleX('+(t.radians/(Math.PI*2))+')';
    }
    this.map.redraw(true);
  }
}
