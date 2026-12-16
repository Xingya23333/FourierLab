/* SVG → one periodic, arc-length parameterized curve per pen stroke.
   The source DOM is inert. No source node or attribute is inserted into the page. */
(() => {
  'use strict';
  const TAU = Math.PI * 2, DEG = Math.PI / 180;
  const labels = {path:'路径', polygon:'多边形', polyline:'折线', line:'直线',
    rect:'矩形', circle:'圆', ellipse:'椭圆'};
  const invalid = () => { throw new Error('SVG 的路径或坐标格式有误，请检查后再导入。'); };
  const tooLarge = () => { throw new Error('SVG 过于复杂，请简化路径或分组导出。'); };
  const check = x => { if (!Number.isFinite(x)) invalid(); return x; };

  // Read one number at a time: a minus sign can separate coordinates and
  // SVG arc flags may appear next to one another without any separator.
  class Scanner {
    constructor(s) { this.s = s; this.i = 0; }
    next() {
      while (this.i < this.s.length && /[\s,]/.test(this.s[this.i])) this.i++;
      return this.s[this.i] || '';
    }
    number() {
      this.next();
      const re = /[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?/iy;
      re.lastIndex = this.i;
      const token = re.exec(this.s);
      if (!token) invalid();
      this.i = re.lastIndex;
      return check(Number(token[0]));
    }
    flag() {
      const c = this.next();
      if (c !== '0' && c !== '1') invalid();
      this.i++;
      return Number(c);
    }
  }
  function numbers(s, max) {
    const list = [], scan = new Scanner(s);
    while (scan.next()) {
      if (list.length >= max) invalid();
      list.push(scan.number());
    }
    return list;
  }
  function transform(m, text) {
    const s = new Scanner(text);
    while (s.next()) {
      const pattern = /([a-z]+)\s*\(([^()]*)\)/iy;
      pattern.lastIndex = s.i;
      const match = pattern.exec(text);
      if (!match) invalid();
      s.i = pattern.lastIndex;
      const a = numbers(match[2], 6), [x,y,z] = a;
      switch (match[1].toLowerCase() + a.length) {
        case 'translate1': case 'translate2': m = m.translate(x, y ?? 0); break;
        case 'scale1': case 'scale2': m = m.scale(x, y ?? x); break;
        case 'rotate1': m = m.rotate(x); break;
        case 'rotate3': m = m.translate(y,z).rotate(x).translate(-y,-z); break;
        case 'skewx1': m = m.skewX(x); break;
        case 'skewy1': m = m.skewY(x); break;
        case 'matrix6': m = m.multiply(new DOMMatrix(a)); break;
        default: invalid();
      }
    }
    return m;
  }
  function lengthValue(s, base, fallback = 0) {
    if (s == null || s === '' || s === 'auto') return fallback;
    const scan = new Scanner(s.trim().toLowerCase());
    const n = scan.number(), unit = scan.s.slice(scan.i).trim();
    const k = {'':1, px:1, '%':base/100, in:96, cm:96/2.54, mm:96/25.4,
      q:96/101.6, pt:96/72, pc:16}[unit];
    if (!Number.isFinite(k)) throw new Error('SVG 长度单位无法识别，请转成路径或像素。');
    return check(k * n);
  }
  function viewport(el, m, parent, use) {
    const val = (attr,base,def) => lengthValue(use?.getAttribute(attr) ?? el.getAttribute(attr), base, def);
    const box = numbers(el.getAttribute('viewBox') || '', 4);
    if (box.length && (box.length !== 4 || box[2] <= 0 || box[3] <= 0)) invalid();
    // Keep coordinates in the outermost SVG's own user space, independent
    // of how large an HTML page might choose to render it.
    if (!parent) return [m, box.length ? box.slice(2) : [val('width',300,300), val('height',150,150)]];
    const w = val('width',parent[0],parent[0]), h = val('height',parent[1],parent[1]);
    m = m.translate(lengthValue(el.getAttribute('x'),parent[0]), lengthValue(el.getAttribute('y'),parent[1]));
    if (!box.length) return [m,[w,h]];
    const [x,y,bw,bh] = box;
    const fit = el.getAttribute('preserveAspectRatio') || 'xMidYMid meet';
    let sx = w/bw, sy = h/bh;
    if (!/none/i.test(fit)) {
      sx = sy = /slice/i.test(fit) ? Math.max(sx,sy) : Math.min(sx,sy);
      m = m.translate((w-bw*sx) * (/xMin/i.test(fit)?0:/xMax/i.test(fit)?1:.5),
                      (h-bh*sy) * (/yMin/i.test(fit)?0:/yMax/i.test(fit)?1:.5));
    }
    return [m.scale(sx,sy).translate(-x,-y), [bw,bh]];
  }

  // Endpoint form of A/a → center plus two (possibly transformed) basis vectors.
  function arc(m, x0, y0, rx, ry, angle, large, sweep, x, y) {
    const c = Math.cos(angle*DEG), s = Math.sin(angle*DEG);
    rx = Math.abs(rx); ry = Math.abs(ry);
    const dx = (x0-x)/2, dy = (y0-y)/2;
    let a = (c*dx+s*dy)/rx, b = (c*dy-s*dx)/ry;
    const d = Math.hypot(a,b);
    if (d > 1) { rx *= d; ry *= d; a /= d; b /= d; }
    const k = d >= 1 ? 0 : Math.sqrt(1-d*d)/d * (large === sweep ? -1 : 1);
    const h = k*b, j = -k*a;
    const cx = (x+x0)/2 + c*rx*h - s*ry*j, cy = (y+y0)/2 + s*rx*h + c*ry*j;
    const start = Math.atan2(b-j,a-h);
    let delta = Math.atan2(-b-j,-a-h) - start;
    if (sweep && delta < 0) delta += TAU;
    if (!sweep && delta > 0) delta -= TAU;
    return [point(m,cx,cy), vector(m,c*rx,s*rx), vector(m,-s*ry,c*ry), start, delta];
  }
  const point = (m,x,y) => [check(m.a*x + m.c*y + m.e), check(m.b*x + m.d*y + m.f)];
  const vector = (m,x,y) => [check(m.a*x + m.c*y), check(m.b*x + m.d*y)];
  const middle = (a,b) => [(a[0]+b[0])/2,(a[1]+b[1])/2];
  function onEllipse(o,u,v,t) {
    const c = Math.cos(t), s = Math.sin(t);
    return [o[0] + c*u[0] + s*v[0], o[1] + c*u[1] + s*v[1]];
  }
  function pathData(text, m, emit, budget) {
    const scan = new Scanner(text);
    let first, segments = [], cmd = '', prev = '', x = 0, y = 0, ox = 0, oy = 0, cx, cy;
    const P = (x,y) => point(m,x,y);
    const finish = () => {
      if (segments.length) emit(first,segments);
      first = null; segments = [];
    };
    while (scan.next()) {
      if (--budget.ops < 0) tooLarge();
      if (/[a-z]/i.test(scan.next())) cmd = scan.s[scan.i++];
      const code = cmd.toUpperCase();
      if (!prev && code !== 'M') invalid();
      const X = cmd === code ? 0 : x, Y = cmd === code ? 0 : y;
      const num = () => scan.number();
      const pair = () => [X+num(),Y+num()];
      if (!first && code !== 'M') { first = P(x,y); ox = x; oy = y; }
      let end, controls = [];
      switch (code) {
        case 'M':
          finish();
          [x,y] = pair(); ox = x; oy = y; first = P(x,y);
          cmd = cmd === 'M' ? 'L' : 'l';
          break;
        case 'Z':
          segments.push([first]); x = ox; y = oy; finish(); cmd = '';
          break;
        case 'L': end = pair(); break;
        case 'H': end = [X+num(),y]; break;
        case 'V': end = [x,Y+num()]; break;
        case 'C': case 'S': {
          const c1 = code === 'C' ? pair() :
            (prev === 'C' || prev === 'S' ? [2*x-cx,2*y-cy] : [x,y]);
          [cx,cy] = pair(); end = pair();
          controls = [P(...c1),P(cx,cy)];
          break;
        }
        case 'Q': case 'T':
          [cx,cy] = code === 'Q' ? pair() :
            (prev === 'Q' || prev === 'T' ? [2*x-cx,2*y-cy] : [x,y]);
          end = pair();
          controls = [P((x+2*cx)/3,(y+2*cy)/3), P((end[0]+2*cx)/3,(end[1]+2*cy)/3)];
          break;
        case 'A': {
          const rx = num(), ry = num(), angle = num(), large = scan.flag(), sweep = scan.flag();
          end = pair();
          if (rx && ry && (x !== end[0] || y !== end[1]))
            controls = arc(m,x,y,rx,ry,angle,large,sweep,...end);
          break;
        }
        default: invalid();
      }
      if (end) { [x,y] = end; segments.push([P(x,y),...controls]); }
      prev = code;
    }
    finish();
  }

  // Estimate lengths after all affine transforms. Bézier control points
  // are tested against the finite chord, including collinear overshoots.
  function flatten(first, segments, budget) {
    let xmin = first[0], xmax = xmin, ymin = first[1], ymax = ymin;
    function bound([x,y]) {
      xmin = Math.min(xmin,x); xmax = Math.max(xmax,x);
      ymin = Math.min(ymin,y); ymax = Math.max(ymax,y);
    }
    for (const seg of segments) {
      bound(seg[0]);
      if (seg.length === 3) { bound(seg[1]); bound(seg[2]); }
      if (seg.length === 6) bound(onEllipse(seg[1],seg[2],seg[3],seg[4]+seg[5]/2));
    }
    const extent = check(Math.max(xmax-xmin,ymax-ymin));
    if (!extent) return null;
    const tol = extent*5e-7;
    const xs = [first[0]], ys = [first[1]], ss = [0];
    let last = first, length = 0;
    function append(p) {
      if (--budget.points < 0) tooLarge();
      const next = check(length + Math.hypot(p[0]-last[0],p[1]-last[1]));
      if (next > length) {
        last = p; length = next;
        xs.push(p[0]); ys.push(p[1]); ss.push(length);
      }
    }
    function cubic(p,a,b,q,depth) {
      const dx = q[0]-p[0], dy = q[1]-p[1], r2 = dx*dx+dy*dy;
      function close(c) {
        const u = c[0]-p[0], v = c[1]-p[1];
        const t = r2 ? Math.min(1,Math.max(0,(u*dx+v*dy)/r2)) : 0;
        return (u-t*dx)**2 + (v-t*dy)**2 <= tol**2;
      }
      if (depth >= 20 || (close(a) && close(b))) { append(q); return; }
      const A = middle(p,a), B = middle(a,b), C = middle(b,q);
      const D = middle(A,B), E = middle(B,C), F = middle(D,E);
      cubic(p,A,D,F,depth+1); cubic(F,E,C,q,depth+1);
    }
    for (const seg of segments) {
      if (seg.length === 3) cubic(last,seg[1],seg[2],seg[0],0);
      if (seg.length === 6) {
        const [,o,u,v,start,delta] = seg;
        const radius = Math.hypot(...u,...v);
        const count = Math.ceil(Math.abs(delta)*Math.sqrt(radius/(8*tol)));
        if (count > budget.points) tooLarge();
        for (let i=1;i<count;i++) append(onEllipse(o,u,v,start+delta*i/count));
      }
      if (seg.length !== 3) append(seg[0]);
    }
    if (!length) return null;
    const closed = Math.hypot(first[0]-last[0],first[1]-last[1]) <= extent*1e-10;
    return {length,closed, xs:new Float64Array(xs), ys:new Float64Array(ys), ss:new Float64Array(ss)};
  }

  function parse(text) {
    if (typeof text !== 'string' || !text.trim()) throw new Error('SVG 文件为空。');
    if (text.length > 8*1024*1024) tooLarge();
    // Disallow internal entities. Remove the standard external SVG doctype
    // and processing instructions before parsing an inert XML document.
    const chunks = [];
    let cursor = 0, pos;
    while ((pos = text.indexOf('<?',cursor)) !== -1) {
      chunks.push(text.slice(cursor,pos));
      const end = text.indexOf('?>',pos+2);
      if (end < 0) invalid();
      cursor = end+2;
    }
    chunks.push(text.slice(cursor));
    text = chunks.join('').replace(/<!DOCTYPE\s+svg\b[^>[\]]*>/gi,'');
    if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw new Error('请导出不含自定义 XML 实体的普通 SVG 文件。');
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    const root = doc.documentElement;
    if (root.localName !== 'svg' || doc.getElementsByTagName('parsererror').length)
      throw new Error('未识别到有效的 SVG，请检查文件内容。');
    const ids = new Map(), warnings = new Set(), paths = [], active = new Set();
    const budget = {ops:300000, nodes:50000, points:1200000, chars:32*1024*1024};
    for (const e of doc.querySelectorAll('[id]')) ids.set(e.getAttribute('id'), e);
    function visit(el, m, size, depth, use = null) {
      if (depth > 80 || --budget.nodes < 0) tooLarge();
      const type = el.localName;
      if (type === 'text' || type === 'image' || type === 'foreignObject') {
        warnings.add('已跳过文字或位图，请先将它们转换为路径。'); return;
      }
      if (type === 'style') { warnings.add('未应用样式表，只读取几何轮廓。'); return; }
      const geometry = Object.hasOwn(labels,type);
      if (!geometry && !['svg','g','a','use'].includes(type) && !(type === 'symbol' && use)) return;
      const attr = key => el.getAttribute(key);
      // A short list of <use> elements can recursively expand into many
      // copies of a complex shape. Bound that work independently of file size.
      for (const a of el.attributes) budget.chars -= a.value.length;
      if (budget.chars < 0) tooLarge();
      const style = attr('style') || '';
      if (attr('display') === 'none' || attr('visibility') === 'hidden' ||
          /^\s*0+(?:\.0*)?%?\s*$/.test(attr('opacity') || '') ||
          /(?:^|;)\s*(?:display\s*:\s*none\b|visibility\s*:\s*hidden\b|opacity\s*:\s*0+(?:\.0*)?%?\s*(?:;|$))/i.test(style)) return;
      if (attr('mask') || attr('clip-path')) warnings.add('已读取裁剪或蒙版前的几何轮廓。');
      if (/(?:^|;)\s*transform\s*:/i.test(style)) warnings.add('未应用 CSS 变换，请将变换写入 SVG transform 属性。');
      if (attr('transform')) m = transform(m,attr('transform'));
      if (type === 'svg' || type === 'symbol') [m,size] = viewport(el,m,size,use);
      const X = key => lengthValue(attr(key),size[0]), Y = key => lengthValue(attr(key),size[1]);
      if (type === 'use') {
        const ref = attr('href') || attr('xlink:href') || '';
        const target = ref.startsWith('#') && ids.get(ref.slice(1));
        if (!target || active.has(target)) { warnings.add('已跳过外部、缺失或循环的路径引用。'); return; }
        active.add(target);
        visit(target,m.translate(X('x'),Y('y')),size,depth+1,el);
        active.delete(target);
        return;
      }
      if (!geometry) {
        for (const child of el.children) visit(child,m,size,depth+1);
        return;
      }
      let data = '', circle = null;
      if (type === 'path') data = attr('d') || '';
      if (type === 'line') data = 'M'+[X('x1'),Y('y1'),X('x2'),Y('y2')].join(' ');
      if (type === 'polygon' || type === 'polyline') {
        const points = attr('points') || '';
        if (!points.trim()) return;
        if (/[a-df-z]/i.test(points)) invalid();
        data = 'M'+points+(type === 'polygon' ? 'Z' : '');
      }
      const auto = key => !attr(key) || attr(key) === 'auto';
      if (type === 'rect') {
        const x = X('x'), y = Y('y'), w = X('width'), h = Y('height');
        if (w<=0 || h<=0) return;
        const rx = Math.min(w/2,auto('rx') ? Y('ry') : X('rx'));
        const ry = Math.min(h/2,auto('ry') ? X('rx') : Y('ry'));
        if (rx < 0 || ry < 0) invalid();
        const a = 'a'+rx+' '+ry+' 0 0 1 ';
        data = 'M'+(x+rx)+' '+y+'h'+(w-2*rx)+a+rx+' '+ry+'v'+(h-2*ry)+a+(-rx)+' '+ry+
          'h'+(2*rx-w)+a+(-rx)+' '+(-ry)+'v'+(2*ry-h)+a+rx+' '+(-ry)+'Z';
      }
      if (type === 'ellipse' || type === 'circle') {
        const x = X('cx'), y = Y('cy'), r = lengthValue(attr('r'), Math.hypot(...size)/Math.SQRT2);
        const rx = type === 'circle' ? r : auto('rx') ? Y('ry') : X('rx');
        const ry = type === 'circle' ? r : auto('ry') ? X('rx') : Y('ry');
        if (rx<=0 || ry<=0) return;
        const u = vector(m,rx,0), v = vector(m,0,ry), radius = Math.hypot(...u);
        if (radius && Math.abs(radius-Math.hypot(...v)) < 1e-12*radius &&
            Math.abs(u[0]*v[0]+u[1]*v[1]) < 1e-12*radius**2) {
          circle = {length:check(TAU*radius), closed:true, circle:[point(m,x,y),u,v]};
        } else {
          const a = 'a'+rx+' '+ry+' 0 0 1 ';
          data = 'M'+(x+rx)+' '+y+a+(-2*rx)+' 0'+a+(2*rx)+' 0Z';
        }
      }
      const initial = paths.length;
      const name = (use?.getAttribute('id') || attr('id') || '').trim().slice(0,72) ||
        labels[type]+' '+(initial+1);
      if (circle) paths.push({name,...circle});
      else pathData(data,m,(first,segments) => {
        const p = flatten(first,segments,budget);
        if (p) paths.push({name,...p});
      },budget);
      if (paths.length > 4096) tooLarge();
      if (paths.length > initial+1)
        for (let i=initial;i<paths.length;i++) paths[i].name += ' · '+(i-initial+1);
    }
    visit(root,new DOMMatrix(),null,0);
    if (!paths.length) throw new Error('SVG 中没有可用轮廓，请先把图形、文字或位图转换为路径。');
    paths.sort((a,b) => b.length-a.length);
    return {paths,warnings:[...warnings]};
  }

  function sample(path,n) {
    if (!Number.isSafeInteger(n) || n < 1 || n > 4194304) throw new Error('采样数超出范围。');
    const x = new Float64Array(n), y = new Float64Array(n);
    if (path.circle) {
      for (let i=0;i<n;i++) [x[i],y[i]] = onEllipse(...path.circle,TAU*i/n);
      return {x,y};
    }
    const {xs,ys,ss,length,closed} = path;
    let k = 1;
    for (let i=0; i<n; i++) {
      // An open path retraces itself, without an artificial closing line.
      if (!closed && i*2 > n) { x[i] = x[n-i]; y[i] = y[n-i]; continue; }
      const dist = length * (closed ? i/n : 2*i/n);
      while (k < ss.length-1 && ss[k] < dist) k++;
      const t = (dist-ss[k-1])/(ss[k]-ss[k-1]);
      x[i] = xs[k-1] + t*(xs[k]-xs[k-1]);
      y[i] = ys[k-1] + t*(ys[k]-ys[k-1]);
    }
    return {x,y};
  }
  window.Contour = Object.freeze({parse,sample});
})();
