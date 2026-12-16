'use strict';
// Only copy pixels from the drawing canvas. No display, camera or audio access.
(() => {
  const button=$('videoExport');
  const formats=window.MediaRecorder?.isTypeSupported && screenEl.captureStream
    ? ['video/mp4;codecs=avc1','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm']
      .filter(type=>MediaRecorder.isTypeSupported(type)) : [];
  const ext=type=>type.startsWith('video/mp4')?'mp4':'webm';
  if(!formats.length){button.hidden=true;return}
  $('videoType').textContent=ext(formats[0]).toUpperCase();
  button.title='按当前倍速导出第三步的完整一圈，仅包含绘图画布';

  const style=document.createElement('style');
  style.textContent=`
    #recording{position:fixed;inset:auto auto 18px 50%;transform:translateX(-50%);margin:0;width:min(410px,94vw);padding:13px 16px;border-radius:12px;background:#181f29;box-shadow:0 12px 44px #0008}
    #recording::backdrop{background:transparent;backdrop-filter:none}
    #recording[open]{display:flex;align-items:center;gap:12px}
    #recording div{flex:1;font-variant-numeric:tabular-nums}
    #recording progress{width:100%;display:block;height:5px;accent-color:var(--yellow);margin:8px 0}
    #recording small{font-size:12px;color:#b6c1d1}
  `;
  document.head.append(style);
  const box=document.createElement('dialog');
  box.id='recording';
  box.setAttribute('aria-label','正在导出一圈动画');
  box.innerHTML='<div><span></span><progress max="1" value="0" aria-label="导出进度"></progress><small>只录制绘图画布，请保持窗口可见。</small></div><button class="btn">取消</button>';
  document.body.append(box);
  const cancelButton=box.querySelector('button'),label=box.querySelector('span'),bar=box.querySelector('progress');
  let active=false;

  button.onclick=()=>{
    if(active||!current())return;
    closeMenu();
    const original={t:s.t,playing:s.playing};
    const duration=1000*s.duration/s.speed, total=duration+900;
    // Even dimensions are required by common H.264 encoders.
    const cv=document.createElement('canvas');
    const ratio=Math.min(1,1920/screenEl.width,1080/screenEl.height);
    cv.width=Math.max(2,2*Math.round(screenEl.width*ratio/2));
    cv.height=Math.max(2,2*Math.round(screenEl.height*ratio/2));
    const ctx=cv.getContext('2d',{alpha:false});
    if(!ctx)return message('无法创建视频画布，请缩小窗口后重试。');
    let recorder,stream,frame,timer,choice=0;
    const retryText='浏览器无法编码这段动画，请尝试缩小窗口或使用另一款浏览器。';
    function cleanup(){
      cancelAnimationFrame(frame);clearTimeout(timer);
      if(recorder){
        recorder.onstop=recorder.onerror=recorder.ondataavailable=null;
        if(recorder.state!=='inactive')recorder.stop();
      }
      stream?.getTracks().forEach(t=>t.stop());
      stream=recorder=null;
    }
    function finish(reason){
      if(!active)return;
      active=false;cleanup();
      document.removeEventListener('visibilitychange',checkVisible);
      document.removeEventListener('keydown',keys,true);
      box.close();play(original.playing);s.t=original.t;draw();
      $('save').focus({preventScroll:true});
      if(reason)message(reason);
    }
    function keys(event){
      if(event.key==='Escape'){
        event.stopImmediatePropagation();event.preventDefault();finish('已取消导出。');
      }
    }
    function checkVisible(){if(document.hidden)finish('窗口已隐藏，已取消导出。请保持动画窗口可见。')}
    function retry(){
      cleanup();
      if(++choice<formats.length)start();
      else finish(retryText);
    }
    function start(){
      const type=formats[choice],suffix=ext(type),chunks=[];
      let startTime,lastCopy=-Infinity;
      function update(now){
        try{
          if(startTime===undefined)startTime=now;
          const elapsed=now-startTime;
          if(elapsed-lastCopy>=1000/30-1 || elapsed>=total){
            s.t=Math.min(1,elapsed/duration);draw();
            const scale=Math.min(cv.width/screenEl.width,cv.height/screenEl.height);
            const w=screenEl.width*scale,h=screenEl.height*scale;
            ctx.fillStyle='#0c1017';ctx.fillRect(0,0,cv.width,cv.height);
            ctx.drawImage(screenEl,(cv.width-w)/2,(cv.height-h)/2,w,h);
            stream.getVideoTracks()[0].requestFrame?.();
            lastCopy=elapsed;
            bar.value=Math.min(1,elapsed/total);
            label.textContent='正在导出 '+suffix.toUpperCase()+'　'+Math.floor(bar.value*100)+'%　剩余 '+Math.ceil(Math.max(0,total-elapsed)/1000)+' 秒';
          }
          if(elapsed>=total)recorder.stop();
          else frame=requestAnimationFrame(update);
        }catch{finish(retryText)}
      }
      try{
        const manual=window.CanvasCaptureMediaStreamTrack?.prototype.requestFrame;
        stream=cv.captureStream(manual?0:30);
        recorder=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:6000000});
        recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
        recorder.onerror=retry;
        recorder.onstop=()=>{
          const video=new Blob(chunks,{type:type.split(';')[0]});
          if(video.size<256||s.t<1)return retry();
          finish();
          try{download(video,'一圈动画.'+suffix)}catch{message('无法保存动画，请检查下载设置。')}
        };
        timer=setTimeout(()=>finish('导出超时，请保持窗口可见后重试。'),total+12000);
        recorder.start();frame=requestAnimationFrame(update);
      }catch{retry()}
    }
    box.showModal();active=true;
    bar.value=0;label.textContent='正在准备动画…';
    cancelButton.onclick=()=>finish('已取消导出。');
    box.oncancel=e=>{e.preventDefault();finish('已取消导出。')};
    document.addEventListener('visibilitychange',checkVisible);
    document.addEventListener('keydown',keys,true);
    start();
  };
})();
