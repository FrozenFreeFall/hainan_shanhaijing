'use strict';
// Exercise the fixed HTML snapshot without any network connection.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {existsSync}=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const edge='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
(async()=>{
  const browser=await chromium.launch({
    executablePath:process.env.BROWSER_PATH||(existsSync(edge)?edge:undefined),
    args:['--enable-unsafe-swiftshader']
  });
  try{
    const p=await browser.newPage({viewport:{width:1366,height:768},offline:true,hasTouch:true});
    p.setDefaultTimeout(12000);
    const errors=[],network=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,240))});
    p.on('request',r=>{if(/^https?:/.test(r.url()))network.push(new URL(r.url()).hostname)});
    const click=s=>p.locator(s).click(),wait=ms=>p.waitForTimeout(ms);
    const snap=async name=>{
      if(process.env.NAV_SHOTS)await p.screenshot({path:path.join(process.env.NAV_SHOTS,'context-'+name+'.jpg'),quality:90});
    };
    await p.goto(pathToFileURL(path.resolve(__dirname,'..','index.html')).href);
    await p.locator('#loading').waitFor({state:'hidden'});
    const data=await p.evaluate(()=>JSON.parse(document.querySelector('#amapContext').textContent));
    assert.ok(data.places.some(x=>x[0]==='水满乡'));
    assert.ok(data.roads.some(x=>x[0]==='583县道'));
    for(const [,line] of data.roads){
      assert.ok(line.length>1);
      for(const [x,y] of line)assert.ok(x>109.61&&x<109.826&&y>18.84&&y<18.971);
    }
    const visible=group=>p.locator('.geoTag.'+group+':visible');
    assert.ok(await visible('village').count()>0&&await visible('road').count()>0);
    const first=visible('village').first();
    const name=await first.innerText();
    await first.click();await wait(1550);
    assert.match(await p.locator('#probePlace').innerText(),new RegExp(name));
    assert.equal(await p.locator('#mileage').innerText(),'0.00');
    await click('#home');await wait(300);
    await click('#around');await wait(180);await snap('nearby');
    const rows=p.locator('.aroundItems button');
    const list=await rows.allTextContents();console.log('Nearest',list.slice(0,6));
    assert.ok(list[0].includes('方龙村'));
    assert.equal(list.length,data.places.filter(x=>x[1]!=='设施').length);
    for(const key of ['village','road','service']){
      await click('#'+key+'Check');await wait(180);
      assert.equal(await visible(key).count(),0);
    }
    await click('#close');await wait(250);await snap('hidden');
    await click('#around');
    for(const key of ['village','road','service'])await click('#'+key+'Check');
    const tab=g=>click('.aroundTabs [data-group="'+g+'"]');
    await tab('road');console.log('Roads',await rows.allTextContents());
    await rows.filter({hasText:'583县道'}).click();await wait(1450);
    assert.match(await p.locator('#probePlace').innerText(),/583县道/);
    await snap('county');
    await click('#around');await tab('village');
    await rows.filter({hasText:'方龙村'}).click();await wait(1350);await snap('village');
    const tag=await p.locator('#probePlace').innerText();
    assert.match(tag,/方龙村/);
    await click('[data-map=satellite]');await wait(220);
    await p.keyboard.down('Control');await p.mouse.move(715,332);await p.mouse.down();
    await p.mouse.move(950,440,{steps:4});await p.mouse.up();await p.keyboard.up('Control');
    await wait(400);await snap('satellite');
    assert.equal(await p.locator('#probePlace').innerText(),tag);
    await click('#around');await tab('service');
    await rows.filter({hasText:'水满客运站'}).first().click();await wait(1300);
    assert.match(await p.locator('#probePlace').innerText(),/水满客运站/);
    await click('#home');await p.keyboard.press('End');await wait(1150);
    await click('#around');await tab('village');await wait(200);
    console.log('Endpoint',(await rows.allTextContents()).slice(0,4));
    assert.match(await rows.first().innerText(),/也裕/);
    await p.setViewportSize({width:375,height:667});await wait(300);await snap('mobile');
    await rows.first().tap();await wait(1150);
    assert.equal(await p.locator('#mileage').innerText(),'18.08');
    assert.equal(await p.locator('#panel').isVisible(),false);
    assert.equal(await p.locator('#probePlace').isVisible(),true);
    await snap('east');
    console.log('Network',network,'Errors',errors);
    assert.deepEqual(network,[]);assert.deepEqual(errors,[]);
    console.log('PASS');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
