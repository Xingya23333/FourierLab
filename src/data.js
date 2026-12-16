'use strict';
const deg=c=>c.phase*180/Math.PI;
const phaseText=(c,p=1)=>c.amp>1e-12?fmt(deg(c),p):'—';
function pin(k){
  if(Lesson.stage!==2){
    if(current().rank[(k+s.n)%s.n]>=s.m)includeRank(current().rank[(k+s.n)%s.n]);
    Lesson.study(k);return;
  }
  s.pin=s.pin===k?null:k;
  highlight();
}
function highlight(){
  for(const row of $('coefficientRows').children)row.classList.toggle('chosen',+row.dataset.k===(s.hover??s.pin));
  paintBars();draw();
}
function renderRows(){
  const frag=document.createDocumentFragment();
  for(const [j,c] of current().ordered.slice(0,32).entries()){
    const tr=document.createElement('tr');tr.dataset.k=c.k;
    tr.classList.toggle('omitted',j>=s.m);tr.classList.toggle('chosen',c.k===s.pin);
    tr.title='k = '+signed(c.k)+'   '+fmt(c.re,7)+(c.im<0?' − ':' + ')+fmt(Math.abs(c.im),7)+'i'+(j>=s.m?'（未叠加）':'');
    const btn=choice(signed(c.k),()=>pin(c.k));btn.classList.add(color(c.k)||'constant');
    btn.setAttribute('aria-label','查看频率 '+c.k+' 对应的向量');
    tr.insertCell().append(btn);
    for(const x of [c.re,c.im,c.amp])tr.insertCell().textContent=fmt(x,2);
    tr.insertCell().textContent=phaseText(c);
    tr.onclick=e=>{if(!btn.contains(e.target))pin(c.k)};
    frag.append(tr);
  }
  $('coefficientRows').replaceChildren(frag);
}
function paintBars(){
  if(!current())return;
  const dims=canvasSize($('spectrum'));if(!dims)return;
  const {ctx,w,h}=dims,p=current(),base=h-21,step=(w-16)/31;
  const a=Array.from({length:31},(_,i)=>getCoeff(p,i-15));
  const max=Math.max(...a.map(c=>c.k?c.amp:0))||1;
  ctx.clearRect(0,0,w,h);
  ctx.font='11px Consolas, monospace';ctx.textAlign='center';
  ctx.beginPath();ctx.moveTo(2,base+.5);ctx.lineTo(w-2,base+.5);
  stroke(ctx,'#414c5c',1);
  ctx.beginPath();ctx.moveTo(w/2,3);ctx.lineTo(w/2,base);ctx.setLineDash([3,4]);
  stroke(ctx,'#46505e',1);ctx.setLineDash([]);
  for(let i=0;i<31;i++){
    const c=a[i],k=c.k,x=8+(i+.5)*step,bw=Math.max(2,step*.62);
    const hot=k===(s.hover??s.pin);
    const clr=hot?'#ffce69':k>0?'#62dec6':'#84adff';
    if(k%5===0){
      ctx.fillStyle=hot?'#ffce69':'#99a5b7';ctx.fillText(signed(k).replace('-','−'),x,h-4);
    }
    if(!k)continue;
    const ht=Math.max(1.2,Math.sqrt(c.amp/max)*(base-5));
    ctx.globalAlpha=hot||p.rank[(k+s.n)%s.n]<s.m?1:.28;
    const gr=ctx.createLinearGradient(0,base-ht,0,base);
    gr.addColorStop(0,clr);gr.addColorStop(1,clr+'97');
    ctx.beginPath();ctx.roundRect(x-bw/2,base-ht,bw,ht,[2,2,0,0]);ctx.fillStyle=gr;ctx.fill();
    ctx.globalAlpha=1;
  }
}
function mouseK(e){
  return clamp(Math.floor((e.offsetX-8)*31/($('spectrum').clientWidth-16))-15,-15,15);
}
$('spectrum').onpointermove=e=>{
  const k=mouseK(e);if(k===s.hover)return;
  s.hover=k;
  const c=getCoeff(current(),k),tip=$('barTip');
  tip.textContent='k = '+signed(k)+'　幅值 '+fmt(c.amp,4)+'　相位 '+phaseText(c,2)+(c.amp>1e-12?'°':'');
  tip.hidden=false;
  tip.style.left=clamp(e.offsetX-tip.offsetWidth/2,0,$('bars').clientWidth-tip.offsetWidth)+'px';
  highlight();
};
$('spectrum').onpointerleave=()=>{s.hover=null;$('barTip').hidden=true;highlight()};
$('spectrum').onclick=e=>pin(mouseK(e));

