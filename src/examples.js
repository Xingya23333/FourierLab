'use strict';
const examples = (() => {
  // The right half is traversed top to bottom. Reverse the mirrored cubics
  // to form one closed pen stroke without a seam down the middle.
  const wing=[
    [0,-61], [5,-61,7,-59,10,-55],
    [16,-82,35,-118,61,-140],[72,-150,80,-147,75,-140],
    [71,-134,65,-136,59,-131],[32,-108,21,-74,14,-46],
    [18,-40,18,-33,18,-26],
    [48,-85,104,-135,169,-165],
    [206,-182,283,-207,302,-183],
    [313,-168,286,-152,294,-132],
    [273,-116,291,-99,271,-82],
    [273,-60,251,-58,254,-39],
    [235,-29,237,-11,214,-12],
    [201,3,178,0,151,4],
    [193,7,230,24,222,49],
    [207,51,210,74,190,75],
    [174,87,191,109,160,115],
    [140,128,156,153,125,158],
    [96,181,113,226,95,226],
    [76,224,102,176,76,167],
    [60,173,47,158,52,144],
    [29,144,28,121,33,107],
    [18,99,18,74,14,48],
    [12,82,10,120,0,122]
  ];
  // Start along the wing so the example has nontrivial real and
  // imaginary parts even though its outline is symmetric.
  const start=7;
  let butterfly='M'+wing[start].slice(-2);
  for(let j=start+1;j<wing.length;j++) butterfly+=' C'+wing[j];
  for(let j=wing.length-1;j>0;j--){
    const [a,b,c,d]=wing[j], [x,y]=wing[j-1].slice(-2);
    butterfly+=' C'+[-c,d,-a,b,-x,y];
  }
  for(let j=1;j<=start;j++) butterfly+=' C'+wing[j];
  const dolphin='M-303 71 C-261 53 -255 17 -210 11 C-183 -17 -124 -63 -70 -72 C-59 -104 -70 -135 -97 -147 C-19 -153 2 -94 27 -88 C126 -82 225 -20 259 59 C269 84 281 92 301 96 Q323 100 318 112 C314 124 284 125 269 120 C256 139 215 127 199 109 C158 70 111 60 72 60 C88 86 73 122 34 141 C44 93 13 70 -23 52 C-97 44 -175 36 -212 60 C-225 80 -249 141 -319 139 C-284 121 -284 92 -274 82 C-292 78 -313 76 -335 86 Q-328 76 -303 71 Z';
  let bloom='';
  for(let j=0;j<1800;j++){
    const a=2*Math.PI*j/1800, r=161+48*Math.cos(7*a)+16*Math.sin(14*a)+28*Math.sin(3*a);
    bloom+=(j===0?'M':'L')+(r*Math.cos(a)).toFixed(4)+' '+(r*Math.sin(a)).toFixed(4);
  }
  return [
    ['凤尾蝶','butterfly','<path d="'+butterfly+' Z"/>'],
    ['海豚','dolphin','<path d="'+dolphin+'"/>'],
    ['七瓣花','flower','<path d="'+bloom+' Z"/>'],
    ['心形','heart','<path d="M0 197 C-57 129 -230 37 -230 -83 C-230 -211 -71 -241 0 -120 C71 -241 230 -211 230 -83 C230 37 57 129 0 197Z"/>'],
    ['正方形','square','<rect x="-120" y="-120" height="240" width="240"/>'],
    ['圆','circle','<circle r="100"/>']
  ].map(([name,icon,body])=>({name,icon,text:'<svg xmlns="http://www.w3.org/2000/svg">'+body+'</svg>'}));
})();
