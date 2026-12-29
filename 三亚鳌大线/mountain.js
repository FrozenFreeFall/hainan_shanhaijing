/* Local WGS84 tangent plane, +X east, +Y up and -Z north. All positions in metres. */
'use strict';
class Mountain {
  constructor(canvas, redraw) {
    this.canvas=canvas;
    this.redraw=redraw;
    const T=THREE;
    this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
    this.renderer.setClearColor(0x68858a);
    this.scene=new T.Scene();
    this.camera=new T.PerspectiveCamera(38,1,1,95000);
    this.center=new T.Vector3(0,180,0);
    this.exag=1.55;this.yaw=.22;this.pitch=.67;this.dist=15000;
    this.unif={
      scaleY:{value:this.exag}, style:{value:0}, satellite:{value:null}, ready:{value:0},
      closeImage:{value:null},closeReady:{value:0},closeBounds:{value:new T.Vector4()},
      outerRect:{value:new T.Vector4(Mountain.east(OUTER.west),Mountain.south(OUTER.north),Mountain.east(OUTER.east),Mountain.south(OUTER.south))},
      fogFar:{value:17000}, fogNear:{value:12000}
    };
    this.surfaces=[];
    this.grid(TERRAIN,false);
    if(window.OUTER) this.grid(OUTER,true);
    if(window.SATELLITE) new T.TextureLoader().load(SATELLITE.url,t=>{
      t.anisotropy=Math.min(4,this.renderer.capabilities.getMaxAnisotropy());
      this.unif.satellite.value=t;this.unif.ready.value=1;redraw();
    });
  }
  static east(lon){return (lon-109.170)*105720}
  static south(lat){return (18.309-lat)*110684}
  static lon(x){return x/105720+109.170}
  static lat(z){return 18.309-z/110684}
  static sample(x,z,g=TERRAIN) {
    const col=(Mountain.lon(x)-g.west)/(g.east-g.west)*(g.cols-1);
    const row=(g.north-Mountain.lat(z))/(g.north-g.south)*(g.rows-1);
    if(g===TERRAIN && window.OUTER && (col<0||row<0||col>g.cols-1||row>g.rows-1))return Mountain.sample(x,z,OUTER);
    const a=Math.max(0,Math.min(g.cols-1.00001,col)),b=Math.max(0,Math.min(g.rows-1.00001,row));
    const i=Math.floor(a),j=Math.floor(b),u=a-i,v=b-j,k=j*g.cols+i,H=g.heights;
    // Follow the same triangle diagonal as the mesh, even at close range.
    return u+v<=1 ? H[k]*(1-u-v)+H[k+1]*u+H[k+g.cols]*v
      : H[k+g.cols+1]*(u+v-1)+H[k+1]*(1-v)+H[k+g.cols]*(1-u);
  }
  static ground(lon,lat) {
    const x=Mountain.east(lon),z=Mountain.south(lat);
    return new THREE.Vector3(x,Mountain.sample(x,z),z);
  }
  grid(g,far) {
    const T=THREE, {cols:w,rows:h,heights:H}=g;
    const geo=new T.BufferGeometry(),pos=new Float32Array(w*h*3),uv=new Float32Array(w*h*2);
    const shade=new Float32Array(w*h),idx=[],cells=new Uint8Array(w*h);
    const x0=Mountain.east(g.west),x1=Mountain.east(g.east),z0=Mountain.south(g.north),z1=Mountain.south(g.south);
    const dx=(x1-x0)/(w-1),dz=(z1-z0)/(h-1);
    // Share the actual vertices with pointer picking, including the seam and outer ring.
    this.surfaces.push({pos,cells,w,h,x0,x1,z0,z1,dx,dz});
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const k=j*w+i,x=x0+i*dx,z=z0+j*dz;
      const edge=Math.min(i*dx,(w-i-1)*dx,j*dz,(h-1-j)*dz);
      const u=(Mountain.lon(x)-TERRAIN.west)/(TERRAIN.east-TERRAIN.west);
      const v=(Mountain.lat(z)-TERRAIN.south)/(TERRAIN.north-TERRAIN.south);
      let alt=H[k];
      // Blend the outermost 500 m onto the coarser mesh and tuck the join under it.
      if(!far && window.OUTER && edge<500){
        alt+=(Mountain.sample(x,z,OUTER)-alt)*(1-edge/500)-Math.max(0,1-edge/80)*80;
      }
      if(far&&u>0&&u<1&&v>0&&v<1)alt=Math.max(0,alt-4);
      pos[3*k]=x;pos[3*k+1]=alt;pos[3*k+2]=z;
      uv[k*2]=u;uv[k*2+1]=v;
      if(i<w-1&&j<h-1){
        if(!far||u<.04||u>.95||v<.05||v>.94){
          cells[k]=1;
          idx.push(k,k+w,k+1,k+1,k+w,k+w+1);
        }
      }
      // Local horizon angle along the lighting direction gives the ridges cast shadows.
      let slope=0;
      for(let s=1;s<=80;s+=s<9?1:s<22?2:5){
        const b=j-Math.round(s*.62);
        if(i<s||b<0) break;
        slope=Math.max(slope,(H[b*w+i-s]-H[k])/(dx*s*1.175));
      }
      shade[k]=1-Math.min(1,Math.max(0,(slope-.38)*2.2));
    }
    geo.setAttribute('position',new T.BufferAttribute(pos,3));
    geo.setAttribute('uv',new T.BufferAttribute(uv,2));
    geo.setAttribute('sun',new T.BufferAttribute(shade,1));
    geo.setIndex(idx);geo.computeVertexNormals();
    const mat=new T.ShaderMaterial({
      uniforms:this.unif,side:T.DoubleSide,
      vertexShader:`
      uniform float scaleY;
      attribute float sun;
      varying vec3 n,p; varying vec2 st; varying float sh;
      void main(){
        n=normalize(vec3(normal.x,normal.y/scaleY,normal.z));
        p=position;st=uv;sh=sun;
        gl_Position=projectionMatrix*viewMatrix*vec4(p.x,p.y*scaleY,p.z,1.);
      }`,
      fragmentShader:`
      uniform sampler2D satellite,closeImage;
      uniform vec4 closeBounds,outerRect;
      uniform float closeReady;
      uniform float style,scaleY,ready,fogNear,fogFar;
      varying vec2 st;varying vec3 n,p;varying float sh;
      void main(){
        vec3 N=normalize(n);
        float h=smoothstep(0.,465.,p.y);
        float edge=min(min(st.x,1.-st.x),min(st.y,1.-st.y));
        float has=ready*smoothstep(.002,.055,edge);
        vec3 tex=texture2D(satellite,clamp(st,0.,1.)).rgb;
        float lit=max(0.,dot(N,normalize(vec3(-.88,.64,-.55))))*(.31+.69*sh);
        float ambient=.56+.44*max(0.,N.y);
        float detail=clamp((dot(tex,vec3(.26,.56,.18))-.12)*2.35,-.23,.40)*has;
        vec3 dark=mix(vec3(.047,.151,.172),vec3(.11,.255,.236),h);
        vec3 green=mix(vec3(.175,.357,.298),vec3(.472,.595,.37),h);
        vec3 high=mix(green,vec3(.82,.79,.55),smoothstep(.78,1.,h)*.67);
        vec3 col=mix(dark,high,lit)*ambient*(1.+detail);
        col+=.055*pow(lit,3.);
        // GLO-30 flattens the open sea to zero. Use the true-colour
        // image for subtle nearshore colour variation and surf detail.
        float sea=1.-smoothstep(.08,2.3,p.y);
        vec3 ocean=mix(vec3(.035,.185,.235),vec3(.035,.366,.402),
          clamp((tex.g-.11)*3.85,0.,1.)*has);
        ocean+=vec3(.4,.46,.42)*smoothstep(.33,.94,tex.r)*has;
        if(style>.5 && style<1.5){
          vec3 sat=pow(tex,vec3(.73)) * vec3(1.12,1.14,1.22);
          sat=sat*(.76+.50*lit)+vec3(.018,.037,.052);
          col=mix(mix(col,ocean,sea),sat,has);
          if(closeReady>.5){
            vec2 tile=(p.xz-closeBounds.xy)*closeBounds.zw;
            float margin=min(min(tile.x,1.-tile.x),min(tile.y,1.-tile.y));
            vec4 fine=texture2D(closeImage,vec2(tile.x,1.-tile.y));
            // Leave the high-resolution colours intact except for mild shadow recovery.
            // Subtle local contrast at native sampling, without synthetic tree or building detail.
            vec2 stepUV=vec2(1./1024.,0.);
            tile.y=1.-tile.y;
            vec3 around=.25*(texture2D(closeImage,tile+stepUV).rgb+texture2D(closeImage,tile-stepUV).rgb
                             +texture2D(closeImage,tile+stepUV.yx).rgb+texture2D(closeImage,tile-stepUV.yx).rgb);
            vec3 enhanced=clamp(fine.rgb+.42*clamp(fine.rgb-around,-.08,.08),0.,1.);
            vec3 real=pow(enhanced,vec3(.79))*(.955+.08*lit);
            col=mix(col,real,smoothstep(.0,.045,margin)*smoothstep(.60,.99,fine.a));
          }
        }else if(style>1.5){
          col=mix(col,vec3(.06,.18,.20),.32);
          float level=p.y/25.;
          float w=max(fwidth(level),.001);
          float line=1.-smoothstep(0.,w*.95,abs(fract(level+.5)-.5));
          float big=1.-smoothstep(0.,w*.34,abs(fract(level*.25+.5)-.5));
          col=mix(col,vec3(.96,.92,.70),.40*line*(1.-smoothstep(.42,1.,w))+.45*big*(1.-smoothstep(1.4,3.,w)));
        }
        if(style<.5 || style>1.5)col=mix(col,ocean,sea);
        float d=length(cameraPosition-vec3(p.x,p.y*scaleY,p.z));
        float f=smoothstep(fogNear,fogFar,d);
        vec2 marginOuter=min(p.xz-outerRect.xy,outerRect.zw-p.xz);
        float fade=min(marginOuter.x,marginOuter.y)/2600.;
        f=max(f,1.-smoothstep(0.,1.,fade));
        col=mix(col,vec3(.408,.522,.541),f);
        gl_FragColor=vec4(col,1.);
      }`
    });
    const mesh=new T.Mesh(geo,mat);
    mesh.frustumCulled=false;this.scene.add(mesh);
  }
  resize(w,h){
    this.w=w;this.h=h;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.65));this.renderer.setSize(w,h,false);
    this.camera.aspect=w/h;
    this.defaultFov=THREE.MathUtils.radToDeg(2*Math.atan(Math.min(.52,.52/this.camera.aspect)));
    this.camera.fov=this.defaultFov;
    this.camera.updateProjectionMatrix();
  }
  setFov(first){
    const degrees=first?Math.min(82,Math.max(60,this.defaultFov)):this.defaultFov;
    if(this.camera.fov!==degrees){this.camera.fov=degrees;this.camera.updateProjectionMatrix()}
  }
  // Test line of sight along the top of the DEM, in 8–15 m increments.
  inSight(pt,lift=2) {
    const eye=this.camera.position,dx=pt.x-eye.x,dz=pt.z-eye.z,dy=pt.y*this.exag+lift-eye.y;
    const steps=Math.min(180,Math.ceil(Math.hypot(dx,dz)/8));
    for(let j=1;j<steps;j++){
      const t=j/steps;
      if(Mountain.sample(eye.x+dx*t,eye.z+dz*t)*this.exag>eye.y+dy*t+.35)return false;
    }
    return true;
  }
  // Cast through the visible height field in unexaggerated coordinates. Traverse
  // only cells crossed by the ray, in depth order, instead of testing every face.
  pick(x,y){
    const T=THREE,ray=new T.Raycaster();
    ray.setFromCamera({x:x/this.w*2-1,y:1-y/this.h*2},this.camera);
    const {origin:o,direction:v}=ray.ray;
    o.y/=this.exag;v.y/=this.exag;v.normalize();
    const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),hit=new T.Vector3();
    let best=null,limit=this.camera.far;
    for(const {w,h,pos,cells,x0,x1,z0,z1,dx,dz} of this.surfaces){
      let near=0,far=limit;
      for(const [s,d,lo,hi] of [[o.x,v.x,x0,x1],[o.z,v.z,z0,z1],[o.y,v.y,-100,3000]]){
        if(Math.abs(d)<1e-12){if(s<lo||s>hi)far=-1;continue}
        const u=(lo-s)/d,t=(hi-s)/d;
        near=Math.max(near,Math.min(u,t));far=Math.min(far,Math.max(u,t));
      }
      if(near>far)continue;
      let i=Math.max(0,Math.min(w-2,Math.floor((o.x+v.x*near-x0)/dx)));
      let j=Math.max(0,Math.min(h-2,Math.floor((o.z+v.z*near-z0)/dz)));
      const sx=Math.sign(v.x),sz=Math.sign(v.z);
      const tx=Math.abs(dx/v.x),tz=Math.abs(dz/v.z);
      let nextX=sx?(x0+(i+(sx>0?1:0))*dx-o.x)/v.x:Infinity;
      let nextZ=sz?(z0+(j+(sz>0?1:0))*dz-o.z)/v.z:Infinity;
      while(i>=0&&j>=0&&i<w-1&&j<h-1&&near<=far){
        const k=j*w+i;
        if(cells[k]){
          b.fromArray(pos,3*(k+w));c.fromArray(pos,3*(k+1));
          if(ray.ray.intersectTriangle(a.fromArray(pos,3*k),b,c,false,hit)||
             ray.ray.intersectTriangle(c,b,a.fromArray(pos,3*(k+w+1)),false,hit)){
            const t=hit.distanceTo(o);
            if(t<limit){best=hit.clone();limit=t}
            break;
          }
        }
        if(nextX<nextZ){near=nextX;nextX+=tx;i+=sx}
        else{near=nextZ;nextZ+=tz;j+=sz}
      }
    }
    return best;
  }
  // Translate the orbit centre in the plane through the grabbed surface point.
  // The anchor follows the pointer even on steep slopes and oblique views.
  dragAnchor(anchor,x,y){
    const v=anchor.clone();v.y*=this.exag;
    const s=v.clone().project(this.camera);
    s.set(x/this.w*2-1,1-y/this.h*2,s.z).unproject(this.camera);
    v.sub(s);v.y/=this.exag;this.center.add(v);
    this.boundCenter();this.cameraAt();
  }
  boundCenter(){
    const g=this.surfaces[this.surfaces.length-1];
    this.center.x=THREE.MathUtils.clamp(this.center.x,g.x0+40,g.x1-40);
    this.center.z=THREE.MathUtils.clamp(this.center.z,g.z0+40,g.z1-40);
    this.center.y=THREE.MathUtils.clamp(this.center.y,-100,3000);
  }
  // Put the pivot back on visible ground without changing the camera pose.
  groundPivot(){
    const p=this.pick(this.w/2,this.h/2);
    if(!p)return;
    const delta=this.camera.position.clone().sub(new THREE.Vector3(p.x,p.y*this.exag,p.z));
    const range=delta.length();
    if(range<105||range>37000)return;
    this.center.copy(p);this.dist=range;
    this.pitch=Math.atan2(delta.y,Math.hypot(delta.x,delta.z));
  }
  zoomAt(mult,x,y){
    const anchor=this.pick(x,y);
    const distance=THREE.MathUtils.clamp(this.dist*mult,105,37000);
    if(anchor)this.center.lerp(anchor,1-distance/this.dist);
    this.dist=distance;
    this.boundCenter();this.cameraAt();
    if(anchor)this.groundPivot();
  }
  // Allow for intervening ridges before a flight, so the camera can gain
  // the necessary height gradually instead of jumping at the destination.
  sightFloor(center,range){
    const base=Math.max(center.y,Mountain.sample(center.x,center.z))*this.exag;
    const dx=range*Math.sin(this.yaw),dz=range*Math.cos(this.yaw);
    const count=Math.min(400,Math.max(1,Math.ceil(range/10)));
    let floor=Mountain.sample(center.x+dx,center.z+dz)*this.exag+20;
    for(let j=1;j<count;j++){
      const f=j/count;
      const h=Mountain.sample(center.x+dx*f,center.z+dz*f)*this.exag;
      floor=Math.max(floor,base+(h-base)/f+1);
    }
    return floor;
  }
  rotate(yaw,pitch){
    this.yaw+=yaw;
    this.pitch=THREE.MathUtils.clamp(this.pitch+pitch,.07,1.56);
    this.redraw(true);
  }
  // When a ridge would hide the pivot, raise the viewing angle along the
  // same sphere. Keep the requested pitch for the unoccluded part of a turn.
  orbitPose(center,distance,pitch){
    const base=center.y*this.exag;
    let range=distance*Math.cos(pitch),eye=base+distance*Math.sin(pitch);
    if(eye<this.sightFloor(center,range)){
      let lo=pitch,hi=Math.PI/2;
      for(let i=0;i<10;i++){
        const a=(lo+hi)/2;
        if(base+distance*Math.sin(a)>=this.sightFloor(center,distance*Math.cos(a)))hi=a;
        else lo=a;
      }
      range=distance*Math.cos(hi);
      eye=base+distance*Math.sin(hi);
    }
    return {range,eye};
  }
  cameraAt(keepVisible=false,minEye=-Infinity){
    const c=this.camera;
    const {range,eye}=keepVisible?this.orbitPose(this.center,this.dist,this.pitch):{
      range:this.dist*Math.cos(this.pitch),eye:this.center.y*this.exag+this.dist*Math.sin(this.pitch)
    };
    const x=this.center.x+range*Math.sin(this.yaw),z=this.center.z+range*Math.cos(this.yaw);
    c.position.set(x,Math.max(eye,Mountain.sample(x,z)*this.exag+20,minEye),z);
    c.lookAt(this.center.x,this.center.y*this.exag,this.center.z);
    c.updateMatrixWorld();
  }
  fit(path,box){
    this.setFov(false);
    const portrait=this.w<=690&&this.h>this.w;
    this.pitch=portrait?.81:.64;this.yaw=portrait?-.45:.65;
    this.center.set(0,178,0);
    this.dist=5900;
    const temp=new THREE.Vector3();
    for(let step=0;step<8;step++){
      this.cameraAt();
      let left=Infinity,right=-Infinity,top=Infinity,bot=-Infinity;
      for(let i=0;i<path.length;i+=1){
        const p=path[i];temp.set(p.x,p.y*this.exag,p.z).project(this.camera);
        const sx=(1+temp.x)*this.w/2,sy=(1-temp.y)*this.h/2;
        left=Math.min(left,sx);right=Math.max(right,sx);top=Math.min(top,sy);bot=Math.max(bot,sy);
      }
      const ratio=Math.max((right-left)/(box.right-box.left),(bot-top)/(box.bottom-box.top));
      const k=this.mpp();
      this.shift((left+right-box.left-box.right)*.5*k,(top+bot-box.top-box.bottom)*.5*k,false);
      this.dist*=Math.max(.55,Math.min(2,ratio));
    }
    this.cameraAt();
  }
  shift(dx,dz,onSurface=true){
    const a=this.yaw,u=dz/Math.max(.2,Math.sin(this.pitch));
    this.center.x=Math.max(-10700,Math.min(10700,this.center.x+dx*Math.cos(a)+u*Math.sin(a)));
    this.center.z=Math.max(-6800,Math.min(6800,this.center.z-dx*Math.sin(a)+u*Math.cos(a)));
    if(onSurface)this.center.y=Mountain.sample(this.center.x,this.center.z);
  }
  mpp(){return 2*this.dist*Math.tan(this.camera.fov*Math.PI/360)/this.h}
  render(){
    this.unif.scaleY.value=this.exag;
    this.unif.fogNear.value=Math.max(950,this.dist*.88);
    this.unif.fogFar.value=Math.max(7300,this.dist*1.18+4900);
    this.renderer.render(this.scene,this.camera);
  }
  project(p,raise=0){
    const v=new THREE.Vector3(p.x,p.y*this.exag+raise,p.z).project(this.camera);
    const projection=this.camera.projectionMatrix.elements;
    const invDepth=(v.z+projection[10])/projection[14];
    return {x:(1+v.x)*this.w/2,y:(1-v.y)*this.h/2,ok:v.z<1&&v.z>-1,invDepth};
  }
}