let tab='coeff',page=0,loc=null;
const pageSize=40;
function openData(kind){
  closeMenu();const p=current();
  $('detailName').textContent=s.shape.name+(s.items.length===1?'':' · '+p.path.name);
  $('detailInfo').textContent='路径 '+(s.index+1)+' / '+s.items.length+'　·　'+(p.path.closed?'闭合':'原路折返')+'　·　N = '+s.n+'　·　M = '+s.m;
  $('findK').min=-s.n/2;$('findK').max=s.n/2-1;
  $('rangeK').textContent='范围　−'+s.n/2+' 至 +'+(s.n/2-1);
  if(!$('detail').open)$('detail').showModal();
  showTab(kind);
}
function showTab(kind){
  tab=kind;page=0;loc=null;
  for(const b of all('[data-tab]'))b.classList.toggle('active',b.dataset.tab===kind);
  $('filters').hidden=kind!=='coeff';$('waveBox').hidden=kind!=='sample';$('formula').hidden=kind!=='formula';
  $('values').hidden=$('pages').hidden=kind==='formula';$('copy').hidden=kind!=='formula';
  $('exportData').lastElementChild.textContent=kind==='formula'?'导出展开式 TXT':'导出本路径 CSV';
  if(kind==='formula'){
    $('explain').innerHTML='<span class="hat">z</span>(t) = ∑<sub>k∈S</sub> c<sub>k</sub> e<sup>i2πkt</sup>　 (0 ≤ t ≤ 1)';
    $('expression').textContent=formulaText(current());
    $('expression').scrollTop=0;
  }else{
    $('findK').value='';
    const labels=kind==='coeff'?['频率 k','实部','虚部','幅值 |cₖ|','相位 (°)','次序','画布']:['序号 j','t = j/N','实部 x','虚部 y','重建实部','重建虚部','绝对误差'];
    $('detailHead').innerHTML='<tr>'+labels.map(a=>'<th>'+a+'</th>').join('')+'</tr>';
    dataPage();
    if(kind==='sample')requestAnimationFrame(waveform);
  }
}
function sampleRow(p,i){
  const j=i*p.curve.x.length/s.n, x=p.samples.x[i],y=-p.samples.y[i],u=p.curve.x[j],v=p.curve.y[j];
  return [i,i/s.n,x,y,u,v,Math.hypot(u-x,v-y)];
}
function dataPage(){
  const p=current(),start=page*pageSize,end=Math.min(s.n,start+pageSize);
  $('pageInfo').textContent=(start+1)+'–'+end+' / '+s.n;
  $('prev').disabled=page===0;$('next').disabled=end===s.n;
  const frag=document.createDocumentFragment();
  for(let i=start;i<end;i++){
    const tr=document.createElement('tr');
    if(tab==='coeff'){
      const c=p.ordered[i];
      for(const val of [signed(c.k),fmt(c.re,7),fmt(c.im,7),fmt(c.amp,7),phaseText(c,5),i+1])tr.insertCell().textContent=val;
      tr.firstChild.className=color(c.k);
      tr.classList.toggle('chosen',loc===i);tr.classList.toggle('omitted',i>=s.m);
      const select=()=>{
        $('detail').close();
        includeRank(i);
        if(Lesson.stage!==2)Lesson.study(c.k);
        s.pin=c.k;highlight();
      };
      tr.insertCell().append(choice(i<s.m?'查看':s.mode==='range'?'扩至此频率':'叠加至此',select));
      tr.onclick=e=>{if(!e.target.closest('button'))select()};
    }else{
      const row=sampleRow(p,i);
      for(const val of row)tr.insertCell().textContent=fmt(val,6);
      tr.title='回到此采样时刻';
      tr.onclick=()=>{$('detail').close();Lesson.go(2,false,i/s.n)};
    }
    frag.append(tr);
  }
  $('detailRows').replaceChildren(frag);$('values').scrollTop=0;
  if(loc!==null)$('detailRows').querySelector('.chosen')?.scrollIntoView({block:'center'});
}
function waveform(){
  const dims=canvasSize($('wave'));if(!dims||!current())return;
  const {w,h,ctx}=dims,{x,y}=current().samples;
  let lo=Infinity,hi=-Infinity;
  for(let i=0;i<s.n;i++){lo=Math.min(lo,x[i],-y[i]);hi=Math.max(hi,x[i],-y[i])}
  const left=64,right=w-12,top=27,bottom=h-21;
  const X=t=>left+(right-left)*t,Y=v=>bottom-(v-lo)*(bottom-top)/(hi-lo||1);
  ctx.clearRect(0,0,w,h);ctx.lineWidth=1;
  ctx.font='12px Consolas, "Microsoft YaHei UI", sans-serif';
  ctx.fillStyle='#60decc';ctx.fillText('实部 x(t)',left,14);
  ctx.fillStyle='#84adff';ctx.fillText('虚部 y(t)',left+95,14);
  ctx.fillStyle='#a8b4c5';
  ctx.beginPath();
  for(const y0 of [lo,(lo+hi)/2,hi]){
    ctx.textAlign='right';ctx.fillText(fmt(y0,2),left-9,Y(y0)+4);ctx.moveTo(left,Y(y0));ctx.lineTo(right,Y(y0));
  }
  for(const t of [0,.25,.5,.75,1]){
    ctx.textAlign='center';ctx.fillText(t,X(t),h-4);ctx.moveTo(X(t),top);ctx.lineTo(X(t),bottom);
  }
  stroke(ctx,'#343c48',1);
  for(const arr of [x,y]){
    ctx.beginPath();
    for(let j=0;j<=s.n;j++)ctx.lineTo(X(j/s.n),Y((arr===x?1:-1)*arr[j%s.n]));
    stroke(ctx,arr===x?'#60decc':'#84adff',1.6);
  }
  ctx.beginPath();ctx.moveTo(X(s.t),top);ctx.lineTo(X(s.t),bottom);stroke(ctx,'#ffcc62',1);
}
$('wave').onclick=e=>{
  const t=clamp((e.offsetX-64)/($('wave').clientWidth-76),0,1);
  $('detail').close();Lesson.go(2,false,t);
};
function locate(){
  const k=$('findK').valueAsNumber;
  if(!Number.isInteger(k)||k<-s.n/2||k>=s.n/2)return message('请输入范围内的整数频率。');
  loc=current().rank[(k+s.n)%s.n];page=Math.floor(loc/pageSize);dataPage();
}
$('locate').onclick=locate;
$('findK').onkeydown=e=>{if(e.key==='Enter')locate()};
$('prev').onclick=()=>{loc=null;page--;dataPage()};
$('next').onclick=()=>{loc=null;page++;dataPage()};
$('showData').onclick=()=>openData('coeff');
$('combination').onclick=()=>openData('formula');
$('guide').onclick=()=>{closeMenu();$('theory').showModal()};
for(const b of all('[data-tab]'))b.onclick=()=>showTab(b.dataset.tab);
for(const b of all('.close'))b.onclick=()=>b.closest('dialog').close();
for(const dlg of all('dialog')){
  dlg.addEventListener('click',e=>{
    const b=dlg.getBoundingClientRect();
    if(e.target===dlg&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))dlg.close();
  });
  dlg.addEventListener('close',()=>{if(dlg.contains($('toast'))){$('toast').hidden=true;document.body.append($('toast'))}});
}

