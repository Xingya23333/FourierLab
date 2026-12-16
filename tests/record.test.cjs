// Run after building the offline HTML. Requires Playwright. ffprobe is optional.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try{
    const file=path.join(__dirname,'../index.html');
    const page=await browser.newPage({viewport:{width:1367,height:769},acceptDownloads:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const downloads=[];
    page.on('download',d=>downloads.push(d));
    await page.goto(pathToFileURL(file).href);
    await page.evaluate(()=>{play(false);s.t=.37;s.pin=1;draw()});
    await page.click('#speed');
    await page.locator('#speedMenu button').last().click();
    const open=async()=>{await page.click('#save');await page.click('#videoExport')};
    const state=()=>page.evaluate(()=>[s.playing,s.t,s.pin,s.speed,s.loop,$('recording').open]);
    const initial=await state();
    assert.deepEqual(initial,[false,.37,1,4,true,false]);
    await open();
    await page.waitForFunction(()=>s.t>.05&&s.t<.15);
    await page.keyboard.press('Escape');
    assert.deepEqual(await state(),initial);
    await open();
    await page.click('#recording button');
    assert.deepEqual(await state(),initial);
    const next=page.waitForEvent('download',{timeout:15000});
    await open();await page.waitForFunction(()=>s.t===1);
    const d=await next,video=await d.path();
    assert.equal(downloads.length,1);
    assert.ok(fs.statSync(video).size>12000);
    assert.match(d.suggestedFilename(),/一圈动画\.(mp4|webm)$/);
    assert.deepEqual(await state(),initial);
    const result=spawnSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=duration,width,height,nb_read_frames,codec_name','-of','json',video],{encoding:'utf8'});
    if(!result.error){
      const [info]=JSON.parse(result.stdout).streams;
      console.log(d.suggestedFilename(),info);
      assert.equal(info.width%2+info.height%2,0);
      assert.ok(+info.nb_read_frames>30);
      if(info.duration)assert.ok(+info.duration>6.2&&+info.duration<8);
    }
    assert.deepEqual(errors,[]);
    console.log('One-cycle recording and cancellation passed.');
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
