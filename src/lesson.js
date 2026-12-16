'use strict';
// s.t is a local progress parameter. Only in step 3 does it represent
// the physical phase of the drawing. During assembly every vector is at t=0.
const Lesson=(()=>{
  let stage=0,focus=-1,model=null,source=null,selection=null;
  let rowHeight=58,firstVisible=-1,lastVisible=-1,activeRank=1,ready=0,inTransit=0;
  let assemblyTime=1,flights=[],prefix=[],forceRank=null,manualTime=0;
  let lastPanel='',lastScrollFocus=-1;
  const pane=$('bankScroll'),space=$('bankSpace'),canvas=$('transfer');
  const rank=k=>current().rank[(k+s.n)%s.n];
  const has=k=>Number.isInteger(k)&&k>=-s.n/2&&k<s.n/2&&rank(k)<s.m;
  const complex=(a,b,p=2)=>fmt(a,p)+(b<0?' − ':' + ')+fmt(Math.abs(b),p)+'i';
  const phase=c=>c.amp>1e-12?phaseText(c,2)+'°':'—';
  const subscript=n=>String(n).replace(/[-0-9]/g,ch=>ch==='-'?'₋':'₀₁₂₃₄₅₆₇₈₉'[+ch]);
  const label=k=>'c'+subscript(k);
  const text=(id,value)=>{const el=$(id);if(el.textContent!==value)el.textContent=value};
  const stepButtons=all('[data-step]');
  const dial=(c)=>{
    const deg0=-deg(c);
    const marker=c.amp>1e-12?
      '<g transform="rotate('+deg0+')"><path d="M0 0H17" stroke="currentColor" stroke-width="1.8"/><path d="M17 0L11 -3V3Z" fill="currentColor"/></g>':'';
    return '<svg aria-hidden="true" viewBox="-21 -21 42 42"><circle r="17.5" fill="currentColor" fill-opacity=".065" stroke="currentColor" stroke-width="1.3"/>'+
      '<path d="M-17 0H17M0 -17V17" stroke="currentColor" stroke-opacity=".36" stroke-width=".8" stroke-dasharray="2 2"/>'+
      marker+'<circle class="now" cx="17.5" r="2.4" fill="#ffe39a" stroke="#101723" stroke-width=".8" visibility="hidden"/><circle r="1.85" fill="currentColor"/></svg>';
  };
  function createRow(i){
    const c=selection[i];
    const b=document.createElement('button');
    b.className='disc '+color(c.k);
    b.dataset.index=i;b.dataset.k=c.k;
    b.style.top=(i-1)*rowHeight+'px';
    b.innerHTML=dial(c)+'<span class="k">'+signed(c.k)+'</span><span>'+fmt(c.amp,2)+'</span><span>'+phase(c)+'</span>';
    b.title=label(c.k)+' = '+complex(c.re,c.im,6)+'　半径 '+fmt(c.amp,6)+'　初相位 '+(c.amp>1e-12?phaseText(c,5)+'°':'未定义');
    b.setAttribute('aria-label','频率 '+c.k+'，半径 '+fmt(c.amp,3)+'，初相位 '+phase(c));
    b.pointer=b.querySelector('.now');
    b.onclick=()=>pick(i);
    return b;
  }
  // Virtualize the selected list only. Even the largest transform can
  // be scrolled to the very last (negative Nyquist) coefficient.
  function populate(){
    if(!selection)return;
    const start=Math.max(1,Math.floor(pane.scrollTop/rowHeight)-1);
    const end=Math.min(s.m-1,Math.ceil((pane.scrollTop+pane.clientHeight)/rowHeight)+2);
    if(start===firstVisible&&end===lastVisible)return;
    firstVisible=start;lastVisible=end;
    const frag=document.createDocumentFragment();
    for(let i=start;i<=end;i++)frag.append(createRow(i));
    space.replaceChildren(frag);
  }
  function reveal(i,force=false){
    if(i<1||!pane.clientHeight)return;
    if(!force&&lastScrollFocus===i)return;
    lastScrollFocus=i;
    const top=(i-1)*rowHeight,bottom=top+rowHeight,h=pane.clientHeight;
    if(top<pane.scrollTop||bottom>pane.scrollTop+h){
      pane.scrollTop=Math.max(0,Math.round((top-(h-rowHeight)/2)/rowHeight)*rowHeight);
    }
    populate();
  }
  function paintBank(){
    if(!selection)return;
    populate();
    $('dc').setAttribute('aria-current',activeRank===0);
    for(const el of space.children){
      const i=+el.dataset.index,c=selection[i];
      const hot=activeRank===i;
      if((el.getAttribute('aria-current')==='true')!==hot)el.setAttribute('aria-current',hot);
      el.classList.toggle('attached',stage===1&&i<=ready);
      el.classList.toggle('flying',stage===1&&i>ready&&i<=inTransit);
      const live=stage===2&&c.amp>1e-12;
      el.pointer.setAttribute('visibility',live?'visible':'hidden');
      if(live)el.pointer.setAttribute('transform','rotate('+(-deg(c)-360*((c.k*s.t)%1))+')');
    }
  }
  pane.addEventListener('scroll',()=>{paintBank();if(stage===1&&!s.playing)draw()},{passive:true});
  function panel(show){
    $('showWork').setAttribute('aria-pressed',show);
    $('showBars').setAttribute('aria-pressed',!show);
    $('bars').hidden=$('topTable').hidden=show;$('work').hidden=!show;
    if(!show)paintBars();
  }
  $('showWork').onclick=()=>panel(true);
  $('showBars').onclick=()=>panel(false);
  function plan(){
    // The first few terms travel alone. Later terms overlap in time.
    // Every destination is the full, unrounded prefix sum at t = 0.
    const n=s.m-1,slow=Math.min(6,n),tail=n-slow,interval=Math.min(.23,8/Math.max(tail,1));
    const z=selection[0];
    let x=z.re,y=z.im;
    prefix=[{x,y}];flights=[null];
    for(let i=1;i<=n;i++){
      const c=selection[i],start=i<=slow?(i-1)*1.13:slow*1.13+(i-slow-1)*interval;
      const length=i<=slow?1.08:.64;
      flights.push({start,end:start+length,length});
      x+=c.re;y+=c.im;prefix.push({x,y});
    }
    assemblyTime=n?flights[n].end:1.5;
  }
  function changeStage(next){
    stage=next;holdUntil=0;forceRank=null;lastPanel='';lastScrollFocus=-1;
    $('stage').dataset.stage=stage;
    stepButtons.forEach((b,i)=>{
      b.setAttribute('aria-current',stage===i?'step':'false');b.classList.toggle('done',i<stage);
    });
    $('time').setAttribute('aria-label',['取样进度','拼接进度','绘图周期进度'][stage]);
    screenEl.setAttribute('aria-label',['左图为原轮廓采样，右图为反向旋转后的样本和均值','将所选圆按初相位平移到前一根向量末端','傅里叶旋转向量及其末端轨迹'][stage]);
    $('bankTip').innerHTML=[
      '<span>点任一行，查看该项的求解过程。</span> 小圆等大，箭头指向初相位。',
      '<span>点任一行，暂停查看它的拼接。</span> 移入画布后按实际半径等比例缩放。',
      '<span>点任一行，标出对应的旋转圆。</span> 箭头是初相位，金点是当前相位。'
    ][stage];
    if(stage===1){pane.scrollTop=0;ready=inTransit=0}
    else reveal(rank(focus),true);
  }
  function sync(){
    const p=current(),changed=source!==p.path;
    source=p.path;selection=p.selected;
    if(changed||!has(focus))focus=has(-1)?-1:(selection[1]?.k||0);
    if(!has(s.pin))s.pin=null;
    if(changed||model?.k!==focus||model?.n!==s.n)model=Projection.build(p,focus);
    const c=selection[0];
    $('dc').innerHTML='<span>基点 c₀</span><strong>'+complex(c.re,c.im)+'</strong>';
    $('dc').title='k = 0　固定的平均位置，不旋转。点击查看计算。';
    text('bankCount',(s.m-1)+' 个圆');
    firstVisible=lastVisible=-1;
    resizeList();plan();
    if(changed){s.t=0;changeStage(0);panel(true)}
    else if(stage===1){s.t=0;changeStage(1)}
    lastPanel='';
    if(stage!==1)reveal(rank(focus),true);
  }
  function resizeList(){
    rowHeight=parseFloat(getComputedStyle($('bank')).getPropertyValue('--rowH'))||58;
    space.style.height=(s.m-1)*rowHeight+'px';
    firstVisible=-1;populate();
  }
  function go(next,run=true,progress=0){
    closeMenu();s.hover=null;s.pin=null;
    if(next===0)panel(true);
    changeStage(next);
    s.t=progress;play(run);draw();
  }
  function study(k){
    if(!has(k))return;
    focus=k;
    if(model?.k!==k)model=Projection.build(current(),k);
    go(0,true);
  }
  function pick(i){
    const c=selection[i];
    if(!c)return;
    if(stage===0){study(c.k);return}
    if(stage===2){
      pin(c.k);if(s.pin!==null)panel(true);return;
    }
    play(false);
    const f=flights[i];
    s.t=i?(f.start+.54*f.length)/assemblyTime:0;
    forceRank=i;manualTime=s.t;
    reveal(i,true);panel(true);draw();
  }
  $('dc').onclick=()=>pick(0);
  $('recalc').onclick=()=>study(selection[activeRank]?.k??focus);
  stepButtons.forEach((b,i)=>b.onclick=()=>go(i));
  function work(i){
    const c=selection[i],k=c.k,key=stage+'|'+i;
    const direction=k<0?'顺时针':k>0?'逆时针':'固定';
    const z=label(k);
    if(lastPanel!==key){
      lastPanel=key;
      $('workTitle').className=color(k);
      text('workTitle','k = '+signed(k)+'　'+(k&&stage!==2?'合成时':'')+direction);
      text('lengthKey',k?'半径 √(a²+b²)':'模长 |c₀|');
      text('angleKey',k?'初相位 atan2(b,a)':'辐角 arg c₀');
      text('lengthVal',fmt(c.amp,4));text('angleVal',phase(c));
      if(stage===0){
        const exponent=k===-1?'2πij/N':k===1?'−2πij/N':'−2πi('+k+')j/N';
        $('mathLine').innerHTML=z+' = <span>1/N</span> ∑ '+(k?'(z<sub>j</sub> − c₀) e<sup>'+exponent+'</sup>':'z<sub>j</sub>');
        text('workNote',k?'求解时，把第 j 个样本绕基点'+(k<0?'逆':'顺')+'时针转过 '+(Math.abs(k)===1?'':Math.abs(k)+' × ')+'360° × j/N，再对全部 '+s.n+' 项取平均。':'将全部 '+s.n+' 个复数样本相加再除以 N，即得固定基点。');
        text('workKey','系数 a + bi');
        text('workValue',complex(c.re,c.im,3));
      }else if(stage===1){
        $('mathLine').innerHTML=k?'P<sub>'+i+'</sub> = P<sub>'+(i-1)+'</sub> + '+z:'P₀ = c₀';
        text('workNote',k?'把圆心移到 '+complex(prefix[i-1].x,prefix[i-1].y)+'，保持初相位不变，再加上向量 '+complex(c.re,c.im)+'。':'从平均位置起笔。常数项不旋转。');
        text('workKey',k?'接好后末端':'基点');
        text('workValue',complex(prefix[i].x,prefix[i].y));
      }else{
        $('mathLine').innerHTML=k?'v<sub>'+k+'</sub>(t) = '+z+' e<sup>2πi('+k+')t</sup>':'v₀(t) = c₀';
        text('workKey',k?'当前向量':'基点');
      }
    }
    if(stage===2){
      const v=Fourier.at([c],s.t);
      const arg=Math.atan2(v.y,v.x)*180/Math.PI;
      text('workValue',complex(v.x,v.y));
      text('workNote',!k?'常数项 c₀ 固定在平均位置。':c.amp<=1e-12?'该项幅值近似为零，对笔尖位置几乎没有影响。':
        '每周期'+direction+'转 '+Math.abs(k)+' 圈，当前角度 '+fmt(arg,1)+'°。全部 '+s.m+' 项的和决定金色笔尖的位置。');
    }
  }
  function project(ctx){
    const {w,h}=view;
    const top=Math.max(w<500?52:64,document.querySelector('.tools').getBoundingClientRect().height+24);
    const pad=w>520?16:6;
    Projection.paint(model,ctx,{x:pad,y:top,w:w-2*pad,h:Math.max(1,h-top-(w<500?62:55))},s.t);
    const avg=Projection.value(model,s.t);
    text('clock',Math.floor(s.t*100)+'%');
    text('stageLead',avg.count+' / '+s.n+' 点　'+(avg.count<s.n?'当前均值':'已求得 '+label(focus)));
    text('stageValue',avg.count?complex(avg.re,avg.im,3):'等待取样');
    activeRank=rank(focus);
    work(activeRank);
  }
  function move(ctx,i,u,anchor,dst,hot){
    const c=selection[i];
    const t=u*u*(3-2*u);
    const mx=anchor.x+(dst.x-anchor.x)*t;
    const my=anchor.y+(dst.y-anchor.y)*t-Math.min(68,Math.abs(dst.x-anchor.x)*.12)*Math.sin(Math.PI*t);
    const r=anchor.r*(1-t)+c.amp*view.scale*t;
    const clr=c.k<0?'#84adff':'#60decc';
    if(hot){
      ctx.save();ctx.setLineDash([3,5]);ctx.beginPath();
      ctx.moveTo(mx,my);ctx.lineTo(dst.x,dst.y);stroke(ctx,'#f9d686ab',1.2);
      ctx.restore();
      dot(ctx,dst.x,dst.y,6,'#ffce632e');dot(ctx,dst.x,dst.y,3.2,'#ffce63');
    }
    if(r>.35){
      ctx.beginPath();ctx.arc(mx,my,r,0,TAU);ctx.fillStyle=clr+'19';ctx.fill();
      stroke(ctx,clr,hot?1.8:1.2);
      if(c.amp>1e-12)drawArrow(ctx,mx,my,mx+r*Math.cos(c.phase),my-r*Math.sin(c.phase),r,'#f1f6ff',hot);
    }
    dot(ctx,mx,my,hot?3:1.9,clr);
    if(hot&&u>.14&&u<.9){
      const tag='k = '+signed(c.k);ctx.font='600 13px Consolas, monospace';
      const width=ctx.measureText(tag).width+16;
      const tx=clamp(mx-width/2,2,canvas.clientWidth-width-3),ty=clamp(my+r+12,10,canvas.clientHeight-34);
      ctx.beginPath();ctx.roundRect(tx,ty,width,24,6);ctx.fillStyle='#182332';ctx.fill();stroke(ctx,clr+'88',1);
      ctx.fillStyle=clr;ctx.fillText(tag,tx+8,ty+16);
    }
  }
  function assemble(ctx){
    const time=s.t*assemblyTime;
    const n=s.m-1;
    let a=0,b=0;
    while(a<n&&flights[a+1].end<=time+1e-9)a++;
    b=a;
    while(b<n&&flights[b+1].start<=time)b++;
    // Resuming an isolated high-frequency flight must never detach
    // earlier terms that normally fly at the same time.
    if(forceRank!==null&&s.t!==manualTime&&(s.t<manualTime||a>=forceRank))forceRank=null;
    if(forceRank!==null){
      a=Math.max(0,forceRank-1);
      if(s.t===manualTime)b=forceRank;
    }
    ready=a;inTransit=b;
    activeRank=forceRank??Math.min(a+1,n);
    reveal(b-a>4?activeRank:Math.max(b,activeRank));
    chain(ctx,a);
    const overlay=canvasSize(canvas);
    if(overlay){
      const {ctx:fc,w,h}=overlay;
      fc.clearRect(0,0,w,h);
      const frame=canvas.getBoundingClientRect(),src=pane.getBoundingClientRect(),target=screenEl.getBoundingClientRect();
      const example=space.firstElementChild?.querySelector('svg')?.getBoundingClientRect();
      // Off-screen rows enter at the edge of the scrolling list. At very
      // high N draw the leading discs of the batch; the sums still use all.
      if(example&&a<b){
        for(let i=Math.min(b,a+12);i>a;i--){
          const f=flights[i],base=prefix[i-1];
          // Keep an in-flight disc on its original curve when the list
          // scrolls to the next rows. Re-anchor when seeking or resizing.
          if(!s.playing||!f.anchor||f.width!==w||f.height!==h||time<f.previous||time-f.previous>.25){
            f.anchor={x:example.x+example.width/2-frame.x,
              y:src.y-frame.y+clamp((i-.5)*rowHeight-pane.scrollTop,14,src.height-14),r:17.5*example.width/42};
            f.width=w;f.height=h;
          }
          f.previous=time;
          const dst={x:target.x-frame.x+view.X(base.x),y:target.y-frame.y+view.Y(base.y)};
          move(fc,i,clamp((time-f.start)/f.length,0,1),f.anchor,dst,i===activeRank);
        }
      }
    }
    text('clock',a+' / '+n);
    text('stageLead',!n?'仅保留基点，增加项数即可拼接圆':a===n?'拼接完成，笔尖位于起点':
      forceRank===0?'从平均位置开始':(b-a>12?'分批拼接 · ':'')+'将 k = '+signed(selection[activeRank].k)+' 的圆心移到前一向量末端');
    text('stageValue',!n?'':a===n?complex(prefix[n].x,prefix[n].y):'t = 0');
    work(activeRank);
  }
  function render(ctx){
    const height=parseFloat(getComputedStyle($('bank')).getPropertyValue('--rowH'));
    if(height&&height!==rowHeight)resizeList();
    if(stage===0)project(ctx);
    else if(stage===1)assemble(ctx);
    else{
      const k=s.hover??s.pin;
      activeRank=rank(has(k)?k:focus);
      if(s.pin!==null&&has(s.pin))reveal(rank(s.pin));
      work(activeRank);
    }
    paintBank();
  }
  return {
    get stage(){return stage},
    get capturing(){return !!$('recording')?.open},
    get projection(){return model},
    get attached(){return ready},
    get totalTime(){return assemblyTime},
    get positions(){return prefix},
    duration:()=>[7.5,assemblyTime,s.duration][stage],sync,render,go,study
  };
})();