// Expressions and CSV files keep the unrounded doubles used by the animation.
function formulaText(p){
  return p.selected.map(({k,re,im},i)=>(i?'     + ':'z(t) = ')+'('+re+(im<0?' - ':' + ')+Math.abs(im)+'i)'+(k?' * exp(2πi * ('+k+') * t)':'')).join('\n');
}
// In the desktop host, a shared buffer transfers the binary export to
// the Windows Save As dialog without invoking a browser download.
let pendingFile=null;
if(isDesktop){
  const bridge=window.chrome.webview;
  bridge.addEventListener('sharedbufferreceived',async e=>{
    const buffer=e.getBuffer();
    let result='cancel';
    try{
      const output=new Uint8Array(buffer);
      const blob=pendingFile;
      for(let i=0;i<blob.size;i+=1048576){
        output.set(new Uint8Array(await blob.slice(i,i+1048576).arrayBuffer()),i);
      }
      result='ready';
    }catch{message('无法准备导出数据，请重试。')}
    finally{bridge.releaseBuffer(buffer);bridge.postMessage(result)}
  });
  bridge.addEventListener('message',e=>{
    pendingFile=null;
    if(e.data==='saved')message('文件已保存。',1850);
    if(e.data==='error')message('未能保存文件，请检查可用空间和保存位置。');
  });
}
function download(blob,suffix){
  const name=s.shape.name.replace(/\.svg$/i,'').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,70)+'_'+suffix;
  if(isDesktop){
    if(pendingFile)return message('正在导出上一个文件，请稍候。');
    pendingFile=blob;window.chrome.webview.postMessage('save|'+blob.size+'|'+name);return;
  }
  const a=document.createElement('a'),url=URL.createObjectURL(blob);
  a.download=name;
  a.href=url;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000);
}
function csvBlob(paths,kind){
  const coeff=kind==='coeff';
  const parts=['\uFEFF'+(coeff?'路径编号,采样数N,叠加项数M,次序,频率k,实部Re,虚部Im,幅值,初相位rad,初相位deg,是否叠加':'路径编号,采样数N,叠加项数M,序号j,归一化时间t,实部x,虚部y,重建实部,重建虚部,绝对误差')+'\r\n'];
  let chunk='';
  for(const p of paths){
    const prefix=(s.items.indexOf(p)+1)+','+s.n+','+s.m+',';
    for(let i=0;i<s.n;i++){
      const c=p.ordered[i];
      chunk+=prefix+(coeff?[i+1,c.k,c.re,c.im,c.amp,c.amp?c.phase:'',c.amp?deg(c):'',+(i<s.m)]:sampleRow(p,i)).join(',')+'\r\n';
      if(chunk.length>=131072){parts.push(chunk);chunk=''}
    }
  }
  parts.push(chunk);return new Blob(parts,{type:'text/csv;charset=utf-8'});
}
function svgBlob(paths){
  const b=bounds(paths,'curve'),span=Math.max(b.width,b.height)||1,pad=span*.035;
  const box=[b.left-pad,b.top-pad,b.width+2*pad,b.height+2*pad].join(' ');
  const parts=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+box+'" fill="none" stroke="#15283e" stroke-width="'+span/360+'" stroke-linecap="round" stroke-linejoin="round">\n'];
  for(const p of paths){
    const {x,y}=p.curve;
    let data='M'+x[0]+' '+(-y[0]);
    for(let i=1;i<x.length;i++)data+=' L'+x[i]+' '+(-y[i]);
    parts.push('<path d="'+data+' Z"/>\n');
  }
  parts.push('</svg>');
  return new Blob(parts,{type:'image/svg+xml;charset=utf-8'});
}
function exportAs(kind,single=false){
  closeMenu();
  const paths=single?[current()]:visible();
  const prefix=single||s.solo?'路径'+(s.index+1)+'_':'';
  if(kind==='png'){
    draw();screenEl.toBlob(blob=>{if(blob)download(blob,'当前画面.png');else message('画面未能导出，请重试。')});return;
  }
  if(kind==='svg')return download(svgBlob(paths),prefix+'重建轮廓.svg');
  if(kind==='formula'){
    const head='周期 T = 1，z = x - i y_svg，N = '+s.n+'，M = '+s.m+'（含常数项）\n';
    const formulas=paths.map(p=>'\n路径 '+(1+s.items.indexOf(p))+'（'+(p.path.closed?'闭合':'原路折返')+'）\n'+formulaText(p));
    return download(new Blob(['\uFEFF',head,...formulas.map(f=>f+'\n')],{type:'text/plain;charset=utf-8'}),prefix+'线性组合.txt');
  }
  download(csvBlob(paths,kind),prefix+(kind==='coeff'?'傅里叶系数':'时域采样')+'.csv');
}
for(const b of all('[data-export]'))b.onclick=()=>exportAs(b.dataset.export);
$('exportData').onclick=()=>exportAs(tab,true);
$('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText($('expression').textContent);message('已复制当前路径的展开式。')}
  catch{
    const r=document.createRange();r.selectNodeContents($('expression'));const sel=getSelection();sel.removeAllRanges();sel.addRange(r);
    message('已选中展开式，按 Ctrl+C 复制。');
  }
};
