'use strict';
// Direct projection of one complex harmonic. Prefix sums let the viewer
// scrub to any intermediate mean, independently of the FFT and frame rate.
const Projection=(()=>{
  const tau=2*Math.PI;
  const aqua='#61e2ce',blue='#8bb5ff',gold='#ffd373',muted='#b1bece';
  function build(p,k){
    const {x,y}=p.samples,n=x.length;
    if(!Number.isInteger(k)||k< -n/2||k>=n/2||!n||n!==y.length)throw new RangeError('频率超出采样范围');
    const make=()=>new Float64Array(n);
    // Use SVG's inverted vertical coordinate just once. A translation
    // contributes only at k=0, so remove it before winding nonzero k.
    const a=make(),b=make(),u=make(),v=make();
    const xr=new Float64Array(n+1),yi=new Float64Array(n+1);
    let mx=0,my=0,ex=0,ey=0;
    for(let j=0;j<n;j++){
      const dx=x[j]/n-ex,dy=-y[j]/n-ey,nextX=mx+dx,nextY=my+dy;
      ex=nextX-mx-dx;ey=nextY-my-dy;mx=nextX;my=nextY;
    }
    let scale=0;
    ex=ey=0;
    for(let j=0;j<n;j++){
      scale=Math.max(scale,Math.abs(x[j]),Math.abs(y[j]));
      a[j]=x[j]-mx;b[j]=-y[j]-my;
      const turns=(k*j)%n;
      const angle=-tau*(turns/n-Math.round(turns/n));
      const cos=Math.cos(angle),sin=Math.sin(angle);
      u[j]=k?a[j]*cos-b[j]*sin:x[j];
      v[j]=k?a[j]*sin+b[j]*cos:-y[j];
      const dx=u[j]/n-ex,dy=v[j]/n-ey;
      xr[j+1]=xr[j]+dx;yi[j+1]=yi[j]+dy;
      ex=xr[j+1]-xr[j]-dx;ey=yi[j+1]-yi[j]-dy;
    }
    // Keep the phase continuous with the FFT table at the ±π cut.
    // With no table (e.g. tests) this is a fully independent direct DFT.
    const c=p.coeff?.[(k+n)%n];
    if(c&&Math.hypot(xr[n]-c.re,yi[n]-c.im)<=64*Number.EPSILON*scale){
      xr[n]=c.re;yi[n]=c.im;
    }
    const radius=k?Math.hypot(xr[n],yi[n]):0;
    const left=extent(a,b,0),right=extent(u,v,radius);
    return {k,n,a,b,u,v,xr,yi,left,right,mx,my};
  }
  function value({n,xr,yi},fraction){
    const count=Math.max(0,Math.min(n,Math.floor(n*fraction)));
    const re=count?xr[count]*(n/count):0,im=count?yi[count]*(n/count):0;
    const amp=Math.hypot(re,im);
    return {re,im,amp,phase:amp?Math.atan2(im,re):0,count};
  }
  function extent(x,y,r){
    let x0=-r,y0=-r,x1=r,y1=r;
    for(let j=0;j<x.length;j++){
      x0=Math.min(x0,x[j]);x1=Math.max(x1,x[j]);
      y0=Math.min(y0,y[j]);y1=Math.max(y1,y[j]);
    }
    return {width:x1-x0,height:y1-y0,x:x0/2+x1/2,y:y0/2+y1/2};
  }
  function viewport(e,x,y,w,h){
    const scale=Math.min(e.width?w/e.width:Infinity,e.height?h/e.height:Infinity);
    const s=Number.isFinite(scale)?scale:1;
    return {X:v=>x+w/2+(v-e.x)*s,Y:v=>y+h/2-(v-e.y)*s,scale:s};
  }
  function paint(m,ctx,rect,fraction){
    const {x,y,w,h}=rect,{n,k,a,b,u,v}=m;
    if(w<1||h<1)return;
    const avg=value(m,fraction),j=Math.max(avg.count-1,0);
    const slim=w<420||h<245,large=w>=650&&h>345;
    const gap=slim?20:38,pad=slim?9:15;
    const pw=(w-gap)/2,rx=pw+gap,mid=w/2;
    const top=slim?30:large?54:40,bottom=slim?48:large?77:62;
    const ph=Math.max(1,h-top-bottom);
    const left=viewport(m.left,pad,top,pw-2*pad,ph);
    const right=viewport(m.right,rx+pad,top,pw-2*pad,ph);
    const ox=right.X(0),oy=right.Y(0);
    const high=Math.abs(k)>14||Math.abs(k)>n/20;
    ctx.save();ctx.translate(x,y);ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();
    ctx.lineCap='round';ctx.lineJoin='round';ctx.setLineDash([]);ctx.textAlign='center';ctx.textBaseline='middle';
    const font=(size,weight=400)=>{ctx.font=weight+' '+size+'px "Segoe UI","Microsoft YaHei UI","PingFang SC",sans-serif'};
    const text=(msg,x,y,color)=>{ctx.fillStyle=color;ctx.fillText(msg,x,y)};
    const line=(x1,y1,x2,y2,col,width=1)=>{
      ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);stroke(ctx,col,width);
    };
    const mark=(x,y,color,r)=>{
      ctx.save();ctx.shadowColor=color;ctx.shadowBlur=9;
      dot(ctx,x,y,r+1.5,'#0e1621');dot(ctx,x,y,r,color);ctx.restore();
    };
    const titleY=slim?11:large?19:14,cy=top+ph/2;
    font(slim?12:large?16:14,600);
    text('原轮廓取样',pw/2,titleY,'#e1eaf5');
    text(k?'反向旋转 · 取平均':'直接取平均',rx+pw/2,titleY,'#e1eaf5');
    const span=slim?7:13;
    line(mid-span,cy,mid+span,cy,'#7b91ab',1.6);
    for(const t of [-1,1])line(mid+span,cy,mid+span*.55,cy+t*span*.46,'#7b91ab',1.6);

    // Keep the origin visible in the rotated plane. In the source plane
    // the ray starts at c0 rather than at SVG's top left.
    line(rx+3,oy,w-3,oy,'#859fba66');
    line(ox,top-7,ox,top+ph+7,'#859fba66');
    if(!slim){
      font(12);
      text('Re',w-10,oy+(oy-top<20?12:-11),'#899eb6');
      text('Im',ox+(w-ox<35?-14:14),top-6,'#899eb6');
    }
    function path(vp,xs,ys,limit,closed){
      ctx.beginPath();let lastX=vp.X(xs[0]),lastY=vp.Y(ys[0]);
      ctx.moveTo(lastX,lastY);
      for(let i=1;i<limit;i++){
        const xx=vp.X(xs[i]),yy=vp.Y(ys[i]);
        if(i+1<limit&&Math.abs(xx-lastX)+Math.abs(yy-lastY)<.4)continue;
        ctx.lineTo(xx,yy);lastX=xx;lastY=yy;
      }
      if(closed)ctx.closePath();
    }
    path(left,a,b,n,true);ctx.setLineDash([4,4]);stroke(ctx,'#a8bdd5b8',1.55);ctx.setLineDash([]);
    if(avg.count>1){path(left,a,b,avg.count,avg.count===n);stroke(ctx,aqua,2)}
    // Showing the chords of fast rotations would produce opaque fans.
    // For these bins show a decimated cloud but still sum EVERY sample.
    if(high){
      const m=Math.min(slim?360:1000,n);
      const side=slim?1.4:1.8;
      for(let t=0;t<m;t++){
        const idx=Math.floor((t+(t*.61803398875)%1)*n/m);
        ctx.fillStyle=idx<avg.count?'#87b5ffb8':'#90a4c148';
        ctx.fillRect(right.X(u[idx])-side/2,right.Y(v[idx])-side/2,side,side);
      }
    }else{
      path(right,u,v,n,true);ctx.setLineDash([4,4]);stroke(ctx,'#a8bdd582',1.3);ctx.setLineDash([]);
      if(avg.count>1){path(right,u,v,avg.count,avg.count===n);stroke(ctx,blue,1.7)}
    }
    const ax=left.X(a[j]),ay=left.Y(b[j]),bx=right.X(u[j]),by=right.Y(v[j]);
    if(k){
      line(left.X(0),left.Y(0),ax,ay,'#8ef4e3bd',1.5);
      dot(ctx,left.X(0),left.Y(0),3.4,'#e7f4ff');
      if(!slim){
        font(14);text('c₀',left.X(0)+(left.X(0)>pw-22?-15:15),left.Y(0)+11,'#d7e5f5');
      }
    }
    mark(ax,ay,aqua,4.1);
    if(avg.count){
      ctx.setLineDash([3,4]);line(ox,oy,bx,by,'#91b7ffb5',1.2);ctx.setLineDash([]);
      mark(bx,by,k?blue:aqua,4.1);
      const cx=right.X(avg.re),cy=right.Y(avg.im),r=avg.amp*right.scale;
      if(k&&r>3){
        ctx.save();
        ctx.beginPath();ctx.rect(rx,top-pad,pw,ph+2*pad);ctx.clip();
        ctx.beginPath();ctx.arc(ox,oy,r,0,tau);
        stroke(ctx,avg.count===n?'#ffcf66c4':'#ffcf664e',1.2);
        if(r>21){
          ctx.beginPath();ctx.arc(ox,oy,Math.min(24,.32*r),0,-avg.phase,avg.phase>0);
          stroke(ctx,'#fcd680ce',1.4);
        }
        ctx.restore();
      }
      dot(ctx,ox,oy,2.8,'#e8f2ff');
      drawArrow(ctx,ox,oy,cx,cy,r,gold,false);
      mark(cx,cy,gold,4.9);
      dot(ctx,cx,cy,1.8,'#fff8dc');
    }
    const legends=k?[[aqua,'当前样本'],[blue,'旋转后'],[gold,'平均位置']]:
      [[aqua,'当前样本'],[gold,'平均位置']];
    const legendY=h-(slim?28:large?47:37),spacing=Math.min(w/legends.length,large?140:115);
    font(slim?11:large?14:13);
    legends.forEach(([color,label],i)=>{
      const center=mid+(i-(legends.length-1)/2)*spacing;
      dot(ctx,center-ctx.measureText(label).width/2-5,legendY,3.5,color);
      text(label,center+7,legendY,muted);
    });
    font(slim?11:large?14:12);
    const note=k?'先减去平均位置 c₀，不改变非零频率的系数。':'k = 0 时不旋转，所有样本的平均位置就是 c₀。';
    text(note,mid,h-(slim?8:large?17:12),'#9cafc4');
    ctx.restore();
  }
  return Object.freeze({build,value,paint});
})();
