'use strict';
// Build the single-file application first, then run this script with Playwright.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({
    headless: true, ...(process.platform === 'win32' ? {channel:'msedge'} : {})
  });
  try {
    const page = await browser.newPage({viewport:{width:1366,height:768}});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(5500);
    const click = selector => page.locator(selector).click();
    const row = k => '#bankSpace .disc[data-k="'+k+'"]';
    const keys = () => page.evaluate(() => current().selected.map(c=>c.k));
    const enter = async (selector,value) => {
      const field = page.locator(selector);
      await field.fill(String(value));
      await field.press('Enter');
    };
    const go = (stage,fraction) => page.evaluate(([step,t])=>Lesson.go(step,false,t),[stage,fraction]);
    const verifyProjection = async k => {
      const result = await page.evaluate(() => {
        const model = Lesson.projection;
        const c = getCoeff(current(), model.k);
        const avg = Projection.value(model,1);
        return [Lesson.stage,model.k,avg.count,Math.hypot(c.re-avg.re,c.im-avg.im)];
      });
      assert.deepEqual(result.slice(0,3), [0,k,2048]);
      assert.ok(result[3] < 1e-9);
    };
    const verifyJoin = async () => {
      // Every landing point must be the previous point plus its phasor at t=0.
      const result = await page.evaluate(() => {
        const list = current().selected, points = Lesson.positions;
        let maxErr = 0;
        for (let i=0;i<list.length;i++) {
          const origin = i===0 ? {x:0,y:0} : points[i-1];
          const {amp,phase} = list[i];
          maxErr=Math.max(maxErr,Math.hypot(points[i].x-origin.x-amp*Math.cos(phase),
            points[i].y-origin.y-amp*Math.sin(phase)));
        }
        const end=points.at(-1), start=Fourier.at(list,0);
        return [points.length===list.length, maxErr, Math.hypot(end.x-start.x,end.y-start.y)];
      });
      assert.equal(result[0],true);
      assert.ok(result[1]<1e-9 && result[2]<1e-9);
    };
    await page.goto(pathToFileURL(path.join(__dirname,'../index.html')).href);
    await go(0,.37);
    assert.match(await page.locator('#shapeName').innerText(), /奶龙.*纯外轮廓/);
    assert.deepEqual(await page.evaluate(()=>[s.low,s.high,s.n,s.m,s.items.length]),[-32,32,2048,65,1]);
    await verifyProjection(-1);
    await verifyJoin();
    const resume=await page.evaluate(()=>{
      Lesson.go(1,false,.73);
      const item=document.querySelector('.disc[data-index="38"]');
      item.click();
      const before=Lesson.attached;
      s.t+=.001;draw();
      return [before,Lesson.attached];
    });
    assert.deepEqual(resume,[37,37]);
    await go(0,.37);
    const discs=await page.locator('#bankSpace .disc').evaluateAll(nodes=>nodes.map(b=>{
      const c=current().selected[+b.dataset.index];
      return [c.k,...Array.from(b.querySelectorAll('span'),x=>parseFloat(x.textContent)),
        c.amp,c.phase*180/Math.PI,Number(b.querySelector('g').getAttribute('transform').slice(7,-1))];
    }));
    assert.ok(discs.length>3 && discs.length<64);
    assert.deepEqual(discs[0].slice(0,4),[-1,-1,175.99,79.38]);
    for (const [k,label,r,angle,amplitude,phase,rotation] of discs) {
      assert.equal(label,k);
      assert.ok(Math.abs(r-amplitude)<=.0051 && Math.abs(angle-phase)<=.0051);
      assert.ok(Math.abs(phase+rotation)<1e-9); // SVG's vertical axis points down.
    }
    await click('#dc');
    await verifyProjection(0);
    await click(row(2));
    await verifyProjection(2);
    await go(0,1);
    assert.match(await page.locator('#stageLead').innerText(), /2048/);
    await enter('#lowK',-4);
    await enter('#highK',2);
    assert.deepEqual(await keys(),[0,-1,1,-2,2,-3,-4]);
    assert.equal(await page.locator('#bankSpace .disc').count(),6);
    await verifyJoin();
    await click('[data-step="1"]');
    await click(row(-2));
    assert.deepEqual(await page.evaluate(()=>[Lesson.stage,Lesson.attached,s.playing]),[1,2,false]);
    assert.equal(await page.locator(row(-2)).getAttribute('aria-current'),'true');
    assert.ok(await page.evaluate(()=>{
      const ctx=$('transfer').getContext('2d');
      return ctx.getImageData(0,0,ctx.canvas.width,ctx.canvas.height).data.some(x=>x>0);
    }));
    await go(1,1);
    assert.equal(await page.evaluate(()=>Lesson.attached),6);
    await click('[data-step="2"]');
    await go(2,.25);
    await click(row(-3));
    assert.equal(await page.evaluate(()=>s.pin),-3);
    assert.equal(await page.locator(row(-3)+' .now').getAttribute('visibility'),'visible');
    const direction = await page.evaluate(()=>{
      const node=document.querySelector('.disc[data-k="-3"] .now');
      const angle=Number(node.getAttribute('transform').slice(7,-1))*Math.PI/180;
      const v=Fourier.at([getCoeff(current(),-3)],s.t);
      return Math.cos(angle+Math.atan2(v.y,v.x));
    });
    assert.ok(Math.abs(1-direction)<1e-10);
    await click('#recalc'); await verifyProjection(-3);
    await enter('#lowK',0); await enter('#highK',0);
    assert.deepEqual(await keys(),[0]);
    await go(1,.55);await verifyJoin();
    assert.equal(await page.locator('#bankSpace .disc').count(),0);
    await go(2,.6);
    await click('[data-num="21"]');
    await click('#choose');
    await page.locator('#shapeMenu button').filter({hasText:/奶龙.*细节/}).first().click();
    await go(0,.1);
    assert.equal(await page.evaluate(()=>s.items.length),14);
    await click('#choosePath');await page.locator('#pathList button').nth(1).click();
    assert.equal(await page.evaluate(()=>s.index),1);
    await verifyProjection(-1);await verifyJoin();
    await click('#choose');await page.locator('#shapeMenu button').first().click();
    await go(0,0);
    await page.locator('#samples').selectOption('16384');
    await click('[data-num="all"]');
    await page.evaluate(()=>{$('bankScroll').scrollTop=$('bankScroll').scrollHeight});
    await page.locator(row(-8192)).waitFor({state:'visible'});
    assert.ok(await page.locator('#bankSpace .disc').count()<50);
    await click(row(-8192));
    assert.equal(await page.evaluate(()=>Lesson.projection.k),-8192);
    await go(1,1);
    assert.equal(await page.evaluate(()=>Lesson.attached),16383);
    await verifyJoin();
    // Test the real play loop at both transitions without waiting through each complete stage.
    await click('[data-num="5"]');
    for(const next of [1,2]){
      await page.evaluate(i=>{s.speed=4;Lesson.go(i-1,true,.999)},next);
      await page.waitForFunction(i=>Lesson.stage===i && s.playing && s.t>0,next);
    }
    assert.deepEqual(errors,[]);
    console.log('Lesson passed: signed interval, DC, projection, dial angles, landing positions, progress, automatic transitions, 14 paths and 16384-point list.');
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1});
