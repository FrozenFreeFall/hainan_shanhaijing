'use strict';
// Optional browser regression test. Run with Node + Playwright, no server or network.
const assert = require('node:assert/strict');
const {existsSync} = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

async function test() {
  const browser = await chromium.launch({
    executablePath: process.env.BROWSER_PATH || (existsSync(edge) ? edge : undefined),
    args: ['--enable-unsafe-swiftshader']
  });
  try {
    const page = await browser.newPage({viewport:{width:1366,height:768},offline:true,hasTouch:true});
    const errors = [];
    page.on('pageerror', e => {errors.push(e.message); console.error(e)});
    page.setDefaultTimeout(12000);
    const wait = ms => page.waitForTimeout(ms);
    const click = selector => page.locator(selector).click();
    const text = selector => page.locator(selector).innerText();
    const snap = async name => {
      if(process.env.NAV_SHOTS) await page.screenshot({path:path.join(process.env.NAV_SHOTS,name+'.jpg'),quality:91});
    };
    await page.goto(pathToFileURL(path.resolve(__dirname,'..','index.html')).href);
    await page.locator('#loading').waitFor({state:'hidden'});
    // Capture one render for assertions, keeping test helpers out of production.
    await page.evaluate(() => {
      const original=Mountain.prototype.render;
      Mountain.prototype.render=function(){
        window.sceneMap=this;
        Mountain.prototype.render=original;
        return original.call(this);
      };
    });
    await click('#home');
    await page.waitForFunction(()=>window.sceneMap);
    const state=()=>page.evaluate(()=>({
      pivot:sceneMap.center.toArray(),yaw:sceneMap.yaw,pitch:sceneMap.pitch,range:sceneMap.dist,
      mode:document.querySelector('#mode').value,km:document.querySelector('#mileage').textContent,
      paused:document.querySelector('#play').getAttribute('aria-label')==='播放轨迹'
    }));
    const pick=(x,y)=>page.evaluate(([x,y])=>sceneMap.pick(x,y)?.toArray(),[x,y]);
    const project=point=>page.evaluate(a=>sceneMap.project(new THREE.Vector3(...a)),point);
    const close=(actual,target,tolerance=2)=>{
      const error=Math.hypot(...actual.map((v,i)=>v-target[i]));
      assert.ok(error<tolerance,JSON.stringify({actual,target,error,tolerance}));
    };
    const atPixel=async(point,x,y,tolerance=2)=>{
      const p=await project(point);assert.ok(p.ok);close([p.x,p.y],[x,y],tolerance);
    };
    const drag=async(x,y,u,v,button='left')=>{
      await page.mouse.move(x,y);await page.mouse.down({button});
      await page.mouse.move(u,v,{steps:4});await page.mouse.up({button});await wait(170);
    };
    const ctrlDrag=async(...coords)=>{
      await page.keyboard.down('Control');
      try{await drag(...coords)}
      finally{await page.keyboard.up('Control')}
    };
    const graph=await page.locator('#graph').boundingBox();
    const {distance,summit,coast}=await page.evaluate(()=>{
      const path=TRACK.points;
      const point=p=>({d:p[4],position:Mountain.ground(p[0],p[1]).toArray()});
      const summit=point(path.reduce((a,b)=>a[2]>b[2]?a:b));
      const coast=point(path[TRACK.photos[43].index]);
      return {distance:path.at(-1)[4],summit,coast};
    });
    const gx=m=>graph.x+42+(Math.round(graph.width)-63)*m/distance,gy=graph.y+graph.height*.5;
    // Pick actual, unobscured points on the current camera projection. Avoid
    // other passes of the trail and the labels that shift with the viewport.
    const target=onTrail=>page.evaluate(onTrail=>{
      const map=sceneMap;
      const path=TRACK.points.map(([x,y,,,d])=>({
        ...map.project(Mountain.ground(x,y),Math.min(5,map.mpp()*.5)),d
      }));
      const bottom=document.querySelector('#viewbar').getBoundingClientRect().top;
      const clear=(x,y)=>[0,-4,4].every(dx=>[0,-4,4].every(dy=>
        document.elementFromPoint(x+dx,y+dy)===map.canvas));
      if(onTrail){
        const length=path.at(-1).d;
        return path.find(({x,y,d,ok})=>ok&&d>length*.75&&d<length*.93&&
          x>50&&x<map.w-125&&y>120&&y<bottom-15&&clear(x,y)&&
          !path.some(p=>Math.abs(p.d-d)>140&&Math.hypot(p.x-x,p.y-y)<12));
      }
      for(let y=200;y<bottom-40;y+=50)for(let x=350;x<map.w-300;x+=55){
        if(!clear(x,y)||path.some(p=>p.ok&&Math.hypot(p.x-x,p.y-y)<50))continue;
        const pos=map.pick(x,y);
        if(pos)return {x,y,position:pos.toArray()};
      }
    },onTrail);
    const expected=km=>page.evaluate(km=>{
      const points=TRACK.points,d=km*1000;
      const j=points.findIndex(v=>v[4]>=d),a=points[j-1],b=points[j],t=(d-a[4])/(b[4]-a[4]);
      return Mountain.ground(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t).toArray();
    },km);
    // Only Ctrl + primary-button drags should rotate the map. Other
    // buttons must neither select a point nor leave an active drag.
    const original=await state();
    for(const button of ['right','middle']){
      await drag(613,370,772,412,button);
      await wait(300);
      assert.deepEqual(await state(),original,button+' drag changed the map');
      assert.ok(await page.locator('#probe').isHidden());
    }
    await page.keyboard.down('Control');
    await page.mouse.click(616,438);
    await page.keyboard.up('Control');await wait(460);
    assert.deepEqual(await state(),original,'Ctrl + click selected a point');
    await page.keyboard.down('Shift');
    await drag(615,363,750,401);
    await page.keyboard.up('Shift');
    const panned=await state();
    close([panned.yaw,panned.pitch],[original.yaw,original.pitch],.0001);
    assert.notDeepEqual(panned.pivot,original.pivot);
    console.log('Mouse controls: right/middle ignored, Shift + left pans');
    await click('#home');await wait(250);
    const peak=page.locator('.pin[aria-label^="记录最高点"]');
    await peak.click();await wait(1300);
    const point=summit.position;
    const stop=await state();
    console.log('Peak',stop);
    assert.equal(stop.km,(summit.d/1000).toFixed(2));
    close(stop.pivot,point);assert.ok(stop.paused);
    await atPixel(point,683,384);
    await peak.dblclick();await wait(1050);
    assert.ok((await state()).range<=550);await atPixel(point,683,384);
    await snap('nav-peak');
    // The compass and the automatic inspection orbit must keep this exact
    // peak, viewing distance, and recorded time throughout a revolution.
    const peakTime=await text('#when'),initial=await state();
    await click('#turnRight');await wait(100);
    close([(await state()).yaw],[initial.yaw+Math.PI/12],.001);
    await click('#turnLeft');await click('#tiltUp');await wait(130);
    close([(await state()).pitch],[initial.pitch+8*Math.PI/180],.001);
    await click('#tiltDown');await wait(120);
    const dial=await page.locator('#north').boundingBox();
    await drag(dial.x+dial.width/2,dial.y+dial.height/2,dial.x+110,dial.y+dial.height/2);
    assert.ok((await state()).yaw>initial.yaw+.6);
    await click('#north');await wait(120);assert.equal((await state()).yaw,0);
    const arrow=await page.locator('#turnLeft').boundingBox();
    await page.mouse.move(arrow.x+arrow.width/2,arrow.y+arrow.height/2);
    await page.mouse.down();await wait(950);await page.mouse.move(990,386);await page.mouse.up();
    const held=await state();assert.ok(held.yaw<-.45);await wait(350);assert.equal((await state()).yaw,held.yaw);
    await ctrlDrag(640,360,760,415);
    const ctrlRotated=await state();
    close(ctrlRotated.pivot,point,.001);assert.ok(ctrlRotated.yaw>held.yaw+.5&&ctrlRotated.pitch<held.pitch);
    await page.selectOption('#spinRate','2');await click('#spin');await wait(760);
    await click('#spin');const paused=await state();assert.ok(paused.yaw>ctrlRotated.yaw+.1);
    assert.equal(await text('#spin'),'继续');await wait(420);assert.equal((await state()).yaw,paused.yaw);
    await page.selectOption('#spinRate','4');await click('#spin');await wait(300);
    await snap('nav-orbit');
    await page.waitForFunction(()=>document.querySelector('#spin span').textContent==='环绕',null,{timeout:16000});
    const turned=await state();close(turned.pivot,point,.001);
    close([turned.yaw,turned.pitch,turned.range],[ctrlRotated.yaw,ctrlRotated.pitch,ctrlRotated.range],.00001);
    assert.equal(await text('#when'),peakTime);assert.ok(turned.paused);
    await atPixel(point,683,384,.01);
    const check=await page.evaluate(()=>{
      const m=sceneMap,base=m.yaw,pitch=m.pitch;
      const pivot=m.center.clone();pivot.y*=m.exag;
      let error=0,clearance=Infinity;
      for(let n=0;n<72;n++){
        m.pitch=.085;m.yaw=base+n*Math.PI/36;m.cameraAt(true);
        const p=m.camera.position;
        error=Math.max(error,Math.abs(p.distanceTo(pivot)-m.dist));
        clearance=Math.min(clearance,p.y-Mountain.sample(p.x,p.z)*m.exag);
      }
      m.yaw=base;m.pitch=pitch;m.cameraAt(true);return {error,clearance};
    });
    assert.ok(check.error<.001&&check.clearance>=19.99);
    console.log('Peak rotation, manual and auto',check);
    await click('#spin');await wait(350);await ctrlDrag(760,390,618,370);
    const manual=await state();await wait(360);assert.equal((await state()).yaw,manual.yaw);
    assert.equal(await text('#spin'),'环绕');close(manual.pivot,point,.001);
    await click('#north');

    await click('[data-map=near]');await wait(350);
    // The peak itself must remain visible for the leader-dot test below.
    const markX=Math.round(gx(summit.d+52));
    const markKm=(markX-gx(0))*distance/(gx(distance)-gx(0))/1000;
    await page.mouse.click(markX,gy);await wait(1200);
    const mark=await state();
    console.log('Profile near summit',mark,await text('#live'),await text('#when'));
    assert.equal(mark.km,markKm.toFixed(2));assert.ok(mark.paused);
    close(mark.pivot,await expected(markKm),1);
    await atPixel(mark.pivot,683,384);
    assert.match(await text('#nearStatus'),/离线/);
    await snap('nav-profile');
    await drag(gx(summit.d-500),gy,markX,gy);
    const scrub=await state();close(scrub.pivot,mark.pivot,3);
    assert.equal(scrub.mode,'free');

    const peakDot=await project(point);
    assert.ok(peakDot.ok&&peakDot.x>0&&peakDot.x<1366&&peakDot.y>0&&peakDot.y<graph.y);
    await page.mouse.click(peakDot.x,peakDot.y);await wait(900);
    close((await state()).pivot,point);
    assert.equal((await state()).km,stop.km);
    await page.mouse.click(markX,gy);await wait(850);
    const recorded=await text('#when');
    await drag(683,384,931,284);
    await page.mouse.click(931,284);await wait(1080);
    close((await state()).pivot,mark.pivot,1);
    assert.equal(await text('#when'),recorded);
    const grabbed=await pick(620,350);
    await drag(620,350,785,405);
    await atPixel(grabbed,785,405);
    const moved=await state();assert.equal(moved.yaw,scrub.yaw);
    await ctrlDrag(775,383,714,337);
    const rotated=await state();
    assert.ok(Math.abs(rotated.yaw-moved.yaw)>.2);
    assert.ok(Math.abs(rotated.pitch-moved.pitch)>.12);
    close(rotated.pivot,moved.pivot);
    for(const delta of [-140,140]){
      const ground=await pick(840,360);
      await page.mouse.move(840,360);await page.mouse.wheel(0,delta);await wait(300);
      await atPixel(ground,840,360);
    }
    await click('#clean');
    const ground=await pick(907,389);
    await page.mouse.dblclick(907,389);await wait(1000);
    const closeup=await state();
    console.log('Double click off route',closeup,await text('#probe'));
    close(closeup.pivot,ground);
    assert.ok(closeup.range<rotated.range);
    assert.equal(closeup.km,scrub.km);
    assert.match(await text('#probe'),/° N.+° E/);
    await snap('nav-terrain');
    await click('#spin');await wait(620);
    const hillside=await state();
    assert.ok(hillside.yaw>closeup.yaw);
    close(hillside.pivot,ground,.01);await atPixel(ground,683,384,.1);
    assert.equal(hillside.km,closeup.km);
    await page.keyboard.press('Escape');assert.equal(await text('#spin'),'环绕');
    await page.mouse.click(683,384);await wait(900);await click('#clearProbe');
    assert.ok(await page.locator('#probe').isHidden());
    await click('#clean');await click('#forest');await wait(300);
    close((await state()).pivot,coast.position);
    assert.equal((await state()).km,(coast.d/1000).toFixed(2));
    assert.match(await text('#live'),/记录\s*-/);
    await click('#compare');await wait(160);
    assert.doesNotMatch(await text('#live'),/地形/);
    await click('#compare');await wait(160);
    assert.match(await text('#live'),/地形/);
    await click('[data-map=relief]');await click('#home');await wait(250);
    const trail=await target(true);
    assert.ok(trail,'No unobscured trail point in the return leg');
    await click('#play');
    await page.mouse.click(trail.x,trail.y);await wait(1320);
    const route=await state();
    console.log('Select trail during playback',route);
    assert.ok(route.paused);assert.ok(Math.abs(Number(route.km)*1000-trail.d)<12);
    assert.ok(await page.locator('#probe').isHidden());
    close(route.pivot,await expected(Number(route.km)),9);
    await atPixel(route.pivot,683,384);

    await page.mouse.click(gx(600),gy);await wait(85);
    await drag(721,380,660,410);
    const takeover=await state();await wait(850);
    close((await state()).pivot,takeover.pivot);
    await page.keyboard.press('r');await wait(200);
    assert.equal((await state()).mode,'overview');
    const terrain=await target(false);
    assert.ok(terrain,'No unobscured terrain point');
    const touch=terrain.position;
    await page.touchscreen.tap(terrain.x,terrain.y);await wait(1260);
    close((await state()).pivot,touch);
    assert.ok(await page.locator('#probe').isVisible());
    await click('[data-map=near]');await wait(300);
    close((await state()).pivot,touch);
    assert.ok(await page.locator('#probe').isVisible());
    await page.keyboard.press('Escape');
    assert.ok(await page.locator('#probe').isHidden());
    assert.deepEqual(errors,[]);
    console.log('PASS');
  } finally {
    await browser.close();
  }
}
test().catch(e=>{console.error(e);process.exitCode=1});
