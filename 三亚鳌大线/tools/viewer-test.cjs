'use strict';
// Offline coverage of the two viewer formats. No web server is needed.
const assert = require('node:assert/strict');
const path = require('node:path');
const {existsSync} = require('node:fs');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '..');
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const browserPath = process.env.BROWSER_PATH || (existsSync(edge) ? edge : undefined);

async function check(browser, file) {
  const page=await browser.newPage({viewport:{width:1440,height:900},offline:true,hasTouch:true});
  const errors=[],external=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{
    if(/^https?:/.test(r.url()) || file!=='index.html' && r.url().startsWith('file:') && r.resourceType()!=='document')external.push(r.url().slice(0,120));
  });
  const get=s=>page.locator(s),click=s=>get(s).click(),text=s=>get(s).innerText();
  page.setDefaultTimeout(20000);
  await page.goto(pathToFileURL(path.join(root,file)).href);
  await get('#loading').waitFor({state:'hidden'});
  assert.equal(await text('#duration'),'08:02:06');
  assert.equal(await text('#count'),'72');
  assert.equal(await text('#total'),'16.50');
  assert.equal(await text('#ofTotal'),'/ 16.20 km');
  const validation=await page.evaluate(async()=>{
    const {points,photos}=TRACK;
    const values=points.map(([lon,lat,ele])=>Mountain.ground(lon,lat).y-ele);
    const img=new Image();
    for(const url of [SATELLITE.url,...photos.flatMap(p=>[p.src,p.thumb])]){
      img.src=url;await img.decode();
      if(!img.naturalWidth)throw Error('Empty image');
    }
    return [points.length,photos.filter(p=>p.video).length,values.filter(v=>v>100).length,Math.round(Math.max(...values)),photos.at(-1).index];
  });
  assert.deepEqual(validation,[1464,1,61,269,1410]);
  console.log(file,'Track, elevations and all full-size, thumbnail and satellite images verified.');
  await click('[data-panel=gallery]');
  assert.equal(await get('.album button').count(),72);
  await click('.movie');
  await page.evaluate(async()=>{const clip=document.querySelector('#clip');clip.muted=true;await clip.play()});
  await page.waitForFunction(()=>document.getElementById('clip').currentTime>.4);
  const video=await get('#clip').evaluate(v=>[v.videoWidth,v.videoHeight,Math.round(v.duration)]);
  assert.deepEqual(video,[720,1280,18]);
  await click('#nextImage');
  assert.ok(await get('#clip').isHidden());
  assert.match(await text('#caption'),/25 \/ 72/);
  await click('#closeImage');
  await click('#close');
  console.log(file,'Video and gallery passed.');
  await click('#openAnalysis');
  const chapters=get('#analysisNav button');
  assert.equal(await chapters.count(),6);
  for(let i=0;i<6;i++){
    await chapters.nth(i).click();assert.equal(await get('.jumps button').count(),2);
    assert.equal(await get('.stills button').count(),i?4:0);
  }
  await chapters.nth(3).click();
  await click('#analysisFull');
  await click('#analysisFull');
  await click('[data-media="47"]');
  await get('#lightbox').waitFor();
  assert.match(await text('#caption'),/9.71 km/);
  await click('#closeImage');
  await click('#openAnalysis');
  await click('[data-stop="11"]');
  await page.waitForFunction(()=>document.getElementById('mileage').textContent==='10.11');
  await click('#home');
  await click('[data-panel=stops]');
  assert.equal(await get('.stop').count(),16);
  await get('.stop').last().click();
  await page.waitForFunction(()=>document.getElementById('mileage').textContent==='16.20');
  await click('#close');
  await click('#home');
  await click('#around');
  for(const group of ['local','transit','scenic']){
    await click('[data-group="'+group+'"]');
    assert.ok(await get('.aroundItems button').count()>0);
  }
  await get('.aroundItems button').first().click();
  await get('#probe').waitFor();
  await click('#home');
  await click('[data-panel=layers]');
  await click('#slopeCheck');await click('#timeCheck');
  await click('#picCheck');await click('#picCheck');
  await click('#close');
  for(const option of ['satellite','contour','near','relief']){
    await click('[data-map="'+option+'"]');
    if(option==='near')await get('#retry').waitFor();
  }
  await click('#home');
  await page.selectOption('#rate','8');
  for(const mode of ['overview','drone','chase','first','orbit','free']){
    await page.selectOption('#mode',mode);
    const before=await text('#when');
    await click('#play');
    await page.waitForFunction(t=>document.getElementById('when').textContent!==t,before);
    if(await get('#play').getAttribute('aria-label')==='暂停回放')await click('#play');
  }
  await click('#home');
  await click('[data-panel=layers]');
  await click('#timeCheck');
  await click('#close');
  await click('#home');
  await page.keyboard.press('Home');
  await page.waitForFunction(()=>document.getElementById('mileage').textContent==='0.00');
  await click('#home');
  await click('#play');
  await page.waitForFunction(()=>document.getElementById('play').getAttribute('aria-label')==='播放轨迹',{},{timeout:40000});
  assert.equal(await text('#mileage'),'16.20');
  assert.match(await text('#when'),/17:25:27/);
  console.log(file,'Chapters, navigation, layers, six camera modes and time playback passed.');
  await click('#home');
  for(const [width,height] of [[390,844],[375,667],[320,568],[844,390],[1366,768]]){
    await page.setViewportSize({width,height});await page.waitForTimeout(310);
    const bad=await page.evaluate(()=>{
      const bad=[];
      const rect=q=>document.querySelector(q).getBoundingClientRect();
      const touches=(a,b)=>a.x<b.right&&a.right>b.x&&a.y<b.bottom&&a.bottom>b.y;
      for(const q of ['#turnPad','#tools','#play','#player','#viewbar','#graph','#duration']){
        const r=rect(q);
        if(r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5)bad.push(q);
      }
      if(touches(rect('#duration'),rect('#turnPad')))bad.push('duration vs compass');
      return bad;
    });
    assert.deepEqual(bad,[],width+'×'+height+' layout '+bad.join(','));
    if(width===390){
      await get('#openAnalysis').tap();
      await get('#analysisNav button').nth(1).tap();
      await get('#analysisClose').tap();
      await get('[data-panel=stops]').tap();
      await get('.stop').nth(8).tap();
      await page.waitForFunction(()=>document.getElementById('mileage').textContent==='8.80');
      await get('#home').tap();
    }
  }
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log(file,'Responsive checks passed, no network or script errors.');
  await page.close();
}
(async()=>{
  const browser=await chromium.launch({executablePath:browserPath,args:['--enable-unsafe-swiftshader']});
  try{
    for(const file of ['index.html','三亚鳌大线-离线.html'])await check(browser,file);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
