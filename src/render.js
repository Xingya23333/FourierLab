'use strict';
const screenEl=$('screen');
let view, backdrop=null, ink=null, lastPoint=-1, lastFrame=null, drag=null, holdUntil=0;
function canvasSize(canvas){
  const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(2.5,window.devicePixelRatio||1);
  if(!w||!h)return null;
  if(canvas.width!==Math.round(w*d))canvas.width=Math.round(w*d);
  if(canvas.height!==Math.round(h*d))canvas.height=Math.round(h*d);
  const ctx=canvas.getContext('2d');ctx.setTransform(d,0,0,d,0,0);
  return {ctx,w,h,d};
}
function surface(w,h,d){
  const c=document.createElement('canvas');
  c.width=Math.round(w*d);c.height=Math.round(h*d);
  const ctx=c.getContext('2d');ctx.scale(d,d);return ctx;
}
function bounds(paths,source='samples'){
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(const p of paths){
    const {x,y}=p[source];
    for(let i=0;i<x.length;i++){
      const ySvg=source==='samples'?y[i]:-y[i];
      left=Math.min(left,x[i]);right=Math.max(right,x[i]);top=Math.min(top,ySvg);bottom=Math.max(bottom,ySvg);
    }
  }
  return {left,right,top,bottom,cx:(left+right)/2,cy:(top+bottom)/2,width:right-left,height:bottom-top};
}
function dot(ctx,x,y,r,fill){
  ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fillStyle=fill;ctx.fill();
}
function stroke(ctx,color,width){
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
}
function clearView(){backdrop=null;ink=null;lastPoint=-1}
function fit(){s.zoom=1;s.dx=s.dy=0;clearView();draw()}
function zoomTo(value,x,y){
  if(!view)return;
  const zoom=clamp(value,.12,40),factor=zoom/s.zoom;
  s.dx=s.dx*factor+(x===undefined?0:x-view.w/2)*(1-factor);
  s.dy=s.dy*factor+(y===undefined?0:y-view.centerY)*(1-factor);
  s.zoom=zoom;clearView();draw();
}
function prepare(dims){
  const {w,h,d}=dims, b=bounds(visible()), multi=s.items.length>1;
  const narrow=w<500, top=narrow&&multi?92:Math.min(77,h*.14),bottom=Math.min(60,h*.13);
  const centerY=(h+top-bottom)/2;
  const scale=Math.min((w-(narrow?43:110))/(b.width||1e-30),(h-top-bottom)/(b.height||1e-30))*s.zoom;
  const midX=w/2+s.dx,midY=centerY+s.dy;
  const X=x=>midX+(x-b.cx)*scale,Y=y=>midY-(y+b.cy)*scale;
  view={...dims,scale,centerY,X,Y};
  $('fit').textContent=Math.round(s.zoom*100)+'%';
  const bg=backdrop=surface(w,h,d);
  const gd=bg.createRadialGradient(w*.5,h*.48,0,w*.5,h*.48,Math.max(w,h)*.66);
  gd.addColorStop(0,'#131e2b');gd.addColorStop(1,'#0c1017');
  bg.fillStyle=gd;bg.fillRect(0,0,w,h);
  const size=36*s.zoom*2**(-Math.floor(Math.log2(s.zoom)+.5));
  const x0=midX%size, y0=midY%size;
  bg.beginPath();
  for(let x=x0;x<=w;x+=size){bg.moveTo(x,0);bg.lineTo(x,h)}
  for(let y=y0;y<=h;y+=size){bg.moveTo(0,y);bg.lineTo(w,y)}
  stroke(bg,'#93b8dd12',.85);
  bg.fillStyle='#aac8e32e';
  for(let x=x0;x<w;x+=size)for(let y=y0;y<h;y+=size)bg.fillRect(x-.7,y-.7,1.4,1.4);
  if(s.layers.reference && (Lesson.stage!==0||Lesson.capturing)){
    bg.lineJoin='round';bg.setLineDash([5,5]);bg.lineCap='round';
    for(const p of visible()){
      const {x,y}=p.samples;
      const n=p.path.closed?x.length:x.length/2+1;
      bg.beginPath();bg.moveTo(X(x[0]),Y(-y[0]));
      let a=X(x[0]),b=Y(-y[0]);
      for(let j=1;j<n;j++){
        const u=X(x[j]),v=Y(-y[j]);
        if((a-u)**2+(b-v)**2>.16||j===n-1){bg.lineTo(u,v);a=u;b=v}
      }
      if(p.path.closed)bg.closePath();
      stroke(bg,p===current()?'#91a4bbbc':'#899bb0a1',1.55);
    }
  }
  ink=surface(w,h,d);ink.lineCap='round';ink.lineJoin='round';
  lastPoint=-1;
}
function trace(ctx){
  const {w,h,X,Y,d}=view,n=current().curve.x.length,stop=Math.floor(n*s.t);
  if(stop<lastPoint){ink.clearRect(0,0,w,h);lastPoint=-1}
  if(stop>lastPoint){
    const start=Math.max(0,lastPoint);
    ink.beginPath();
    for(const p of visible()){
      const {x,y}=p.curve;
      let a=X(x[start%n]),b=Y(y[start%n]);ink.moveTo(a,b);
      for(let i=start+1;i<=stop;i++){
        const u=X(x[i%n]),v=Y(y[i%n]);
        if((a-u)**2+(b-v)**2>.12||i===stop){ink.lineTo(u,v);a=u;b=v}
      }
    }
    if(stop>start){
      stroke(ink,'#ffc3482d',5);stroke(ink,'#ffcf66',2.35);
    }
    lastPoint=stop;
  }
  ctx.save();ctx.shadowBlur=9*d;ctx.shadowColor='#ffb93750';
  ctx.drawImage(ink.canvas,0,0,w,h);ctx.restore();
}
function drawArrow(ctx,x,y,x1,y1,length,col,emphasis){
  const angle=Math.atan2(y1-y,x1-x);
  const head=length>12?clamp(length*.16,4,9):0;
  const u=Math.cos(angle),v=Math.sin(angle);
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x1-.6*head*u,y1-.6*head*v);
  stroke(ctx,col,emphasis?2.8:length>15?1.9:1.3);
  if(head){
    ctx.beginPath();ctx.moveTo(x1,y1);
    ctx.lineTo(x1-head*u+head*.43*v,y1-head*v-head*.43*u);
    ctx.lineTo(x1-head*u-head*.43*v,y1-head*v+head*.43*u);
    ctx.closePath();ctx.fillStyle=col;ctx.fill();
  }
}
function chain(ctx,attached=null){
  const assembling=attached!==null;
  const {X,Y,scale,w,h}=view,p=current(),chosen=assembling?null:(s.hover??s.pin);
  const origin=p.selected[0];let x=X(origin.re),y=Y(origin.im);
  const links=[];let tag=null;
  if(assembling||s.layers.circles||s.layers.arrows||chosen!==null){
    const limit=assembling?attached+1:p.selected.length;
    for(let j=1;j<limit;j++){
      const c=p.selected[j],r=c.amp*scale,angle=c.phase+(assembling?0:TAU*c.k*s.t);
      const u=x+r*Math.cos(angle),v=y-r*Math.sin(angle);
      const on=chosen===c.k;
      if(r>=.65||on)links.push({x,y,r,u,v,on});
      if((s.layers.circles||assembling)&&r>1.4||on){
        const rgb=c.k>0?'80,222,198':'121,165,255';
        if(r>0){
          ctx.beginPath();ctx.arc(x,y,r,0,TAU);
          if(r>8){ctx.fillStyle='rgba('+rgb+','+(on?.125:.044)+')';ctx.fill()}
          stroke(ctx,on?'#ffde92':'rgba('+rgb+','+(r>16?.82:.63)+')',on?2.3:r>19?1.4:1.05);
        }
        if(r>=33){
          const ticks=r>93?48:24;
          ctx.beginPath();
          for(let i=0;i<ticks;i++){
            const a=TAU*i/ticks,cs=Math.cos(a),sn=Math.sin(a),len=i%(ticks/12)===0?(r>85?7:4):2.2;
            ctx.moveTo(x+(r-len)*cs,y+(r-len)*sn);ctx.lineTo(x+(r-.5)*cs,y+(r-.5)*sn);
          }
          stroke(ctx,'rgba('+rgb+',.67)',1);
        }
      }
      if(on)tag={x:(x+u)/2,y:(y+v)/2};
      x=u;y=v;
    }
    for(const l of links){
      if(!assembling&&!s.layers.arrows&&!l.on)continue;
      drawArrow(ctx,l.x,l.y,l.u,l.v,l.r,l.on?'#ffdc88':'#e4f1ff',l.on);
      if(l.r>8)dot(ctx,l.x,l.y,l.r>35?2.4:1.7,'#f0f7ff');
    }
    if(assembling||s.layers.arrows||s.layers.circles||chosen===0){
      dot(ctx,X(origin.re),Y(origin.im),5.2,'#0b111c');
      dot(ctx,X(origin.re),Y(origin.im),3.3,chosen===0?'#ffcf66':'#f5faff');
    }
  }
  if(assembling){
    dot(ctx,x,y,8,'#ffce6337');dot(ctx,x,y,4,'#ffce63');
    return {x,y};
  }
  const exact=Fourier.at(p.selected,s.t);x=X(exact.x);y=Y(exact.y);
  if(s.layers.trace){
    const m=p.curve.x.length,k=Math.floor(m*s.t)%m;
    ctx.beginPath();ctx.moveTo(X(p.curve.x[k]),Y(p.curve.y[k]));ctx.lineTo(x,y);stroke(ctx,'#ffcf66',2.35);
  }
  const glow=ctx.createRadialGradient(x,y,0,x,y,26);glow.addColorStop(0,'#ffdc76a8');glow.addColorStop(.4,'#ffbb333f');glow.addColorStop(1,'#ffa30000');
  dot(ctx,x,y,26,glow);dot(ctx,x,y,5.4,'#ffca53');dot(ctx,x,y,3.2,'#fffef5');
  if(chosen!==null){
    const c=getCoeff(p,chosen),shown=p.rank[(chosen+s.n)%s.n]<s.m;
    const caption='k = '+signed(chosen)+'   '+(!shown?'未叠加':chosen===0?'平均位置':c.k>0?'逆时针':'顺时针')+'   |c| = '+fmt(c.amp,3);
    ctx.font='13px "Segoe UI", "Microsoft YaHei UI", sans-serif';
    const bw=ctx.measureText(caption).width+24;
    if(chosen===0)tag={x:X(origin.re),y:Y(origin.im)};
    const tx=clamp(tag?tag.x-bw/2:w/2-bw/2,8,w-8-bw),ty=clamp(tag?tag.y-45:68,61,h-84);
    ctx.beginPath();ctx.roundRect(tx,ty,bw,29,6);ctx.fillStyle='#212a37f5';ctx.fill();stroke(ctx,'#546077',1);
    ctx.fillStyle='#ffda87';ctx.fillText(caption,tx+12,ty+19);
  }
  $('sum').textContent='= '+exact.x.toFixed(2)+(exact.y<0?' − ':' + ')+Math.abs(exact.y).toFixed(2)+'i';
}
function draw(){
  if(!current())return;
  const dims=canvasSize(screenEl);if(!dims)return;
  const {ctx,w,h,d}=dims;
  const mode=Lesson.capturing?2:Lesson.stage;
  if(!backdrop||view.w!==w||view.h!==h||view.d!==d||view.ref!==s.layers.reference||view.data!==current().curve||view.index!==s.index||view.mode!==mode){
    prepare(dims);
    view.ref=s.layers.reference;view.data=current().curve;view.index=s.index;view.mode=mode;
  }
  ctx.lineCap='round';ctx.lineJoin='round';
  ctx.drawImage(backdrop.canvas,0,0,w,h);
  if(mode===2){
    if(s.layers.trace)trace(ctx);
    chain(ctx);
    $('clock').textContent='t = '+s.t.toFixed(3);
  }
  if(!Lesson.capturing)Lesson.render(ctx);
  range($('time'),s.t);
}
function play(value){
  if(value&&s.t>=1)s.t=0;
  s.playing=value;lastFrame=null;
  $('play').innerHTML=icon(value?'pause':'play')+'<span>'+(value?'暂停':'播放')+'</span>';
  $('play').title=value?'暂停（空格）':'播放（空格）';
  $('play').setAttribute('aria-label',$('play').title);
}
function tick(now){
  if(s.playing&&!document.hidden&&!document.querySelector('dialog[open]')){
    if(lastFrame!==null){
      s.t+=Math.max(0,Math.min(150,now-lastFrame))*s.speed/(Lesson.duration()*1000);
      if(s.t>=1){
        if(Lesson.stage!==2||s.loop){
          if(!holdUntil)holdUntil=now+(Lesson.stage===0?1700:Lesson.stage===1?950:1650)/Math.sqrt(s.speed);
          s.t=1;
          if(now>=holdUntil)Lesson.go((Lesson.stage+1)%3,true);
        }
        else{s.t=1;play(false)}
      }
      draw();
    }
    lastFrame=now;
  }else lastFrame=null;
  if(s.t<1)holdUntil=0;
  requestAnimationFrame(tick);
}
$('play').onclick=()=>play(!s.playing);
$('reset').onclick=()=>{s.t=0;play(true);draw()};
$('time').oninput=e=>{play(false);s.t=+e.target.value;draw()};
$('loop').onclick=()=>{$('loop').setAttribute('aria-pressed',s.loop=!s.loop)};
function speedMenu(){
  $('speedMenu').replaceChildren(...[.1,.25,.5,1,1.5,2,4].map(v=>choice(v+'×',()=>{
    s.speed=v;$('speed').firstElementChild.textContent=v+'×';speedMenu();
  },v===s.speed)));
}
speedMenu();
$('fit').onclick=fit;$('out').onclick=()=>zoomTo(s.zoom/1.25);$('in').onclick=()=>zoomTo(s.zoom*1.25);
screenEl.addEventListener('wheel',e=>{
  if(Lesson.stage===0)return;
  e.preventDefault();const b=screenEl.getBoundingClientRect();
  zoomTo(s.zoom*Math.exp(-.0015*e.deltaY),e.clientX-b.left,e.clientY-b.top);
},{passive:false});
screenEl.onpointerdown=e=>{
  if(Lesson.stage===0||!e.isPrimary||e.button!==0)return;
  screenEl.setPointerCapture(e.pointerId);drag={x:e.clientX-s.dx,y:e.clientY-s.dy};
};
screenEl.onpointermove=e=>{
  if(drag&&e.isPrimary){s.dx=e.clientX-drag.x;s.dy=e.clientY-drag.y;clearView();draw()}
};
screenEl.onlostpointercapture=()=>{drag=null};
screenEl.ondblclick=fit;
async function toggleFull(){
  const stage=$('stage');
  if(document.fullscreenElement)return document.exitFullscreen();
  if(!stage.classList.contains('maximized')&&stage.requestFullscreen){
    try{await stage.requestFullscreen();return}catch{}
  }
  stage.classList.toggle('maximized');fullscreenLabel();
}
function fullscreenLabel(){
  const on=!!document.fullscreenElement||$('stage').classList.contains('maximized');
  $('full').innerHTML=icon(on?'shrink':'expand')+'<span>'+(on?'退出全屏':'全屏')+'</span>';$('full').title=on?'退出全屏':'全屏演示（F11）';
  $('full').setAttribute('aria-label',$('full').title);
}
document.addEventListener('fullscreenchange',fullscreenLabel);
$('full').onclick=toggleFull;
