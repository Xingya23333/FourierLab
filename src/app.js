'use strict';
const $ = id=>document.getElementById(id), all=sel=>[...document.querySelectorAll(sel)];
const icons={
  orbit:'M20.5 12a8.5 8.5 0 1 1-4-7.2M12 12l6-6m-2.3 0a2.3 2.3 0 1 0 4.6 0 2.3 2.3 0 1 0-4.6 0M11 12h2',
  book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  upload:'M12 16V3m-5 5 5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5',
  download:'M12 3v13m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
  down:'M5 9l7 7 7-7', right:'M9 5l7 7-7 7',left:'M15 5l-7 7 7 7',upRight:'M5 19 19 5M6 5h13v13',
  wave:'M1 12C7-18 8 42 15 12Q20-8 23 12',table:'M3 4H21V20H3ZM3 10H21M3 15H21M9 4v16',
  pen:'M13 5l6 6-3 8-13 2 2-13ZM13 5l4-3 5 5-3 4M3 21l7-7M13 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  image:'M3 4h18v16H3ZM3 17l5-5 4 4 5-7 4 5M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
  sigma:'M19 6V3H5l8 9-8 9h14v-3',layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  expand:'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',shrink:'M4 9h5V4m6 0v5h5M4 15h5v5m11-5h-5v5',
  minus:'M5 12h14',plus:'M5 12h14M12 5v14',x:'M5 5l14 14M5 19 19 5',
  vector:'M3 21 20 4M11 4h9v9',play:'M6 3.5q0-1 1-.5l13 8q1 1 0 2L7 21q-1 .5-1-.5Z',pause:'M6 4h4v16H6ZM14 4h4v16h-4Z',
  repeat:'M17 2l4 4-4 4M3 12v-2a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 12v2a4 4 0 0 1-4 4H3',
  restart:'M3 5v6h6M3 11a9 9 0 1 1 2 7',
  bars:'M3 15v-5M8 19V5M13 22V2M18 16V8M22 14v-4',info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.5',
  sliders:'M3 6h4m4 0h10M3 18h9m4 0h5M11 6a2.4 2.4 0 1 1-4.8 0 2.4 2.4 0 1 1 4.8 0M17 18a2.4 2.4 0 1 1-4.8 0 2.4 2.4 0 1 1 4.8 0',
  butterfly:'M12 10C9 5 1 1 2 6q0 6 5 7-6 7 2 7l3-5 3 5q8 0 2-7 5-1 5-7c1-5-7-1-10 4ZM12 7v10M10 3l2 4 2-4',
  dolphin:'M2 16q1-5 6-7l-1-4q5 0 6 3 7 0 9 8l-7-2-2 4-2-5q-6-1-9 3z',
  flower:'M12 7C7-3 1 7 7 12c-9 4 0 12 5 5 4 9 12 0 5-5 10-5-1-13-5-5z',
  square:'M4 4h16v16H4Z',circle:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
  heart:'M12 21C-8 7 8-2 12 7c4-9 20 0 0 14Z'
};
function icon(name){return '<svg class="ico icon-'+name+'" aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[name]+'"/></svg>'}
for(const el of all('[data-i]'))el.outerHTML=icon(el.dataset.i);
$('rosette').innerHTML=Array.from({length:6},(_,i)=>'<ellipse rx="9.8" ry="20.5" transform="rotate('+i*30+')"/>').join('');
for(const el of all('button[title]'))el.setAttribute('aria-label',el.title);
const clamp=(v,min,max)=>Math.min(max,Math.max(v,min));
const signed=k=>k>0?'+'+k:String(k);
const color=k=>k>0?'pos':k<0?'neg':'';
const TAU=2*Math.PI;
function fmt(x,p=2){
  const a=Math.abs(x);
  if(a<1e-12)return '0';
  if(a>=1e5||a<0.5*Math.pow(10,-p))return x.toExponential(p>3?4:1).replace('e+','e');
  return x.toFixed(p).replace(/(\.\d*?)0+$/,'$1').replace(/\.$/,'');
}
function range(el,v){ el.value=v;el.style.setProperty('--pct',100*v/+el.max+'%') }
const isDesktop=location.hostname==='fourier.localhost'&&!!window.chrome?.webview;
const autoPlay=()=>isDesktop||!matchMedia('(prefers-reduced-motion: reduce)').matches;
const s={
  n:2048,m:65,mode:'range',low:-32,high:32,index:0,solo:false,shape:null,items:[],warnings:[],
  t:0,playing:autoPlay(),loop:true,speed:1,duration:24,
  pin:null,hover:null,zoom:1,dx:0,dy:0,
  layers:{reference:true,trace:true,circles:true,arrows:true}
};
const current=()=>s.items[s.index], visible=()=>s.solo?[current()]:s.items;
const getCoeff=(p,k)=>p.coeff[k<0?k+s.n:k];
let uploads=[], toastHandle, menu=null, menuButton=null;
function message(text,delay=3800){
  clearTimeout(toastHandle);
  const host=document.querySelector('dialog[open]')||document.fullscreenElement||document.body;
  host.append($('toast'));$('toast').textContent=text;$('toast').hidden=false;
  toastHandle=setTimeout(()=>$('toast').hidden=true,delay);
}
function closeMenu(){
  if(menu){menu.hidden=true;menuButton.setAttribute('aria-expanded','false');menu=null}
}
function menuToggle(button,box){
  $(button).onclick=()=>{
    const was=menu===$(box);closeMenu();if(was)return;
    menu=$(box);menuButton=$(button);menuButton.setAttribute('aria-expanded','true');menu.hidden=false;
    if(box==='pathMenu'){
      menu.style.left='0';menu.style.right='auto';
      const overflow=menu.getBoundingClientRect().right-$('plot').getBoundingClientRect().right+10;
      if(overflow>0)menu.style.left=-overflow+'px';
      requestAnimationFrame(()=>menu?.querySelector('.active')?.scrollIntoView({block:'nearest'}));
    }
  };
}
for(const [id,box] of [['save','saveMenu'],['choose','shapeMenu'],['choosePath','pathMenu'],['speed','speedMenu']])menuToggle(id,box);
document.addEventListener('pointerdown',e=>{if(menu&&!menu.contains(e.target)&&!menuButton.contains(e.target))closeMenu()});
document.addEventListener('keydown',e=>{
  if(e.key==='F11'&&!e.repeat&&!document.querySelector('dialog[open]')){
    e.preventDefault();toggleFull();return;
  }
  if(e.key==='Escape'){
    if(menu){closeMenu();e.preventDefault()}
    else if($('stage').classList.contains('maximized'))toggleFull();
    else if(s.pin!==null){s.pin=null;highlight()}
  }
  if(e.code==='Space'&&!e.repeat&&!document.querySelector('dialog[open]')&&!/^(INPUT|SELECT|BUTTON|TEXTAREA)$/.test(e.target.tagName)){
    e.preventDefault();play(!s.playing);
  }
});
function choice(label,action,selected=false,svg=null){
  const b=document.createElement('button'), span=document.createElement('span');
  b.classList.toggle('active',selected);
  if(svg)b.innerHTML=icon(svg);
  span.textContent=label;b.append(span);b.title=label;
  b.onclick=()=>{closeMenu();action()};return b;
}
function refreshMenu(){
  $('shapeName').textContent=s.shape.name;
  $('art').innerHTML=icon(s.shape.icon);
  $('shapeMenu').replaceChildren(...[...uploads,...outlines,...examples].map(a=>choice(a.name,()=>loadShape(a),a===s.shape,a.icon)));
  $('paths').hidden=s.items.length===1;
  $('pathList').replaceChildren(...(s.items.length===1?[]:s.items.map((p,j)=>
    choice((j+1)+' · '+p.path.name+(!p.path.closed?'（折返）':''),()=>{s.index=j;s.pin=null;showPath();if(s.solo)fit();},j===s.index)
  )));
  $('warn').hidden=!s.warnings.length;
  $('solo').checked=s.solo;
}
function analyze(path,n){
  const samples=Contour.sample(path,n), coeff=Fourier.analyze(samples);
  return {path,samples,coeff};
}
// The partition keeps a complete index for the frequency lookup and CSV.
// Traversal is 0, -1, +1, -2, +2, ... , -N/2, with no positive Nyquist bin.
function bandOrder(coeff,low,high){
  const n=coeff.length,ordered=new Array(n);
  let included=0,excluded=high-low+1;
  for(let j=0;j<n;j++){
    const k=j%2?-(j+1)/2:j/2;
    ordered[k>=low&&k<=high?included++:excluded++]=coeff[k<0?n+k:k];
  }
  return ordered;
}
function centerBand(m){
  s.low=-Math.floor(m/2);
  s.high=s.low+m-1;
}
function syncBand(){
  $('band').hidden=s.mode!=='range';
  if(s.mode!=='range')return;
  // Increasing N with all bins selected keeps the full spectrum. Otherwise
  // intersect the previous range with the bins available after resampling.
  if(s.m===s.n&&s.high-s.low+1<s.n)centerBand(s.n);
  s.low=clamp(s.low,-s.n/2,0);
  s.high=clamp(s.high,0,s.n/2-1);
  s.m=s.high-s.low+1;
  $('lowK').min=-s.n/2;$('lowK').max=0;$('lowK').value=s.low;
  $('highK').min=0;$('highK').max=s.n/2-1;$('highK').value=s.high;
}
function setBand(low,high){
  s.low=Number.isFinite(low)?clamp(Math.round(low),-s.n/2,0):s.low;
  s.high=Number.isFinite(high)?clamp(Math.round(high),0,s.n/2-1):s.high;
  s.m=s.high-s.low+1;
  rebuild();
}
function includeRank(i){
  if(i<s.m||i>=s.n||!Number.isInteger(i))return;
  if(s.mode!=='range')return setM(i+1);
  const k=current().ordered[i].k;
  setBand(Math.min(s.low,k),Math.max(s.high,k));
}
function limitFor(count){
  return Math.min(16384,2**Math.floor(Math.log2(524288/count)));
}
function loadShape(shape,first=false){
  try{
    const {paths,warnings}=Contour.parse(shape.text);
    const max=limitFor(paths.length),n=Math.min(s.n,max);
    const items=paths.map(p=>analyze(p,n));
    if(n!==s.n)warnings.push('这张图有 '+paths.length+' 条路径，每条路径的采样数已调为 '+n+'。');
    if(shape.icon==='pen'&&!outlines.includes(shape)&&!uploads.includes(shape))uploads=[shape,...uploads].slice(0,3);
    Object.assign(s,{shape,items,n,warnings,index:0,solo:false,pin:null,hover:null,m:s.m===s.n?n:Math.min(n,s.m)});
    for(const option of $('samples').options)option.disabled=+option.value>max;
    if(!first){s.t=0;play(autoPlay())}
    refreshMenu();rebuild();fit();
    if(warnings.length)message(warnings.join('\n'),6400);
  }catch(e){message(e.message||'无法读取该 SVG，请检查文件。',5500);if(first)throw e}
}
function rebuild(){
  syncBand();
  const orderKey=s.mode==='range'?s.mode+':'+s.low+':'+s.high:s.mode;
  const factor=s.n*s.items.length<=131072?4:s.n*s.items.length<=262144?2:1;
  for(const p of s.items){
    if(p.orderKey!==orderKey){
      p.ordered=s.mode==='range'?bandOrder(p.coeff,s.low,s.high):Fourier.order(p.coeff,s.mode);
      p.rank=new Int32Array(s.n);
      p.ordered.forEach((c,i)=>p.rank[(c.k+s.n)%s.n]=i);
      p.orderKey=orderKey;
    }
    p.selected=p.ordered.slice(0,s.m);
    p.curve=Fourier.reconstruct(p.selected,s.n*factor);
    let mse=0;
    for(let i=0;i<s.n;i++){
      const a=p.samples.x[i]-p.curve.x[i*factor],b=-p.samples.y[i]-p.curve.y[i*factor];
      mse+=a*a+b*b;
    }
    p.rms=Math.sqrt(mse/s.n);
  }
  $('samples').value=s.n;$('mode').value=s.mode;$('count').max=s.n;$('count').value=s.m;
  $('less').disabled=s.m===1;$('more').disabled=s.m===s.n;
  range($('amount'),10000*Math.log(s.m)/Math.log(s.n));
  $('amount').setAttribute('aria-valuetext',s.m+' 项');
  for(const b of all('[data-num]'))b.classList.toggle('active',(b.dataset.num==='all'?s.n:+b.dataset.num)===s.m);
  showPath();
}
function showPath(){
  const p=current();
  $('pathName').textContent='路径 '+(s.index+1)+' / '+s.items.length;
  $('choosePath').title=p.path.name;
  $('open').hidden=p.path.closed;
  [...$('pathList').children].forEach((b,j)=>b.classList.toggle('active',j===s.index));
  $('error').textContent=p.rms>0&&p.rms<1e-5?p.rms.toExponential(2):fmt(p.rms,5);
  $('error').title='采样点上的 RMS = '+p.rms;
  Lesson.sync();renderRows();paintBars();draw();
}
function setM(m){
  if(!Number.isFinite(m)){$('count').value=s.m;return}
  m=clamp(Math.round(m),1,s.n);
  if(s.m===m&&(s.mode!=='range'||s.low===-Math.floor(m/2))){$('count').value=m;return}
  if(s.mode==='range')centerBand(m);
  s.m=m;rebuild();
}
$('samples').onchange=()=>{
  const n=+$('samples').value;
  const items=s.items.map(p=>analyze(p.path,n));
  s.m=s.m===s.n?n:Math.min(s.m,n);s.n=n;s.items=items;s.pin=null;
  rebuild();
};
$('mode').onchange=()=>{
  s.mode=$('mode').value;
  if(s.mode==='range'&&(s.high-s.low+1!==s.m||s.low< -s.n/2||s.high>=s.n/2))centerBand(s.m);
  rebuild();
};
for(const input of [$('lowK'),$('highK')]){
  input.onchange=()=>setBand($('lowK').valueAsNumber,$('highK').valueAsNumber);
  input.onkeydown=e=>{if(e.key==='Enter')input.blur()};
}
$('count').onchange=()=>setM($('count').valueAsNumber);
$('count').onkeydown=e=>{if(e.key==='Enter')$('count').blur()};
$('less').onclick=()=>setM(s.m-1);
$('more').onclick=()=>setM(s.m+1);
$('amount').oninput=e=>setM(Math.pow(s.n,+e.target.value/10000));
$('amount').onkeydown=e=>{if(['ArrowLeft','ArrowDown','ArrowRight','ArrowUp'].includes(e.key)){
  e.preventDefault();setM(s.m+(e.key==='ArrowLeft'||e.key==='ArrowDown'?-1:1));
}};
for(const b of all('[data-num]'))b.onclick=()=>setM(b.dataset.num==='all'?s.n:+b.dataset.num);
$('solo').onchange=e=>{s.solo=e.target.checked;fit();closeMenu()};
$('warn').onclick=()=>message(s.warnings.join('\n'),7500);
for(const el of all('[data-layer]'))el.onclick=()=>{
  const key=el.dataset.layer;s.layers[key]=!s.layers[key];el.setAttribute('aria-pressed',s.layers[key]);draw();
};
let lastRead=0;
async function readFile(file){
  if(!file)return;
  const id=++lastRead;
  if(!/\.svg$/i.test(file.name)&&file.type!=='image/svg+xml')return message('请选择 SVG 矢量图。PNG、JPG 等位图需先描摹为路径。');
  if(file.size>8*1024*1024)return message('SVG 超过 8 MiB，请先删除嵌入的位图或简化路径。');
  try{
    const text=await file.text();
    if(id===lastRead)loadShape({text,name:file.name,icon:'pen'});
  }catch{message('无法打开文件，请检查它是否仍在本机。')}
}
$('upload').onclick=()=>$('file').click();
$('file').onchange=e=>{readFile(e.target.files[0]);e.target.value=''};
let dragLevel=0;
window.addEventListener('dragenter',e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();dragLevel++;$('drop').hidden=false}});
window.addEventListener('dragover',e=>e.preventDefault());
window.addEventListener('dragleave',()=>{if(--dragLevel<=0){dragLevel=0;$('drop').hidden=true}});
window.addEventListener('drop',e=>{e.preventDefault();dragLevel=0;$('drop').hidden=true;if(!document.querySelector('dialog[open]'))readFile(e.dataTransfer.files[0])});
