'use strict';
// The page owns a fixed dataset in the same GPS grid as the terrain. The
// viewer never needs to send a location or a credential to AMap.
class Surroundings {
  constructor(map,select){
    this.map=map;
    this.select=select;
    this.enabled={village:true,road:true,service:true};
    this.tab='village';
    this.items=[];
    const data=JSON.parse(document.getElementById('amapContext').textContent);
    for(const [name,type,lon,lat] of data.places){
      this.add(name,type,type==='设施'?'service':'village',[Mountain.ground(lon,lat)]);
    }
    this.roads=this.buildRoads(data.roads);
    map.scene.add(this.roads);
    this.tags=document.getElementById('localLabels');
    for(const [i,item] of this.items.entries()){
      const el=document.createElement('button');
      el.className='geoTag '+item.group;
      el.dataset.place=i;
      el.title=item.name+' · '+item.type+' · 点击定位';
      el.textContent=item.name;
      el.hidden=true;
      el.onclick=e=>{if(e.detail===0&&item.anchor)this.select(item,item.anchor,false)};
      item.el=el;
      this.tags.append(el);
    }
  }
  add(name,type,group,points){
    this.items.push({name,type,group,points});
  }
  buildRoads(lines){
    // Subdivide each returned segment on the actual surface. No connector
    // is added across separate steps, disconnected roads or the hiking trail.
    const pos=[],other=[],attrs=[],indices=[],groups=new Map();
    const segment=(a,b,weight)=>{
      const i=pos.length/3;
      for(const sign of [-1,1]){
        pos.push(a.x,a.y,a.z,b.x,b.y,b.z);
        other.push(b.x,b.y,b.z,a.x,a.y,a.z);
        // The tangent reverses at B. The signed distance across the strip does not.
        attrs.push(sign,weight,sign,-sign,weight,sign);
      }
      indices.push(i,i+1,i+2,i+2,i+1,i+3);
    };
    for(const [name,path] of lines){
      if(name&&!groups.has(name))groups.set(name,[]);
      const points=groups.get(name);
      const weight=!name?0:/[乡县]道|公路/.test(name)?2:1;
      let a=Mountain.ground(...path[0]);
      if(points)points.push(a);
      for(let j=1;j<path.length;j++){
        const b=Mountain.ground(...path[j]),start=a;
        const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/6));
        for(let k=1;k<=n;k++){
          const x=start.x+(b.x-start.x)*k/n,z=start.z+(b.z-start.z)*k/n;
          const next=k===n?b:new THREE.Vector3(x,Mountain.sample(x,z),z);
          segment(a,next,weight);a=next;
          if(points)points.push(next);
        }
      }
    }
    for(const [name,points] of groups)this.add(name,'公路','road',points);
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('other',new THREE.Float32BufferAttribute(other,3));
    g.setAttribute('sideClass',new THREE.Float32BufferAttribute(attrs,3));
    g.setIndex(indices);
    // Extrude in screen pixels, then depth-test against the 3D terrain.
    const m=this.map;
    const material=new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,
      polygonOffsetFactor:-1,polygonOffsetUnits:-1,
      uniforms:{scaleY:m.unif.scaleY,res:{value:new THREE.Vector2()},distanceM:{value:1}},
      vertexShader:`
        attribute vec3 other;
        attribute vec3 sideClass;
        uniform float scaleY,distanceM;
        uniform vec2 res;
        varying float widthClass,edge,fade;
        vec4 projectRoad(vec3 p){
          p.y=p.y*scaleY+clamp(distanceM*.00035,.30,2.);
          return projectionMatrix*viewMatrix*vec4(p,1.);
        }
        void main(){
          vec4 a=projectRoad(position),b=projectRoad(other);
          if(min(a.w,b.w)<1.){gl_Position=vec4(2.,2.,2.,1.);return;}
          vec2 d=(b.xy/b.w-a.xy/a.w)*res;
          d/=max(length(d),.001);
          widthClass=sideClass.y;
          edge=sideClass.z;
          float close=1.-smoothstep(500.,8500.,distanceM);
          float halfWidth=.79+.29*widthClass+close*1.23;
          a.xy+=(vec2(-d.y,d.x)*sideClass.x*halfWidth-d*.45)*2.*a.w/res;
          fade=1.-smoothstep(max(800.,distanceM*1.20),max(1900.,distanceM*1.83),a.w);
          gl_Position=a;
        }`,
      fragmentShader:`
        varying float widthClass,edge,fade;
        void main(){
          float amount=1.-smoothstep(.64,1.,abs(edge));
          vec3 inside=mix(vec3(.66,.78,.79),vec3(.80,.94,1.),widthClass*.5);
          vec3 color=mix(vec3(.07,.20,.27),inside,1.-smoothstep(.44,.79,abs(edge)));
          gl_FragColor=vec4(color,amount*fade*(.57+.14*widthClass));
        }`
    });
    material.forceSinglePass=true;
    const mesh=new THREE.Mesh(g,material);
    mesh.frustumCulled=false;
    mesh.onBeforeRender=()=>{
      material.uniforms.res.value.set(m.w,m.h);
      material.uniforms.distanceM.value=m.dist;
    };
    return mesh;
  }
  toggle(group,on){
    this.enabled[group]=on;
    this.roads.visible=this.enabled.road;
    this.map.redraw(true);
  }
  // Stationary POIs and road text share a collision budget. Give all route
  // markers, the selected point, and the controls priority over context labels.
  layout(rects,ymax,track){
    const m=this.map,compact=m.w<=690||m.h<510;
    const limit=compact?4:10;
    const avoid=rects.slice();
    const eye=m.camera.position,limitSq=Math.max(1900,m.dist*1.8)**2;
    const route=track.filter(t=>t.ok&&t.x>=0&&t.x<=m.w&&t.y>=0&&t.y<ymax);
    let count=0;
    const items=this.items;
    const score=item=>item.type==='乡镇'?0:item.group==='road'?1:
      item.name.endsWith('村')||item.name==='也裕'?2:item.group==='service'?4:3;
    if(!this.order)this.order=items.slice().sort((a,b)=>score(a)-score(b));
    for(const item of this.order){
      const {el,group,points}=item;
      let best=null;
      if(this.enabled[group]&&count<limit&&(group!=='service'||m.dist<=3800)){
        const road=group==='road';
        const stride=road?Math.max(1,Math.floor(m.mpp()*3)):1;
        const width=(compact?10:12)*item.name.length+(road?14:23),height=compact?17:21;
        for(let j=0;j<points.length;j+=stride){
          const point=points[j];
          if((eye.x-point.x)**2+(eye.z-point.z)**2>limitSq)continue;
          const p=m.project(point);
          if(!p.ok||p.x<5||p.x>m.w-5||p.y<10||p.y>ymax+3)continue;
          const dx=p.x-m.w/2,dy=p.y-m.h*.48;
          const dist=dx*dx+dy*dy;
          if(best&&dist>best.dist)continue;
          const x=Math.round(p.x-width/2),y=Math.round(p.y-(road?height/2:height+5));
          if(x<4||y<4||x+width>m.w-4||y+height>ymax)continue;
          if(avoid.some(b=>x+width+5>b.x&&x<b.x+b.w+5&&y+height+5>b.y&&y<b.y+b.h+5))continue;
          if(route.some(t=>t.x>x-4&&t.x<x+width+4&&t.y>y-4&&t.y<y+height+4))continue;
          if(!m.inSight(point,3))continue;
          best={x,y,w:width,h:height,point,dist};
        }
      }
      if(!best){el.hidden=true;continue}
      item.anchor=best.point;
      el.style.left=best.x+'px';el.style.top=best.y+'px';
      el.style.width=best.w+'px';el.style.height=best.h+'px';el.hidden=false;
      avoid.push(best);count++;
    }
  }
  panel(box,origin,description){
    box.innerHTML='<div class="aroundIntro">高德地图 · 离线标注</div>'+
      '<p class="aroundInfo"></p><div class="aroundChecks"></div>'+
      '<div class="aroundTabs"></div><div class="aroundItems"></div>';
    box.querySelector('.aroundInfo').textContent='按到'+description+'的直线距离排序，点击可定位。公路距离按已收录的最近路段估算。';
    const categories={village:'村镇',road:'公路',service:'设施'};
    const tabs=box.querySelector('.aroundTabs'),list=box.querySelector('.aroundItems');
    const draw=()=>{
      for(const b of tabs.children)b.setAttribute('aria-pressed',String(this.tab===b.dataset.group));
      const rows=[];
      for(const item of this.items.filter(item=>item.group===this.tab)){
        let d=Infinity,point;
        for(const v of item.points){
          const distance=Math.hypot(v.x-origin.x,v.z-origin.z);
          if(distance<d){d=distance;point=v}
        }
        rows.push({item,d,point});
      }
      list.replaceChildren();
      for(const {item,d,point} of rows.sort((a,b)=>a.d-b.d)){
        const button=document.createElement('button');
        button.innerHTML='<span></span><small></small><i>›</i>';
        button.firstChild.textContent=item.name;
        button.querySelector('small').textContent=d<1000?Math.round(d)+' m':(d/1000).toFixed(2)+' km';
        button.onclick=()=>{
          this.toggle(item.group,true);
          this.select(item,point,false);
        };
        list.append(button);
      }
    };
    for(const [key,label] of Object.entries(categories)){
      const check=document.createElement('input');
      check.type='checkbox';check.id=key+'Check';check.checked=this.enabled[key];
      check.onchange=()=>this.toggle(key,check.checked);
      const field=document.createElement('label');
      field.append(check,document.createTextNode('显示'+label));
      box.querySelector('.aroundChecks').append(field);
      const tab=document.createElement('button');
      tab.dataset.group=key;tab.textContent=label+' '+this.items.filter(x=>x.group===key).length;
      tab.onclick=()=>{this.tab=key;draw()};
      tabs.append(tab);
    }
    draw();
  }
}
