'use strict';
// node tools/analysis-test.cjs [--bundle]  ·  Chromium/Edge, no server or network.
const assert = require('node:assert/strict');
const {existsSync} = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const bundle = process.argv.includes('--bundle');
const file = bundle ? '五指山十峰-离线.html' : 'index.html';

async function test() {
  const browser = await chromium.launch({
    executablePath: process.env.BROWSER_PATH || (existsSync(edge) ? edge : undefined),
    args: ['--enable-unsafe-swiftshader']
  });
  try {
    const p = await browser.newPage({viewport:{width:1366,height:768},hasTouch:true,offline:true});
    p.setDefaultTimeout(20000);
    const errors = [], requests = [];
    const url = pathToFileURL(path.resolve(__dirname,'..',file)).href;
    p.on('request', r => {
      const address = r.url();
      if (/^https?:/.test(address) || (bundle && address.startsWith('file:') && address !== url)) {
        requests.push(address.split('?')[0].slice(0,160));
      }
    });
    p.on('pageerror', e => errors.push(e.message));
    p.on('console', e => { if(e.type()==='error') errors.push(e.text().slice(0,250)) });
    const snap = async name => {
      if(process.env.NAV_SHOTS) await p.screenshot({
        path:path.join(process.env.NAV_SHOTS,'analysis-'+(bundle?'bundle-':'')+name+'.jpg'),quality:91
      });
    };
    const settle = () => p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
    const state = () => p.evaluate(()=>({
      center:window.testMap.center.toArray(), yaw:window.testMap.yaw,
      pitch:window.testMap.pitch, range:window.testMap.dist,
      style:window.testMap.unif.style.value, mode:document.querySelector('#mode').value,
      km:document.querySelector('#mileage').textContent, when:document.querySelector('#when').textContent,
      layer:document.querySelector('[data-map].active').dataset.map
    }));
    const report = p.locator('dialog#analysis'), image = p.locator('dialog#analysisImage');
    const body = report.locator('#analysisBody'), nav = report.locator('#analysisNav button');
    const sections = body.locator('section[id]');
    async function checkLayout() {
      const issues = await p.evaluate(()=>{
        const result = [];
        for (const id of ['analysis','analysisClose','analysisFull','analysisBody']) {
          const el = document.getElementById(id), r = el.getBoundingClientRect();
          if (!r.width || !r.height || r.left < -1 || r.top < -1 ||
              r.right > innerWidth+1 || r.bottom > innerHeight+1) result.push(id+' outside viewport');
          if (id==='analysisBody' && el.scrollWidth>el.clientWidth+2) result.push('horizontal overflow');
        }
        return result;
      });
      assert.deepEqual(issues,[]);
    }
    await p.goto(url);
    await p.locator('#loading').waitFor({state:'hidden'});
    // Capture a non-default map view so a reset on close cannot pass unnoticed.
    await p.evaluate(()=>{
      const render=Mountain.prototype.render;
      Mountain.prototype.render=function(){
        window.testMap=this;
        Mountain.prototype.render=render;
        return render.call(this);
      };
    });
    await p.locator('[data-map=satellite]').click();
    await p.waitForFunction(()=>!!window.testMap);
    const graph=await p.locator('#graph').boundingBox();
    const total=await p.evaluate(()=>TRACK.points.at(-1)[4]);
    await p.mouse.click(graph.x+42+(Math.round(graph.width)-63)*11750/total,graph.y+graph.height/2);
    await p.waitForFunction(()=>document.querySelector('#mileage').textContent==='11.75');
    await p.locator('#turnRight').click();
    await settle();
    for (const mobile of [false,true]) {
      if(mobile) await p.setViewportSize({width:375,height:667});
      await settle();
      const before=await state(),kind=mobile?'mobile':'desktop';
      assert.equal(before.layer,'satellite');
      const activate = loc=>mobile?loc.tap():loc.click();
      const entry = p.locator('#openAnalysis');
      assert.ok(await entry.evaluate(el=>{
        const r=el.getBoundingClientRect();
        return r.left+r.width/2>innerWidth/2 && r.top<innerHeight/4 &&
          el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
      }),'entry is not accessible in the top right');
      await activate(entry);
      await report.waitFor({state:'visible'});
      await settle();
      assert.equal(await sections.count(),10);
      assert.equal(await nav.count(),10);
      assert.equal(new Set(await sections.evaluateAll(nodes=>nodes.map(n=>n.id))).size,10);
      assert.ok(await body.evaluate(el=>el.scrollHeight>el.clientHeight));
      await checkLayout();
      await snap(kind);
      // Force decoding, including lazy images below the fold, while fully offline.
      const photos=await body.locator('img').evaluateAll(async nodes=>{
        for(const el of nodes){
          el.loading='eager';
          await el.decode();
          if(!el.naturalWidth || !el.naturalHeight) throw Error('Invalid illustration: '+el.alt);
        }
        return nodes.length;
      });
      assert.ok(photos>0);
      const jump=async index=>{
        await activate(nav.nth(index));
        await p.waitForFunction(i=>{
          const viewport=document.querySelector('#analysisBody').getBoundingClientRect();
          const item=document.querySelectorAll('#analysisBody section[id]')[i].getBoundingClientRect();
          return Math.min(viewport.bottom,item.bottom)-Math.max(viewport.top,item.top)>35;
        },index);
      };
      await jump(1);
      const totals=await report.locator('#chapter2 dd').allTextContents();
      assert.deepEqual(totals.slice(0,3),['12:51:30','22:05:35','34:57:05']);
      await jump(2);
      assert.equal(await report.locator('tbody tr').count(),11);
      await jump(3);
      assert.match(await report.locator('#budgetGraphic').textContent(),/16:51:30/);
      const start=report.locator('#startModel'),pace=report.locator('#effortModel');
      const arrivals=report.locator('#modelTimes li b');
      assert.equal(await arrivals.count(),12);
      assert.equal(await arrivals.last().textContent(),'21:22');
      await start.fill('15:30');
      assert.equal(await arrivals.last().textContent(),'次日 06:22');
      await pace.selectOption('80');
      assert.match(await report.locator('#budgetGraphic').textContent(),/14:17:12/);
      await start.fill('06:30');
      await pace.selectOption('100');
      await jump(7);
      const item=report.locator('#gearList label').first();
      await activate(item);
      assert.match(await report.locator('#gearProgress').textContent(),/1 \/ 12/);
      await activate(report.locator('#resetGear'));
      assert.match(await report.locator('#gearProgress').textContent(),/0 \/ 12/);
      await jump(8);
      assert.equal(await report.locator('#analysisNav [aria-current]').getAttribute('aria-controls'),'chapter9');
      assert.ok(await report.locator('#chapter9 svg text').evaluateAll(nodes=>nodes.every(el=>{
        const {x,y,width,height}=el.getBBox();
        const box=el.ownerSVGElement.viewBox.baseVal;
        return x>=0 && y>=0 && x+width<=box.width && y+height<=box.height;
      })),'A village or peak label was clipped');
      assert.ok(await body.evaluate(el=>el.scrollTop>0));
      await jump(0);
      if(!mobile) {
        const full=p.locator('#analysisFull');
        await full.click();
        await p.locator('#analysis.expanded').waitFor({state:'visible'});
        await checkLayout();
        await snap('expanded');
        await full.click();
        await p.locator('#analysis.expanded').waitFor({state:'detached'});
      }
      await activate(body.locator('button.analysisZoom').first());
      await image.waitFor({state:'visible'});
      assert.ok(await image.locator('img').first().evaluate(async el=>{await el.decode();return el.naturalWidth>0}));
      await snap(kind+'-image');
      await activate(image.locator('img'));
      assert.equal(await image.locator('#analysisPan.actual').count(),1);
      await p.keyboard.press('Escape');
      await image.waitFor({state:'hidden'});
      assert.ok(await report.isVisible(),'Escape closed the report as well as the image');
      if(mobile) await activate(p.locator('#analysisClose'));
      else await p.keyboard.press('Escape');
      await report.waitFor({state:'hidden'});
      await settle();
      assert.deepEqual(await state(),before,'Analysis changed the map view or the selected track point');
      console.log(file,kind,photos,'illustrations, navigation and map restoration OK');
    }
    await p.locator('#play').tap();
    const kmNow=await p.locator('#mileage').textContent();
    await p.waitForFunction(k=>document.querySelector('#mileage').textContent!==k,kmNow);
    await p.locator('#openAnalysis').tap();
    const stopped=await state();
    await p.keyboard.press('End');
    await p.waitForFunction(()=>document.querySelector('#analysisBody').scrollTop>0);
    await p.waitForTimeout(350);
    assert.deepEqual(await state(),stopped,'Playback ran behind the dialog or intercepted End');
    await p.keyboard.press('Escape');
    await p.waitForFunction(k=>document.querySelector('#mileage').textContent!==k,stopped.km);
    console.log('Playback paused while reading and resumed on close');
    assert.deepEqual(errors,[]);
    assert.deepEqual(requests,[]);
    console.log('PASS');
  } finally {
    await browser.close();
  }
}
test().catch(e=>{console.error(e);process.exitCode=1});
