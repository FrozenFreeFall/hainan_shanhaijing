'use strict';

// Build on first open. The map, the report and the single-file viewer share one track.
function installAnalysis(stops, suspend, resume) {
  const dialog=$('analysis'), body=$('analysisBody'), nav=$('analysisNav');
  const viewer=$('analysisImage'), pan=$('analysisPan'), enlarged=pan.querySelector('img');
  const {points,meta,photos,gaps}=TRACK;
  const views={
    overview:'assets/analysis/overview.jpg',
    ridge:'assets/analysis/ridge.jpg',
    descent:'assets/analysis/descent.jpg'
  };
  const chapters=['可行性结论','原始轨迹','十峰分段','时间规划','危险路段','体能与训练','补给规划','装备清单','撤退与求救','出发前核查'];
  const paused=Math.round(meta.pause), moving=meta.duration-paused, end=points.at(-1);
  const duration=seconds=>[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(two).join(':');
  const hm=seconds=>duration(Math.round(seconds/60)*60).slice(0,5);
  const at=i=>points[stops[i].i];
  const peak=at(2), summit=at(10);
  function segment(n) {
    const from=stops[n-1], to=stops[n], a=at(n-1), b=at(n);
    let up=0, down=0;
    for(let i=from.i+1;i<=to.i;i++){
      const change=points[i][2]-points[i-1][2];
      if(change>0)up+=change;else down-=change;
    }
    return {
      name:to.name+(to.guess?'？':''), d:b[4]-a[4], up, down,
      time:(to.photo?.time??b[3])-(from.photo?.time??a[3]),
      weight:(b[4]-a[4])/1000+up/100+down/200
    };
  }
  const legs=stops.slice(1).map((_,i)=>segment(i+1));
  const weight=legs.reduce((s,l)=>s+l.weight,0);
  const water=photos.filter(p=>p.name==='水源');
  const pictures=[];
  function picture(key,caption,wide=false){
    const photo=typeof key==='number'?photos[key-1]:null;
    const title=photo?`${two(key)} · ${km(points[photo.index][4])} km`:'三维地形';
    const index=pictures.push({src:photo?photo.src:views[key],caption})-1;
    return `<figure class="${wide?'wideView':''}"><button class="analysisZoom" data-view="${index}" aria-label="放大查看${caption}">
      <img alt="${caption}" decoding="async"><span>${icon('zoom')}</span></button>
      <figcaption><b>${title}</b>　${caption}</figcaption></figure>`;
  }
  const pair=(a,b)=>`<div class="photoPair">${a}${b}</div>`;
  const note=s=>`<p class="reportNote">${s}</p>`;
  const callout=s=>`<p class="reportCallout">${s}</p>`;
  const chapter=(n,title,html)=>`<section id="chapter${n}" aria-labelledby="heading${n}">
    <div class="chapterName">${two(n)}　/　${chapters[n-1]}</div>
    <h3 id="heading${n}">${title}</h3>${html}</section>`;
  const metric=(label,value)=>`<div><dt>${label}</dt><dd>${value}</dd></div>`;
  const chart=(label,height,contents)=>`<div class="reportPlot" tabindex="0" role="group" aria-label="${label}">
    <svg viewBox="0 0 740 ${height}" role="img" aria-label="${label}">${contents}</svg></div><div class="slideHint">左右滑动查看完整图表</div>`;
  const textAt=(x,y,label,color='#b5c9c8',anchor='start')=>
    `<text x="${x}" y="${y}" fill="${color}" text-anchor="${anchor}">${label}</text>`;
  const gold='#ffce68', mint='#8fe2cc', coral='#ffad91';

  function profile(){
    const x=p=>+(50+p[4]/end[4]*665).toFixed(2), y=p=>+(204-(p[2]-400)*.095).toFixed(2);
    const dots=points.map(p=>[x(p),y(p)].join(',')).join(' ');
    let svg=`<defs><linearGradient id="profileTint" x2="0" y2="1"><stop stop-color="${gold}" stop-opacity=".32"/><stop offset="1" stop-color="${gold}" stop-opacity=".02"/></linearGradient></defs>`;
    for(const h of [500,1000,1500,2000]){
      const v=y([0,0,h]);
      svg+=`<path d="M50 ${v}H715" stroke="#31484a" stroke-dasharray="4 4"/>`+textAt(44,v+4,h,'#a0b4b4','end');
    }
    svg+=`<polygon points="50,204 ${dots} 715,204" fill="url(#profileTint)"/><polyline points="${dots}" stroke="${gold}" stroke-width="2" fill="none"/>`;
    for(const i of gaps)svg+=`<rect x="${x(points[i])}" width="${x(points[i+1])-x(points[i])}" y="52" height="152" fill="${coral}" opacity=".23"/>`;
    for(const [n,dx,ty,label] of [[2,-36,28,'最高点 1,857 m'],[8,0,128,'八峰'],[10,27,31,'十峰'],[11,-25,153,'什连']]){
      const px=x(at(n)),py=y(at(n));
      svg+=`<path d="M${px} ${py}L${px+dx} ${ty+(ty<py?6:-16)}" stroke="#b3c2ba"/><circle cx="${px}" cy="${py}" r="3.5" fill="${gold}"/>`+textAt(px+dx,ty,label,'#fff','middle');
    }
    for(let k=0;k<=18;k+=3)svg+=textAt(x([0,0,0,0,k*1000]),222,k===18?'18 km':k,'#a0b4b4','middle');
    return chart('水平里程与海拔剖面，粉色竖带为采样稀疏处',238,svg);
  }

  // Solar declination at local noon, based on NOAA's approximate solar equations.
  function daylight(day){
    const g=2*Math.PI*(day-1)/365;
    const dec=.006918-.399912*Math.cos(g)+.070257*Math.sin(g)-.006758*Math.cos(2*g)
      +.000907*Math.sin(2*g)-.002697*Math.cos(3*g)+.00148*Math.sin(3*g);
    const lat=18.9055*Math.PI/180;
    const angle=Math.acos((Math.cos(90.833*Math.PI/180)-Math.sin(lat)*Math.sin(dec))/(Math.cos(lat)*Math.cos(dec)));
    return Math.round(angle*86400/Math.PI);
  }
  const october=daylight(276), summer=daylight(172);
  function segments(){
    return `<div class="reportTable" tabindex="0" role="group" aria-label="分段数据，可横向滚动"><table>
      <thead><tr><th>到达路标</th><th>本段 km</th><th>累计 km</th><th>上升 m</th><th>下降 m</th><th>实录含停留</th></tr></thead><tbody>
      ${legs.map((l,k)=>`<tr><th>${l.name}</th><td>${km(l.d)}</td><td>${km(at(k+1)[4])}</td><td>+${fmt(l.up)}</td><td>${l.down>=.5?'−'+fmt(l.down):'0'}</td><td>${duration(l.time)}</td></tr>`).join('')}
      </tbody></table></div>`;
  }

  function budget(){
    const factor=Number($('effortModel').value), activity=Math.round(moving*factor/100);
    const route=activity+7200, total=route+7200;
    const start=$('startModel').valueAsNumber/1000;
    const wallClock=t=>{
      if(!Number.isFinite(start))return '—';
      const seconds=Math.round((start+t)/60)*60;
      return (seconds>=86400?'次日 ':'')+hm(seconds%86400);
    };
    const bar=(label,parts)=>`<div class="timeLine"><span>${label}</span><div>${parts.map(([t,c])=>
      `<i style="background:${c};width:${100*t/Math.max(total,summer)}%"></i>`).join('')}</div><b>${parts.length>1?duration(total):'约 '+hm(parts[0][0])}</b></div>`;
    let cumulative=0;
    $('budgetGraphic').innerHTML=bar('全天预算',[[activity,gold],[3600,'#f2a771'],[3600,coral],[7200,'#98a5b9']])+
      bar('10 月 3 日',[[october,mint]])+bar('夏至附近',[[summer,mint]])+
      `<p>运动 <b>${duration(activity)}</b> ＋ 休整 1 小时 ＋ 延误 1 小时 ＋ 应急预留 2 小时</p>
      <strong>共需 ${duration(total)}，比 10 月 3 日的白昼多约 ${hours(Math.round((total-october)/60)*60)}。</strong>`;
    $('modelTimes').innerHTML=`<li>起点<b>${wallClock(0)}</b></li>`+legs.map(l=>{
      cumulative+=l.weight;
      return `<li>${l.name}<b>${wallClock(route*cumulative/weight)}</b></li>`;
    }).join('');
  }

  // Plot only recorded coordinates and local road fragments. Never infer a connection.
  function vicinity(){
    const local=JSON.parse($('amapContext').textContent);
    const xy=p=>[+(56+(p[0]-109.658)*5030).toFixed(1),+(252-(p[1]-18.88)*5320).toFixed(1)];
    const line=(arr,color,width,dash='')=>`<polyline points="${arr.map(xy).join(' ')}" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash}" fill="none" stroke-linejoin="round"/>`;
    let svg='';
    for(const [,coords] of local.roads)svg+=line(coords,'#6d9fb0',2.5);
    let last=0;
    for(const i of gaps){
      svg+=line(points.slice(last,i+1),gold,2.6)+line(points.slice(i,i+2),'#fff',2,'3 2');last=i+1;
    }
    svg+=line(points.slice(last),gold,2.6);
    function dot(p,name,dx,dy,c=gold){
      const [x,y]=xy(p);
      svg+=`<circle cx="${x}" cy="${y}" r="4.5" fill="${c}" stroke="#0d2125" stroke-width="2"/>
        <path d="M${x} ${y}l${dx} ${dy}" stroke="${c}" fill="none"/>
        <g stroke="#0d2125" stroke-width="5" paint-order="stroke">${textAt(x+dx,y+dy+(dy>0?16:-5),name,c,'middle')}</g>`;
    }
    dot(at(0),'水满园酒店',30,-32);
    dot(peak,'最高点',-23,-32);
    dot(summit,'十峰',-46,-3);
    dot(end,'什连',-36,25);
    for(const [name,dx,dy] of [['水满乡',-12,-15],['方龙村',33,16],['也裕',6,18]]){
      const p=local.places.find(row=>row[0]===name);
      if(p)dot(p.slice(2),name,dx,dy,mint);
    }
    svg+=`<path d="M691 35l7 21-7-5-7 5z" fill="#c5d8d3"/><path d="M573 247v6h95v-6" stroke="#b9cecc" fill="none"/>`
      +textAt(691,29,'N','#fff','middle')+textAt(620,243,'2 km','#fff','middle');
    return chart('周边位置关系，金色为轨迹，蓝色为高德道路，绿色为村镇',286,svg);
  }

  function checklist(){
    const groups=[
      ['随身必备','M7 8V5a5 5 0 0 1 10 0v3M5 7h14l2 14H3L5 7Zm2 6h10v5H7z',
        ['磨合过的防滑鞋、长袖长裤、手套','头灯、备用电池和第二光源','离线轨迹、纸图、指南针、充电宝','自带饮水、正餐和随手可取的补给']],
      ['防雨与防护','M12 3v2M2 14a10 9 0 0 1 20 0q-3-3-6 0-4-3-8 0-3-3-6 0Zm10-1v6a2 2 0 0 1-4 0',
        ['合身背包，可从 20–30 L 试装','雨衣、保暖层、干袜、防水内袋','防晒、防虫用品和垃圾袋','熟悉用法的登山杖、备用水处理工具']],
      ['应急用品','M8 7V4h8v3M3 7h18v14H3zM12 10v8m-4-4h8',
        ['急救包、个人药物和水泡贴','救生毯、应急露宿袋、哨子','备用食物和独立应急水','身份证件、联系人卡、备用通信设备']]
    ];
    return `<div id="gearList">${groups.map(([name,d,items])=>`<div>
      <h4><svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>${name}</h4>
      ${items.map(s=>`<label><input type="checkbox"><span>${s}</span></label>`).join('')}</div>`).join('')}</div>`;
  }
  const references=[
    ['五指山分局 · 2025 年 9 月入山提示','https://www.hntrnp.com/news/2025/show-3571.html'],
    ['《中华人民共和国国家公园法》第二十七、二十八条','https://www.cgs.gov.cn/zcwj/202509/t20250923_820793.html'],
    ['应急管理部 · 户外活动安全与报警','https://www.mem.gov.cn/xw/xwfbh/2025n09y29xwfbh/'],
    ['深圳大鹏新区 · 登山安全与遇险求助','https://www.dpxq.gov.cn/isz/ywzsk/aqsc/content/post_12953369.html'],
    ['美国国家公园管理局 · 徒步准备','https://www.nps.gov/articles/hiking-safety.htm'],
    ['美国疾控中心 · 野外饮水处理','https://www.cdc.gov/drinking-water/prevention/water-treatment-hiking-camping-traveling.html'],
    ['NOAA · 日出日落近似公式','https://www.gml.noaa.gov/grad/solcalc/solareqns.PDF']
  ];

  function render(){
    nav.innerHTML=chapters.map((s,i)=>`<button aria-controls="chapter${i+1}"><span>${two(i+1)}</span>${s}</button>`).join('');
    body.innerHTML=chapter(1,'不建议一天走完十峰',`
      <p class="reportLead">这条轨迹跨了两天。即使省去过夜，按原记录的运动时间，加上休整、延误和应急预留，仍需约 <strong>${duration(moving+14400)}</strong>，超过当地夏至前后的白昼。</p>
      ${picture('overview','水满园酒店至什连。问号表示峰号推测，虚线表示采样稀疏。',true)}
      ${callout('<b>先核实开放范围。</b> 五指山分局明确提示，禁止擅自进入核心保护区和一般控制区未开发区域。尚未核实十峰全线获准通行，请勿按这份轨迹进山。')}
      <p>即使只看体能，走到十峰也还有约 <b>${km(end[4]-summit[4])} km</b> 才到记录终点。这段净下降 <b>${fmt(summit[2]-end[2])} m</b>，原记录含停留用了 <b>${duration(end[3]-summit[3])}</b>。想当天往返，优先选管理方明确开放、有返程余量的短线。</p>
      ${note('本文用于复盘 2026 年 10 月 2–3 日的记录。照片来自原轨迹，三维图采用本地地形模型，垂直比例放大 1.45 倍。点击图片可放大。')}
    `)+chapter(2,'12 小时 51 分 30 秒是运动耗时',`
      <dl class="metrics">${metric('实际运动耗时',duration(moving))}${metric('暂停时间',duration(paused))}${metric('总耗时（含暂停）',duration(meta.duration))}</dl>
      <p>两步路从开始到结束合计 ${duration(meta.duration)}，其中暂停 ${duration(paused)}。暂停可能包含过夜、休息、等人和其他停留，记录没有逐项说明。扣除暂停才得到 ${duration(moving)}。</p>
      <dl class="metrics compact">${metric('两步路里程',(meta.distance/1000).toFixed(3)+' km')}${metric('累计爬升',fmt(meta.gain)+' m')}${metric('累计下降',fmt(meta.loss)+' m')}</dl>
      ${profile()}
      ${note(`横轴为 ${fmt(points.length)} 个定位点累计的水平距离 ${(end[4]/1000).toFixed(3)} km，纵轴为设备海拔（米）。粉色竖带标出 ${gaps.length} 段相邻点间距超过 100 米的位置。两步路的里程统计口径与剖面不同。`)}
      <p>前 <b>${km(peak[4])} km</b> 从 ${fmt(at(0)[2])} m 上到 ${fmt(peak[2])} m，净升 ${fmt(peak[2]-at(0)[2])} m，含停留 ${duration(peak[3]-at(0)[3])}。此后到十峰的 ${km(summit[4]-peak[4])} km 净降只有 ${fmt(peak[2]-summit[2])} m，却反复翻越山脊，跨夜共 ${duration(summit[3]-peak[3])}。</p>
      ${pair(picture(1,'最高记录点附近的夜间帐篷。'),picture(2,'同一带的夜间停留，无法据此还原睡眠时长。'))}
    `)+chapter(3,'从起点到十峰，再到什连',`
      <p>每行从上一处路标算起，第一段从水满园酒店出发。一、二峰根据高点推测，三至十峰取照片标记，可能在平台或树旁。窄屏可横向滑动表格。</p>
      ${segments()}
      ${note(`与“十峰路标”一致，优先采用照片时间，其余采用定位时间。三峰和十峰照片分别比对应定位点晚 9 分 56 秒和 1 分 16 秒。上节三大段统一按定位点计算。首末定位间隔 ${duration(end[3]-at(0)[3])}，比总计时短 4 秒。逐点累加的升降含高程波动，与两步路汇总值不同。`)}
      ${picture('ridge','九峰至十峰。先下至约 1,565 m，再爬升到约 1,779 m。',true)}
      <p>九峰到十峰只隔 ${km(summit[4]-at(9)[4])} km。仅从 11.27 km 附近的低点到十峰，就要重新爬升约 214 m。用平路配速推算这段会漏掉爬坡成本。</p>
    `)+chapter(4,'白天有多长，行程需要多久',`
      <p>用原记录做一次时间推演。下面的出发时间只是计算起点，调整后可对照白昼长度和各峰的模拟到达时间。</p>
      <div class="modelControls">
        <label>假设出发（北京时间）<input id="startModel" type="time" value="06:30" required></label>
        <label>运动耗时<select id="effortModel"><option value="80">比原记录短 20%</option><option value="100" selected>与原记录相同</option><option value="120">比原记录长 20%</option></select></label>
      </div>
      <div id="budgetGraphic" aria-live="polite"></div>
      ${note('全天预算精确到秒，白昼长度取整到分钟。按北纬 18.91° 及 2026 年日期估算日出至日落，不计山体遮挡、林冠和云雾。日落前林下也可能需要照明。')}
      <h4>各路标模拟到达时间</h4>
      <ol id="modelTimes"></ol>
      ${note('粗略模型将运动、休整和延误按各段权重分配，另留 2 小时应急，不计入到达时刻。每段权重为水平公里数加上爬升米数除以 100、下降米数除以 200。该假设无法反映找路、湿滑或疲劳，仅用于比较，不能当作实测分段运动时间或通行计划。')}
    `)+chapter(5,'最耗时的地方，里程上未必显眼',`
      <h4>7.24–8.12 km　林下找路</h4>
      <p>这一带有三处采样间隔超过 100 m，其中 7.56–7.80 km 的两个点相距约 246 m。三维图将两点连成虚线，实际绕行、落脚点和崖壁位置都无法确定。</p>
      ${pair(picture(4,'根系和灌木交错，照片里的人需要俯身通过。'),picture(11,'坡面枝干密集，潮湿时需要留意脚下。'))}
      <h4>10.33–11.86 km　草丛与山脊起伏</h4>
      ${pair(picture(23,'原标记为“走草丛”，地面被植被遮盖。'),picture(28,'十峰山顶照片。到这里仍要完成长距离下降。'))}
      <h4>12.95–15.95 km　连续下坡</h4>
      <p>约 3 km 就净降约 860 m，平均每走 100 m 水平距离下降约 29 m。这个均值掩盖了局部陡坡。14.48 km 和 14.74 km 附近还有采样缺口，夜间辨路尤其困难。</p>
      ${picture('descent','十峰至什连。石洞位于长下坡中段，仍未到终点。',true)}
      ${pair(picture(32,'石洞照片点，拍摄时已需要照明。'),picture(33,'大树附近的夜间视野，光束以外难辨地形。'))}
    `)
    +chapter(6,'体能要看最后一段下坡',`
      <p>参考自己的最近几次徒步记录，按实际背负、地面条件和队伍中最慢成员的表现判断。平路跑步成绩无法说明连续翻越山脊后还能否稳步下山。</p>
      <div class="phaseList">
        <div><b>持续爬升</b><span>前 6.28 km 净升约 1,244 m。先在开放步道做连续爬升训练，记录背包重量、用时和休息次数。</span></div>
        <div><b>反复上下</b><span>选择有起伏的短环线，练习途中进食、识图和控制节奏。一次只增加距离、爬升或负重中的一项。</span></div>
        <div><b>疲劳后下坡</b><span>携带真实水量和装备做有退路的演练。若后段频繁绊脚、膝痛或明显掉速，应缩短行程，不要靠减掉照明、保暖或应急物品换速度。</span></div>
      </div>
      ${pair(picture(13,'倒木与树根会改变步幅。'),picture(21,'坡面覆盖落叶，脚下支撑点不容易判断。'))}
      ${note('以上是训练观察项，没有单一成绩可以证明十峰速穿安全。没有同类地形的长距离经验时，先选择更短的开放路线。')}
    `)+chapter(7,'两处水源标记，不能当作补给站',`
      <p>原记录仅有两张照片明确标记“水源”，相隔约 <b>${km(points[water[1].index][4]-points[water[0].index][4])} km</b>，拍摄时间相差 <b>${duration(water[1].time-water[0].time)}</b>，其中包含停留。</p>
      ${pair(...water.map(p=>picture(photos.indexOf(p)+1,`${dateStr(p.time)}，标注海拔 ${fmt(p.ele)} m。`)))}
      <h4>水和电解质</h4>
      <p>按没有可靠补水点准备。在相近气温、负重和强度的开放路线记录每小时实际饮水量，乘以预计在途时间，另备应急水。长时间大量出汗要考虑食物和电解质。若无法背负所需水量，就缩短行程。</p>
      <p>流量和水质会变化。不要直接喝未经处理的溪水。应急取水优先煮沸，或先过滤再按产品说明消毒。怀疑有化学污染时应另找水源。</p>
      <h4>能量与备用餐</h4>
      <p>带熟悉、易取、能在雨天吃的食物。把饭团、面包等分成几份，搭配干果、咸味零食，按训练时能耐受的节奏少量多次进食。备用餐单独防水封装，行程延误时再用。</p>
    `)+chapter(8,'不计划露营，也要能应对滞留',`
      <p>以下清单供开放线路行前核对。每组物品装包后可勾选，关闭弹窗后保留本页进度。</p>
      <div class="gearStatus"><output id="gearProgress"></output><button id="resetGear">重置清单</button></div>
      ${checklist()}
      ${note('把头灯、雨衣和急救包放在不用清空背包就能拿到的位置。出发前验证离线地图能定位、备用灯能亮，同行者也知道应急物品放在哪里。刷新网页会清空勾选。')}
    `)+chapter(9,'沿线没有已核实的中途出口',`
      <p>原始轨迹从水满园酒店到什连。水满乡、方龙村在起点附近，终点附近有也裕等地名。高德离线快照只说明相对位置，无法据此确定山脊有路通向村庄、车辆能到达终点或当地有信号。</p>
      ${vicinity()}
      ${note('黄色为原轨迹，白色虚线为采样缺口，蓝色为高德公路片段，绿色为村镇。图上没有绘制未经核实的撤退路线。')}
      <div class="phaseList">
        <div><b>出发前</b><span>向管理方确认开放步道、合法出入口、可用撤离点和接驳方式。把计划、最晚报平安时间和超时求助约定留给家人。无法核实就取消。</span></div>
        <div><b>途中止损</b><span>在确认可安全折返的地点，核算剩余日照能否覆盖返程时间和应急余量。余量不足或天气恶化时停止向前，按已核实的安全路线尽早返回。</span></div>
        <div><b>迷路或受伤</b><span>先脱离落石、洪水等直接危险，在安全位置停留、保暖、节电。不要沿沟谷盲下或朝最近的村名切坡。</span></div>
      </div>
      ${callout('<b>119 救援　·　110 报警　·　120 医疗急救</b><br>报告当前经纬度及坐标来源、最后确认的路标、人数、伤情、天气和剩余电量。复盘页上的点位是历史坐标，求救时应读取自己的实时位置。')}
    `)+chapter(10,'三个问题都核实，再决定是否出发',`
      <h4>整条线路是否允许进入？</h4>
      <p>国家公园实行分区管控。五指山分局 2025 年 9 月的提示明确了核心保护区和一般控制区未开发区域的限制。历史轨迹和照片不代表开放许可。本页未能确认十峰穿越全线开放，建议放弃按原线速穿。</p>
      <h4>天气和时间是否留有余量？</h4>
      <p>临行前查管理方当天公告、当地预警、山地天气和日落时间。遇封闭、雷暴、强降雨或台风影响，取消计划。林下天黑更早，不能把日落时刻当作必须赶到的终点时间。</p>
      <h4>队伍能否一起安全返回？</h4>
      <p>选择明确开放的路线，结伴同行，按能力最弱的成员定节奏。提前约好折返条件、失联处理和接送地点。不单独离队，不采摘，不用野火，垃圾带出山。</p>
      <h4>数据与资料</h4>
      ${note('轨迹、33 张照片与高德周边数据均来自本地项目。下列资料核对至 2026 年 12 月 28 日，正文可离线阅读。原文链接需联网，管控和天气请以出行当日发布为准。')}
      <ul class="reportSources">${references.map(([title,url])=>`<li><a target="_blank" rel="noopener noreferrer" href="${url}">${title} ↗</a></li>`).join('')}</ul>
    `);
    body.querySelectorAll('.analysisZoom').forEach((button,i)=>{
      button.querySelector('img').src=pictures[i].src;
      button.onclick=()=>{
        const p=pictures[i];
        enlarged.src=p.src;enlarged.alt=p.caption;
        $('analysisCaption').textContent=p.caption;
        pan.classList.remove('actual');
        viewer.showModal();
        pan.scrollTo(0,0);
      };
    });
    $('effortModel').onchange=budget;
    $('startModel').oninput=budget;
    budget();
    const checks=[...$('gearList').querySelectorAll('input')];
    function updateGear(){
      $('gearProgress').textContent=`已核对 ${checks.filter(el=>el.checked).length} / ${checks.length} 项`;
    }
    $('gearList').onchange=updateGear;
    $('resetGear').onclick=()=>{checks.forEach(el=>el.checked=false);updateGear()};
    updateGear();
  }

  let sections, buttons, active=-1;
  function select(index){
    if(index===active)return;
    if(active>=0)buttons[active].removeAttribute('aria-current');
    active=index;
    const b=buttons[index];
    b.setAttribute('aria-current','location');
    const rect=b.getBoundingClientRect(), outer=nav.getBoundingClientRect();
    if(rect.top<outer.top||rect.bottom>outer.bottom)nav.scrollTop+=rect.top-outer.top-(outer.height-rect.height)/2;
    if(rect.left<outer.left||rect.right>outer.right)nav.scrollLeft+=rect.left-outer.left-(outer.width-rect.width)/2;
  }
  function sync(){
    if(!dialog.open)return;
    const edge=body.getBoundingClientRect().top+18;
    let i=0;
    while(i+1<sections.length&&sections[i+1].getBoundingClientRect().top<=edge)i++;
    if(body.scrollTop+body.clientHeight>=body.scrollHeight-2)i=sections.length-1;
    select(i);
  }
  function jump(i){
    const y=sections[i].getBoundingClientRect().top-body.getBoundingClientRect().top;
    body.scrollTop+=y;
    sync();
  }
  const full=$('analysisFull');
  function expand(value){
    const offset=active<0?0:sections[active].getBoundingClientRect().top-body.getBoundingClientRect().top;
    dialog.classList.toggle('expanded',value);
    full.setAttribute('aria-pressed',String(value));
    full.title=value?'退出全屏阅读':'全屏阅读';
    full.setAttribute('aria-label',full.title);
    full.innerHTML=icon(value?'shrink':'fullscreen');
    if(dialog.open&&active>=0)body.scrollTop+=sections[active].getBoundingClientRect().top-body.getBoundingClientRect().top-offset;
  }
  $('openAnalysis').onclick=()=>{
    if(!sections){
      render();
      sections=[...body.querySelectorAll('section')];
      buttons=[...nav.querySelectorAll('button')];
      buttons.forEach((b,i)=>{b.onclick=()=>jump(i)});
      body.addEventListener('scroll',sync,{passive:true});
      new ResizeObserver(sync).observe(body);
    }
    suspend();dialog.showModal();nav.scrollTo(0,0);jump(0);
  };
  full.onclick=()=>expand(!dialog.classList.contains('expanded'));
  $('analysisClose').onclick=()=>dialog.close();
  dialog.onclose=()=>{expand(false);resume()};
  dialog.onclick=e=>{
    const r=dialog.getBoundingClientRect();
    if(e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))dialog.close();
  };
  $('analysisImageClose').onclick=()=>viewer.close();
  viewer.onclick=e=>{if(e.target===viewer||e.target===pan)viewer.close()};
  enlarged.title='点击切换原图大小';
  enlarged.onclick=e=>{
    const r=enlarged.getBoundingClientRect(), x=(e.clientX-r.left)/r.width, y=(e.clientY-r.top)/r.height;
    if(pan.classList.toggle('actual')){
      pan.scrollTo(x*enlarged.offsetWidth-pan.clientWidth/2,y*enlarged.offsetHeight-pan.clientHeight/2);
    }
  };
  viewer.onclose=()=>enlarged.removeAttribute('src');
}
