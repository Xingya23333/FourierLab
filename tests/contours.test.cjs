// Run with Node and Playwright installed: node tests/contours.test.cjs [extra.svg ...]
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

(async () => {
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.BROWSER_CHANNEL ? {channel:process.env.BROWSER_CHANNEL}
      : process.platform === 'win32' ? {channel:'msedge'} : {})
  });
  try {
    const page = await browser.newPage();
    const requests = [], pageErrors = [];
    page.on('pageerror', e => pageErrors.push(e.message));
    await page.route('**/*', route => { requests.push(route.request().url()); return route.abort(); });
    await page.addScriptTag({path:path.resolve(__dirname,'../src/contours.js')});
    const results = await page.evaluate(() => {
      const {parse,sample} = window.Contour;
      const svg = content => parse('<svg viewBox="0 0 200 100">'+content+'</svg>');
      const one = content => svg(content).paths[0];
      const ok = (cond,msg) => { if (!cond) throw new Error(msg || 'assertion failed'); };
      const close = (a,b,eps=1e-8) => ok(Math.abs(a-b) <= eps, a+' != '+b+' ± '+eps);
      const check = (p,xy,eps=1e-8) => {
        const {x,y} = sample(p,xy.length);
        ok(x instanceof Float64Array && y instanceof Float64Array);
        xy.forEach(([a,b],i) => { close(x[i],a,eps); close(y[i],b,eps); });
      };

      const square = [[0,0],[10,0],[10,10],[0,10]];
      for (const shape of ['<rect width="10" height="10"/>','<polygon points="0,0 10,0 10,10 0,10"/>',
        '<path d="M0 0 1e1,0v10h-10Z"/>','<polyline points="0 0 10 0 10 10 0 10 0 0"/>']) {
        const p = one(shape);
        ok(p.closed); close(p.length,40); check(p,square);
      }
      const f = svg('<path id="two" d="M0 0l10 0m5 2 0 20"/>').paths;
      ok(f.length === 2 && f[0].name !== f[1].name && f.every(p => !p.closed));
      close(f[0].length,20); close(f[1].length,10);
      check(f[0],[[15,2],[15,12],[15,22],[15,12]]);
      check(f[1],[[0,0],[4,0],[8,0],[8,0],[4,0]]);
      const second = svg('<path d="m5 2l1 0 0 1z m3-4h50"/>').paths[0];
      check(second,[[8,-2],[58,-2]]);
      const rect = one('<rect x="2" y="3" width="10" height="6" rx="2"/>');
      close(rect.length,16+4*Math.PI,2e-5);
      check(rect,[[4,3],[10,9]],1e-5);
      const line = one('<line x1="1in" x2="25.4mm" y2="50%"/>');
      check(line,[[96,0],[96,50]]);

      const use = one('<defs><path id="a" d="M0 0H10V10"/></defs><g transform="translate(5,6) scale(2,3)">'+
        '<use transform="matrix(1 0 0 1 -1 1)" x="1" y="2" href="#a"/></g>');
      close(use.length,50);
      check(use,[[5,15],[15,15],[25,15],[25,25],[25,35],[25,45],[25,35],[25,25],[25,15],[15,15]]);
      const symbol = one('<symbol id="a" viewBox="0 0 5 5"><line x2="5" y2="5"/></symbol>'+
        '<use x="3" y="4" width="40" height="20" href="#a"/>');
      check(symbol,[[13,4],[33,24]]);
      check(one('<line transform="rotate(90 1 1)" x1="1" y1="1" x2="4" y2="1"/>'),[[1,1],[1,4]]);
      const circle = one('<circle r="10" transform="translate(2 4) scale(-2 2)"/>');
      close(circle.length,Math.PI*40);
      check(circle,[[-18,4],[2,24],[22,4],[2,-16]]);
      for (const text of ['<circle r="10" transform="scale(2 1)"/>','<ellipse rx="20" ry="10"/>',
        '<path d="M20,0A20 10 0 01-20 0a20 10 0 0140 0Z"/>']) {
        const p = one(text);
        close(p.length,96.884482205477,1e-4);
        check(p,[[20,0],[0,10],[-20,0],[0,-10]],4e-5);
      }
      const reparam = one('<path d="M0 0 C100 0 -100 0 0 0"/>');
      close(reparam.length,200/Math.sqrt(3),1e-3);

      // Compare mixed commands against a separate geometry implementation.
      let maxDiff = 0;
      for (const d of ['M2,1 Q2 9 7 7 t9 6T14 4Q21 0 20 1Z',
        'M0 0 C-10 1 11 12 15 5 s20 1 3 6 S14 1 1 10Z',
        'M10 7 a20 15 28 0 0 34 12 L3 30 A13 22 -40 1 1 21 0Z',
        'M1,5a2,2,0,1,1,4,0a2,2,0,1,1,-4,0Z']) {
        const path = document.createElementNS('http://www.w3.org/2000/svg','path');
        path.setAttribute('d',d);
        const len = path.getTotalLength();
        const curve = one('<path d="'+d+'"/>');
        close(curve.length,len,0.002*len);
        const {x,y} = sample(curve,256);
        for(let i=0;i<256;i++){
          const p = path.getPointAtLength(i/256*len);
          const diff = Math.hypot(p.x-x[i],p.y-y[i]);
          maxDiff = Math.max(maxDiff,diff);
          ok(diff < len*0.001,'native path discrepancy: '+d+' at '+i+' by '+diff);
        }
      }

      window.__testFired = 0;
      const injection = parse('<?xml-stylesheet type="text/css" href="https://invalid.example/fake.css"?>'+
        '<!DOCTYPE svg SYSTEM "https://invalid.example/a.dtd">'+
        '<svg xmlns="http://www.w3.org/2000/svg" onload="window.__testFired++">'+
        '<style>@import url(https://invalid.example/a.css);</style>'+
        '<script>window.__testFired++</script><image href="https://invalid.example/a.png"/>'+
        '<use href="https://invalid.example/a.svg#id"/><use id="u" href="#u"/>'+
        '<foreignObject><img xmlns="http://www.w3.org/1999/xhtml" src="https://invalid.example/b.png"/></foreignObject>'+
        '<g style="display:none"><path d="M1 1 2 2"/></g><path d="M1 1H21"/></svg>');
      ok(injection.paths.length === 1 && injection.warnings.length);
      for(const bad of ['','<svg></svg>','<SVG/>','<svg><path d="M0 0H"/></svg>',
        '<svg><path d="M0 0A20 10 0 2 1 10 10"/></svg>',
        '<!DOCTYPE svg [<!ENTITY e SYSTEM "https://invalid.example/a">]><svg>&e;</svg>']) {
        let error;
        try { parse(bad); } catch(e) { error = e; }
        ok(error && /[\u4e00-\u9fff]/.test(error.message), 'missing localized error');
      }
      return {maxDiff};
    });
    assert.equal(await page.evaluate(() => window.__testFired),0);
    assert.deepEqual(requests,[]);
    assert.deepEqual(pageErrors,[]);
    console.log('Contours: geometry, length, periodicity, transforms and safety passed.', results);
    for(const file of process.argv.slice(2)) {
      const stats = await page.evaluate(s => {
        const {paths,warnings} = Contour.parse(s);
        for (const p of paths) {
          const {x,y} = Contour.sample(p,2048);
          if (![...x,...y].every(Number.isFinite)) throw new Error('invalid sample');
        }
        return {paths:paths.length,closed:paths.filter(p => p.closed).length, longest:paths[0].length,warnings};
      },fs.readFileSync(file,'utf8'));
      console.log(file,stats);
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
