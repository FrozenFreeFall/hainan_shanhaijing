'use strict';
// The page owns a fixed dataset in the same GPS grid as the terrain. The
// viewer never needs to send a location or a credential to AMap.
class Surroundings {
  constructor(map,select){
    this.map=map;
    this.select=select;
    this.enabled={scenic:true,local:true,transit:true};
    this.tab='scenic';
    this.items=PLACES.map(([name,type,lon,lat])=>({
      name,type,group:type==='景点'?'scenic':type==='交通'?'transit':'local',
      point:Mountain.ground(lon,lat)
    }));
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
  toggle(group,on){
    this.enabled[group]=on;
    this.map.redraw();
  }
  layout(rects,ymax,track){
    const m=this.map,compact=m.w<=690||m.h<510;
    const limit=compact?2:6;
    const route=track.filter(t=>t.ok&&t.x>=0&&t.x<=m.w&&t.y>=0&&t.y<ymax);
    let count=0;
    for(const item of this.items){
      const {el,group,point}=item;
      el.hidden=true;
      if(!this.enabled[group]||count>=limit||group==='transit'&&m.dist>2700)continue;
      const p=m.project(point);
      const w=(compact?10:12)*item.name.length+24,h=compact?17:21;
      const x=Math.round(p.x-w/2),y=Math.round(p.y-h-5);
      if(!p.ok||x<4||y<4||x+w>m.w-4||y+h>ymax)continue;
      if(rects.some(b=>x+w+6>b.x&&x<b.x+b.w+6&&y+h+6>b.y&&y<b.y+b.h+6))continue;
      if(route.some(v=>v.x>x-12&&v.x<x+w+12&&v.y>y-12&&v.y<y+h+12))continue;
      if(!m.inSight(point,3))continue;
      item.anchor=point;
      el.style.left=x+'px';el.style.top=y+'px';el.style.width=w+'px';el.style.height=h+'px';el.hidden=false;
      rects.push({x,y,w,h});count++;
    }
  }
  panel(box,origin,description){
    box.innerHTML='<div class="aroundIntro">高德地图 · 离线标注</div>'+
      '<p class="aroundInfo"></p><div class="aroundChecks"></div>'+
      '<div class="aroundTabs"></div><div class="aroundItems"></div>';
    box.querySelector('.aroundInfo').textContent='按到'+description+'的直线距离排序，点击可定位。标注位置为近似值，距离不代表步行里程。';
    const categories={scenic:'景点',local:'村镇设施',transit:'交通'};
    const tabs=box.querySelector('.aroundTabs'),list=box.querySelector('.aroundItems');
    const draw=()=>{
      for(const b of tabs.children)b.setAttribute('aria-pressed',String(this.tab===b.dataset.group));
      const rows=[];
      for(const item of this.items.filter(item=>item.group===this.tab)){
        const point=item.point,d=Math.hypot(point.x-origin.x,point.z-origin.z);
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
