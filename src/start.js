'use strict';
loadShape(outlines[0],true);
play(s.playing);
const layoutObserver=new ResizeObserver(()=>{draw();paintBars();if($('detail').open&&tab==='sample')waveform()});
for(const el of [screenEl,$('spectrum'),$('wave'),$('bankScroll')])layoutObserver.observe(el);
requestAnimationFrame(tick);
