(() => {
  'use strict';

  // Physical data in mm. These nominal exterior dimensions and packed fit
  // results are already present in the public demonstration and comparison.
  const cabinets = [
    { id:'compact', name:'Компактный', width:900, depth:760, height:1780, packedWidth:860, packedHeight:1974, fits:true },
    { id:'medium', name:'Средний', width:1050, depth:920, height:1830, packedWidth:1020, packedHeight:2024, fits:false },
    { id:'large', name:'Большой', width:1240, depth:920, height:1970, packedWidth:1020, packedHeight:2164, fits:false },
  ];
  const WIDTH = 300, HEIGHT = 270;
  const MAX_HEIGHT = Math.max(...cabinets.map(c => c.height));
  // One fixed millimetre-to-pixel scale and one camera center for all cabinets.
  const SCALE = .094;
  const origin = [WIDTH / 2, HEIGHT / 2];
  const ns = 'http://www.w3.org/2000/svg';
  const svg = (tag, attrs = {}) => {
    const element = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
    return element;
  };
  const options = document.querySelectorAll('[data-yaw]');
  const yaw = document.getElementById('yaw');
  const tilt = document.getElementById('tilt');
  const cards = document.getElementById('cards');
  const frontZ = 0.8;

  // Geometry is generated from the dimensions, not from downloaded models.
  // Face indices trace each outward surface; depth sorting applies back to front.
  function geometry({width:w, depth:d, height:h}) {
    const x = w / 2, z = d / 2;
    const verts = [[-x,0,z],[x,0,z],[x,h,z],[-x,h,z],[-x,0,-z],[x,0,-z],[x,h,-z],[-x,h,-z]];
    const shape = (points, fill, name) => ({points, fill, name});
    const face = (indices, fill, name) => shape(indices.map(i => verts[i]),fill,name);
    const front = (l, b, r, t, fill, name) =>
      shape([[l,b,z+frontZ],[r,b,z+frontZ],[r,t,z+frontZ],[l,t,z+frontZ]],fill,name);
    return [
      face([0,1,2,3],'#5f9ca6','front'),
      face([1,5,6,2],'#367487','right'),
      face([5,4,7,6],'#4b838c','rear'),
      face([4,0,3,7],'#468695','left'),
      face([3,2,6,7],'#a8cacf','roof'),
      face([4,5,1,0],'#355761','base'),
      front(-x*.72,h*.30,x*.36,h*.90,'#234855','illustrative-window'),
      front(x*.48,h*.49,x*.80,h*.65,'#d9eee8','illustrative-screen'),
      front(-x*.65,h*.12,x*.50,h*.23,'#203945','illustrative-slot'),
    ];
  }
  function createCard(c) {
    const card = document.createElement('article');
    card.dataset.cabinet = c.id;
    const heading = document.createElement('h2');heading.textContent = c.name;
    const drawing = svg('svg',{viewBox:`0 0 ${WIDTH} ${HEIGHT}`,role:'img','aria-label':
      `${c.name}: ${c.height} × ${c.width} × ${c.depth} мм`});
    const dims = document.createElement('p');
    dims.textContent = `${c.height} × ${c.width} × ${c.depth} мм (В × Ш × Г)`;
    const packed = document.createElement('p');
    packed.className = c.fits ? 'yes' : 'no';
    packed.textContent = `${c.fits ? 'Проходит' : 'Не проходит'}: ${c.packedWidth} × ${c.packedHeight} мм с упаковкой`;
    card.append(heading,drawing,dims,packed);
    cards.append(card);
    return {drawing, faces:geometry(c), w:c.width, d:c.depth};
  }
  const views = cabinets.map(createCard);
  function draw() {
    const a = yaw.valueAsNumber * Math.PI / 180;
    const t = tilt.valueAsNumber * Math.PI / 180;
    const ca = Math.cos(a), sa = Math.sin(a), ct = Math.cos(t), st = Math.sin(t);
    // After rotation about Y, pitch about X. Orthographic projection preserves
    // relative dimensions; the same view transforms every object.
    function project([x,y,z]) {
      const u = ca*x-sa*z;
      const v = sa*x+ca*z;
      return [origin[0]+SCALE*u, origin[1]-SCALE*((y-MAX_HEIGHT/2)*ct-v*st), (y-MAX_HEIGHT/2)*st+v*ct];
    }
    for (const {drawing,faces,w,d} of views) {
      const polygon = (pts,fill,stroke,name) => svg('polygon',{
        points:pts.map(([x,y])=>`${x.toFixed(2)},${y.toFixed(2)}`).join(' '),
        fill,stroke,'stroke-width':.85,'stroke-linejoin':'round','data-surface':name,
      });
      const floor = [[-w/2-90,-10,-d/2-70],[w/2+90,-10,-d/2-70],[w/2+90,-10,d/2+70],[-w/2-90,-10,d/2+70]];
      const elements = [polygon(floor.map(project),'#e0edeb','#c3d5d3','ground')];
      const surfaces = faces.map(f => {
        const points=f.points.map(project);
        const [p,q,r]=points;
        const signed=(q[0]-p[0])*(r[1]-p[1])-(r[0]-p[0])*(q[1]-p[1]);
        return {points,fill:f.fill,name:f.name,visible:signed<-.1,depth:points.reduce((sum,p)=>sum+p[2],0)/points.length};
      }).filter(f=>f.visible).sort((l,r)=>l.depth-r.depth);
      const isDetail = f => f.name.startsWith('illustrative-');
      for (const f of surfaces.filter(f => !isDetail(f))) {
        elements.push(polygon(f.points,f.fill,'#255060',f.name));
        if (f.name === 'front') {
          for (const detail of surfaces.filter(isDetail)) {
            elements.push(polygon(detail.points,detail.fill,'#255060',detail.name));
          }
        }
      }
      drawing.replaceChildren(...elements);
    }
    document.getElementById('yaw-value').value = yaw.value;
    document.getElementById('tilt-value').value = tilt.value;
    for (const option of options) option.setAttribute('aria-pressed', String(option.dataset.yaw === yaw.value && option.dataset.tilt === tilt.value));
  }
  for (const option of options) option.addEventListener('click',()=>{
    yaw.value=option.dataset.yaw;tilt.value=option.dataset.tilt;draw();
  });
  yaw.addEventListener('input',draw);tilt.addEventListener('input',draw);
  draw();
  document.getElementById('interactive').hidden=false;
})();
