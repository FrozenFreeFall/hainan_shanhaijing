'use strict';
// A chapter links both ends to the original fixes. Elapsed time includes stops.
function installAnalysis(stops,suspend,resume,locate,openMedia){
  const dialog=$('analysis'),body=$('analysisBody'),nav=$('analysisNav');
  const {points,photos}=TRACK;
  const chapters=[
    [0,1,'南山上起步','从南山上沿东侧山坡向南，随后转向西。10:45 到达本次记录的最高点。这里与后半程的金顶相距较远。',[]],
    [1,5,'沿山脊至回撤点','离开最高点后，第一张照片记录了牛棚。穿过山间小路，路线向西下行。6.40 公里处，记录者标注“路迹不明显，回撤”。可在地图上放大查看这段往返。',[1,3,24,30]],
    [5,8,'从林间下到小月湾','折返后转向西南，途中留下绳索、红布和围网的影像。经过围网一带后，轨迹沿海岸向西，来到小月湾石刻旁。',[36,37,40,44]],
    [8,11,'从海边再上金顶','经过试剑峰石刻，石阶旁的木牌写着“距离金顶400米”。从路牌沿轨迹再走约 400 米，记录海拔升至 242.59 米。此处距高德的金顶标注约 13 米，图中标为“金顶附近”。',[44,46,48,49]],
    [11,13,'下山至槟榔园','过了局部高点，轨迹向北下行。记录者在 11.15 公里处标出三岔路口，随后拍到高速路，再往东北进入槟榔园一带。',[53,54,55,63]],
    [13,15,'回到南山上','经过槟榔园后，路线沿北侧低地向东，再转向东南。经过健康步道标牌后，距终点还有约 575 米。最后一个定位点离出发位置约 17 米。',[64,69,71,72]]
  ];
  const point=k=>points[stops[k].i];
  const clock=t=>dateStr(t,true).split(' ')[1];
  const duration=t=>[Math.floor(t/3600),Math.floor(t/60)%60,t%60].map(two).join(':');
  let index=0,action=null;
  function display(i){
    index=i;
    const [start,end,title,text,media]=chapters[i];
    const a=point(start),b=point(end);
    const range=points.slice(stops[start].i,stops[end].i+1);
    const alt=range.map(p=>p[2]);
    const x=d=>(1000*d/points.at(-1)[4]).toFixed(2);
    const y=z=>(108-.24*z).toFixed(2);
    const line=points.map(p=>x(p[4])+','+y(p[2])).join(' ');
    const traced=range.map(p=>x(p[4])+','+y(p[2])).join(' ');
    const span=Number(x(b[4]))-Number(x(a[4]));
    const link=k=>'<button class="jump" data-stop="'+k+'">' +escaped(stops[k].name)+' ↗</button>';
    body.innerHTML=
      '<div class="chapterIndex">第 '+two(i+1)+' 段　/　共 '+chapters.length+' 段　 · 　'+clock(a[3])+' – '+clock(b[3])+'</div>'+
      '<h3>'+title+'</h3><div class="jumps">'+link(start)+'<span>→</span>'+link(end)+'</div>'+
      '<div class="sectionStats">'+
      '<span>水平里程<b>'+km(a[4])+' – '+km(b[4])+' km</b></span>'+
      '<span>本段距离<b>'+km(b[4]-a[4])+' km</b></span>'+
      '<span>用时含停留<b>'+duration(b[3]-a[3])+'</b></span>'+
      '<span>记录海拔范围<b>'+fmt(Math.min(...alt))+' 至 '+fmt(Math.max(...alt))+' m</b></span></div>'+
      '<svg class="segmentProfile" viewBox="0 0 1000 120" preserveAspectRatio="none" role="img" aria-label="全程海拔剖面，金色为本段">'+
      '<rect x="'+x(a[4])+'" width="'+span+'" height="120" fill="#ffce6816"/>'+
      '<polyline points="'+line+'" stroke="#67918c" stroke-width="1.4" vector-effect="non-scaling-stroke" fill="none"/>'+
      '<polyline points="'+traced+'" stroke="#ffce68" stroke-width="2.5" vector-effect="non-scaling-stroke" fill="none"/></svg>'+
      '<p>'+text+'</p>'+
      (i===0?'<p class="caution">09:39 至 10:02 之间有 61 个定位点的设备海拔低于地形模型超过 100 米，最大相差约 269 米。地图下方可切换青色地形对照线，查看这段差异。</p>':'')+
      (i===2?'<p class="caution">小月湾的轨迹读数低至 −12.44 米，可能有测高误差。地图将海面按零米显示。</p>':'')+
      '<div class="stills"></div><div class="endChapter"><button data-turn-page="-1">‹ 上一段</button><button data-turn-page="1">下一段 ›</button></div>'+
      '<small>分段按定位点间水平距离计算，金色曲线为本段设备海拔。历史影像仅供复盘，现场通行情况未经核实。</small>';
    for(const num of media){
      const p=photos[num-1],btn=document.createElement('button'),img=new Image(),desc=document.createElement('span');
      img.src=p.thumb;img.alt=p.name||'沿途影像 '+num;
      desc.textContent=two(num)+' · '+(p.video?'播放视频':km(points[p.index][4])+' km');
      btn.dataset.media=num-1;btn.append(img,desc);body.querySelector('.stills').append(btn);
    }
    body.querySelector('[data-turn-page="-1"]').disabled=i===0;
    body.querySelector('[data-turn-page="1"]').disabled=i===chapters.length-1;
    for(const [k,bn] of Array.from(nav.children).entries())bn.setAttribute('aria-pressed',String(k===i));
    nav.children[i].scrollIntoView({block:'nearest',inline:'nearest'});
    body.scrollTop=0;
  }
  for(const [k,chapter] of chapters.entries()){
    const b=document.createElement('button');b.innerHTML='<b>'+two(k+1)+'</b>'+chapter[2];
    b.onclick=()=>display(k);nav.append(b);
  }
  body.onclick=e=>{
    const button=e.target.closest('button');if(!button)return;
    const {turnPage,stop,media}=button.dataset;
    if(turnPage){display(index+Number(turnPage));return}
    if(stop!=null)action=()=>locate(Number(stop));
    if(media!=null)action=()=>openMedia(Number(media));
    dialog.close();
  };
  $('openAnalysis').onclick=()=>{suspend();dialog.showModal();display(index)};
  $('analysisFull').onclick=()=>{
    const expanded=dialog.classList.toggle('expanded'),btn=$('analysisFull');
    btn.innerHTML=icon(expanded?'shrink':'fullscreen');
    btn.setAttribute('aria-pressed',String(expanded));
    btn.title=expanded?'恢复窗口':'全屏阅读';btn.setAttribute('aria-label',btn.title);
  };
  $('analysisClose').onclick=()=>dialog.close();
  dialog.onclose=()=>{resume();if(action)action();action=null};
}
