const assert=require('node:assert/strict');
const {test}=require('node:test');
const path=require('node:path');
const fs=require('node:fs');
require('../src/fourier.js');
const text=fs.readFileSync(path.join(__dirname,'../src/projection.js'),'utf8');
const Projection=new Function(text+'\nreturn Projection;')();
const tau=2*Math.PI;
function sample(n){
  const x=new Float64Array(n),y=new Float64Array(n);
  for(let j=0;j<n;j++){
    const a=tau*j/n;
    x[j]=7+12*Math.cos(a+.31)-3*Math.cos(-7*a+.68)+6*(j%2?1:-1);
    y[j]=141-12*Math.sin(a+.31)+3*Math.sin(-7*a+.68)+.21*Math.sin(12*a);
  }
  return {x,y};
}
test('direct projection without cached FFT matches every signed bin',()=>{
  const samples=sample(128),fft=Fourier.analyze(samples);
  for(const c of fft){
    const model=Projection.build({samples},c.k),p=Projection.value(model,1);
    assert.ok(Math.hypot(p.re-c.re,p.im-c.im)<1e-12);
    assert.equal(p.count,128);
    assert.deepEqual(Projection.value(model,0),{re:0,im:0,amp:0,phase:0,count:0});
  }
});
test('intermediate means follow the centered samples and complex rotation direction',()=>{
  const samples=sample(2048),fft=Fourier.analyze(samples);
  for(const k of [0,-1,1,-7,6,-12,-1024]){
    const model=Projection.build({samples,coeff:fft},k);
    for(const end of [1,2,44,80,98,512,1693,2048]){
      let re=0,im=0;
      for(let i=0;i<end;i++){
        const a=-tau*(k*i%2048)/2048,c=Math.cos(a),s=Math.sin(a);
        const x=samples.x[i]-(k?fft[0].re:0),y=-samples.y[i]-(k?fft[0].im:0);
        re+=x*c-y*s;im+=x*s+y*c;
      }
      const p=Projection.value(model,end/2048);
      assert.equal(end,p.count);
      assert.ok(Math.hypot(p.re-re/end,p.im-im/end)<1e-11);
      assert.ok(Math.abs(p.amp-Math.hypot(re/end,im/end))<1e-11);
      if(p.amp>1e-9)assert.ok(Math.abs(p.phase-Math.atan2(im,re))<1e-10);
    }
  }
});
test('final projection agrees with coefficient table including the Nyquist bin',()=>{
  const samples=sample(16384),coeff=Fourier.analyze(samples);
  for(const k of [-8192,-7993,-7,0,1,12,74,8157]){
    const p=Projection.value(Projection.build({samples,coeff},k),1);
    const c=coeff[(k+16384)%16384];
    assert.equal(p.re,c.re);assert.equal(p.im,c.im);assert.equal(p.phase,c.phase);
  }
});
