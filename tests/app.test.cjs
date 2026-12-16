'use strict';
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path'),assert=require('node:assert/strict'), fs=require('node:fs');
const file=path.resolve(__dirname,'../index.html');
const input=(name,text)=>({name,mimeType:'image/svg+xml',buffer:Buffer.from(text)});
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try{
    const page=await browser.newPage({viewport:{width:1366,height:768},acceptDownloads:true});
    page.setDefaultTimeout(6000);
    const faults=[],requests=[];
    page.on('pageerror',e=>faults.push(e.message));
    page.on('request',req=>{ if(req.url().startsWith('http'))requests.push(req.url()) });
    await page.goto(pathToFileURL(file).href);
    const el=sel=>page.locator(sel);
    const click=sel=>el(sel).click();
    const pause=async()=>{ if(await page.evaluate(()=>s.playing))await click('#play') };
    const upload=async(data,name)=>{
      await el('#file').setInputFiles(data);
      await page.waitForFunction(n=>s.shape.name===n,name);
      await pause();
    };
    const download=async kind=>{
      await click('#save');
      const [d]=await Promise.all([page.waitForEvent('download'),click('[data-export='+kind+']')]);
      assert.equal(await d.failure(),null);
      return fs.readFileSync(await d.path());
    };
    const count=async n=>{
      await el('#count').fill(String(n));await el('#count').press('Enter');
      assert.equal(await page.evaluate(()=>s.m),n);
    };
    assert.equal(await el('#shapeName').innerText(),'奶龙 · 纯外轮廓');
    await click('[data-step="2"]');
    await page.waitForTimeout(200);await pause();
    const pre=await page.evaluate(()=>s.t);
    await click('#play');await page.waitForTimeout(350);await pause();
    assert.ok(await page.evaluate(t=>s.t>t,pre));
    await el('#time').focus();await page.keyboard.press('End');
    assert.equal(await page.evaluate(()=>s.t),1);
    await click('#reset');await pause();
    assert.ok(await page.evaluate(()=>s.t<.1));
    await click('#speed');await el('#speedMenu button').last().click();
    await click('#loop');
    await page.evaluate(()=>{s.t=.997});
    await click('#play');await page.waitForFunction(()=>!s.playing&&s.t===1);
    await click('#loop');
    for(const layer of ['circles','arrows','reference','trace']){
      await click('[data-layer='+layer+']');
      assert.equal(await page.evaluate(k=>s.layers[k],layer),false);
      await click('[data-layer='+layer+']');
    }
    await click('#in');assert.equal(await el('#fit').innerText(),'125%');
    await click('#fit');assert.equal(await el('#fit').innerText(),'100%');
    await count(1);await click('#more');assert.equal(await page.evaluate(()=>s.m),2);
    await click('#less');await click('[data-num="5"]');
    const a=await page.evaluate(()=>current().rms);
    await click('[data-num="101"]');assert.ok(await page.evaluate(()=>current().rms)<a);
    await click('[data-num="all"]');assert.ok(await page.evaluate(()=>current().rms)<1e-9);
    await el('#samples').selectOption('16384');
    assert.equal(await page.evaluate(()=>s.m),16384);
    assert.ok(await page.evaluate(()=>current().rms)<1e-9);
    await el('#samples').selectOption('256');await click('[data-num="5"]');
    await el('#mode').selectOption('frequency');
    assert.deepEqual(await page.evaluate(()=>current().selected.map(c=>c.k)),[0,1,-1,2,-2]);
    await click('#showData');await el('#findK').fill('-128');await click('#locate');
    assert.equal(await el('#detailRows tr.chosen td').first().textContent(),'-128');
    await click('#detailRows tr.chosen button');assert.equal(await page.evaluate(()=>s.pin),-128);
    assert.equal(await page.evaluate(()=>s.m),256);
    await click('#showData');await click('[data-tab=sample]');await click('#next');
    await el('#detailRows tr').first().click();assert.equal(await page.evaluate(()=>s.t),40/256);
    await click('#combination');assert.equal((await el('#expression').textContent()).split('\n').length,256);
    await page.keyboard.press('Escape');
    for(let j=0;j<8;j++){
      await click('#choose');await el('#shapeMenu button').nth(j).click();await pause();
      assert.ok(await page.evaluate(()=>current().rms)<1e-9);
    }
    await upload(input('two.svg','<svg xmlns="http://www.w3.org/2000/svg"><circle cx="7" cy="9" r="40"/><path d="M100 100h10 M100 120v20"/></svg>'),'two.svg');
    assert.equal(await page.evaluate(()=>s.items.length),3);
    await click('[data-num="5"]');
    const csv=(await download('coeff')).toString('utf8').trim().split(/\r?\n/);
    assert.equal(csv.length,769);
    const rows=csv.slice(1).map(line=>line.split(',').map(Number));
    assert.equal(rows[0][4],0);assert.ok(Math.hypot(rows[0][5]-7,rows[0][6]+9)<1e-10);
    assert.equal(rows[2][4],-1);assert.ok(Math.abs(rows[2][5]-40)<1e-10);
    assert.ok(Math.abs(rows[2][6])<1e-10);
    assert.equal(rows.filter(r=>r[10]).length,15);
    const samples=(await download('sample')).toString('utf8').trim().split(/\r?\n/);
    assert.equal(samples.length,csv.length);
    const formulas=(await download('formula')).toString('utf8');
    assert.equal((formulas.match(/exp\(/g)||[]).length,12);
    const lines=formulas.split('路径 ').slice(1);
    assert.equal(lines.length,3);
    const expr=/\(([\d+e.-]+) ([+-]) ([\d+e.-]+)i\)(?: \* exp\(2πi \* \((-?\d+)\) \* t\))?/g;
    lines.forEach((block,i)=>{
      const terms=[...block.matchAll(expr)];
      assert.equal(terms.length,5);
      for(let j=0;j<256;j+=13){
        let x=0,y=0;
        for(const [,re,sign,im,k] of terms){
          const a=+re,b=(sign==='-'?-1:1)*im,angle=2*Math.PI*Number(k||0)*j/256;
          x+=a*Math.cos(angle)-b*Math.sin(angle);y+=b*Math.cos(angle)+a*Math.sin(angle);
        }
        const values=samples[1+i*256+j].split(',').map(Number);
        assert.ok(Math.hypot(values[7]-x,values[8]-y)<1e-9);
      }
    });
    const svg=await download('svg');assert.equal(svg.toString().match(/<path/g).length,3);
    const png=await download('png');assert.equal(png.toString('ascii',1,4),'PNG');
    await click('#choosePath');await el('#pathList button').nth(1).click();
    await click('#choosePath');await click('#solo');
    assert.equal((await download('coeff')).toString().trim().split('\n').length,257);
    assert.equal(await page.evaluate(()=>s.solo&&current().path.closed===false),true);
    await upload(input('export.svg',svg.toString()),'export.svg');
    assert.equal(await page.evaluate(()=>s.items.length),3);
    await el('#file').setInputFiles(input('bad.svg','<svg><image href="https://invalid.example/image"/></svg>'));
    await page.waitForFunction(()=>!$('toast').hidden&&$('toast').textContent.includes('没有可用轮廓'));
    assert.equal(await page.evaluate(()=>s.shape.name),'export.svg');
    await el('#samples').selectOption('2048');await click('[data-num="all"]');
    for(const arg of process.argv.slice(2)){
      await upload(path.resolve(arg),path.basename(arg));
      const stats=await page.evaluate(()=>({
        n:s.n,paths:s.items.length,
        maxError:Math.max(...s.items.map(p=>Math.max(...p.samples.x.map((_,i)=>sampleRow(p,i)[6]))))
      }));
      console.log(arg,stats);assert.ok(stats.maxError<1e-9);
      assert.equal((await download('coeff')).toString('utf8').trim().split(/\r?\n/).length,stats.paths*stats.n+1);
    }
    await click('#showBars');
    for(const [width,height] of [[320,640],[375,812],[768,1024],[1024,768],[1280,720],[1440,900],[1920,1080]]){
      await page.setViewportSize({width,height});await page.waitForTimeout(120);
      const layout=await page.evaluate(()=>({
        width:document.documentElement.scrollWidth,canvas:screenEl.clientHeight,rows:$('topTable').clientHeight
      }));
      assert.equal(layout.width,width);assert.ok(layout.canvas>270&&layout.rows>80);
    }
    assert.deepEqual(faults,[]);assert.deepEqual(requests,[]);
    console.log('App tests passed: playback, seeking, live controls, data tabs, N=16384, eight examples, five downloads, multi-path SVG round trip, numerical agreement, mobile layout and offline operation.');
  }finally{ await browser.close() }
})().catch(err=>{console.error(err);process.exitCode=1});
