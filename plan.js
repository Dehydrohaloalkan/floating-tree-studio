import {tr,fmt,us,language} from './units.js';
import {clampPoint,getBaseRadius} from './model.js';

const SVG = 'http://www.w3.org/2000/svg';
const number = value => Number(Number(value).toFixed(3));
const ru = fmt;
const itemNumber = id => String(id).padStart(2, '0');
const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'
})[char]);

// Place the number beside its hole, including when neighboring holes are close.
function labels(points, fontSize, gap, radius) {
  const placed = [];
  return points.map((point, index) => {
    const text = itemNumber(point.id);
    const width = text.length * fontSize * .64;
    const directions = [[1,-.8], [1,.95], [-1,-.8], [-1,.95], [0,-1.6], [0,1.6], [1,0], [-1,0]];
    const candidates = directions.map(([dx,dy]) => {
      const x = point.x + dx * (gap + width / 2);
      const y = point.y + dy * (gap + fontSize / 2);
      const box = {x, y, w: width + fontSize * .3, h: fontSize * 1.2};
      const furthestCorner = Math.hypot(Math.abs(x)+box.w/2,Math.abs(y)+box.h/2);
      let cost = Math.max(0,furthestCorner-radius)*fontSize*100;
      for (const prev of placed) {
        const overlapX = (prev.w + box.w) / 2 - Math.abs(prev.x - x);
        const overlapY = (prev.h + box.h) / 2 - Math.abs(prev.y - y);
        if (overlapX > 0 && overlapY > 0) cost += overlapX * overlapY;
      }
      points.forEach((p, i) => {
        if (i !== index && Math.abs(p.x-x) < box.w/2 + gap && Math.abs(p.y-y) < box.h/2 + gap) cost += fontSize * fontSize * 2;
      });
      return {box, cost};
    });
    const best = candidates.reduce((a,b) => a.cost <= b.cost ? a : b);
    placed.push(best.box);
    return {dx: number(best.box.x-point.x), dy: number(best.box.y-point.y)};
  });
}

function gridMarkup(halfWidth,halfDepth,spacing) {
  const segments = [];
  for (let x=spacing; x<halfWidth; x+=spacing) {
    for (const sign of [-1,1]) segments.push('M'+number(sign*x)+' '+(-halfDepth)+'V'+halfDepth);
  }
  for (let y=spacing; y<halfDepth; y+=spacing) {
    for (const sign of [-1,1]) segments.push('M'+(-halfWidth)+' '+number(sign*y)+'H'+halfWidth);
  }
  return '<path d="'+segments.join(' ')+'" stroke="#89bfb3" opacity=".16" fill="none"/>';
}

export function renderPlan(host, items, types, settings, selected, onSelect, onMove) {
  const canMove = typeof onMove === 'function';
  const {boardWidth,boardDepth} = settings;
  const longest = Math.max(boardWidth,boardDepth);
  const scale = 460/longest;
  const halfWidth = number(boardWidth*scale/2), halfDepth = number(boardDepth*scale/2);
  const gridStep = [1,2,5,10,20,50,100,200].find(cm=>longest/cm<=12) || 500;
  const points = items.map(item => ({id: item.id, x: item.x*scale, y: item.z*scale}));
  const radius = number(getBaseRadius(settings)*scale);
  const positions = labels(points,11,4.2,radius);
  const focusId = host.contains(document.activeElement) ? document.activeElement.dataset.pin : null;
  let live = host.querySelector('[data-plan-live]');
  if (!live) {
    live = document.createElement('div');
    live.dataset.planLive = '';
    live.setAttribute('aria-live','polite');
    live.style.cssText = 'position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden;white-space:nowrap';
  }
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', [-(halfWidth+46),-(halfDepth+44),2*halfWidth+92,2*halfDepth+92].join(' '));
  svg.setAttribute('role','group');
  svg.setAttribute('aria-label',tr('Круг радиусом ')+ru(getBaseRadius(settings))+tr(' см в центре основания. Вид сверху, ось X направлена вправо, ось Z к переднему краю.'));
  svg.style.cssText = 'width:100%;height:100%;display:block;overflow:hidden';
  const pins = points.map((point,i) => {
    const item = items[i], type = types[item.type], offset = positions[i];
    const active = String(item.id) === String(selected);
    const label = tr('Отверстие ')+itemNumber(item.id)+', '+type.name+', X '+ru(item.x)+', Z '+ru(item.z)+tr(' см. Выбор — Enter.')+
      (canMove ? tr(' Стрелки — перемещение.') : '');
    return '<g data-pin="'+escape(item.id)+'" tabindex="0" role="button" aria-pressed="'+active+'" aria-label="'+escape(label)+'" transform="translate('+number(point.x)+' '+number(point.y)+')"'+(active?' class="active"':'')+'>'+
      '<title>'+escape(label)+'</title><circle r="11" fill="transparent"/>'+
      '<circle class="halo" r="10" fill="none" stroke="#9affd7" stroke-width="1.5" opacity="'+(active?1:0)+'"/>'+
      '<circle r="4.5" fill="'+escape(type.color)+'" stroke="'+(active?'#aaffdb':'#e4efec')+'" stroke-width="1.25"/>'+
      '<text x="'+offset.dx+'" y="'+number(offset.dy+4)+'" text-anchor="middle" font-size="11" font-weight="600" stroke="#122b29" stroke-width="2.4" paint-order="stroke" fill="'+(active?'#afffd8':'#e1ede9')+'">'+escape(itemNumber(item.id))+'</text></g>';
  });
  // Draw the active handle last to keep it reachable at a shared coordinate.
  const activeIndex = items.findIndex(item=>String(item.id)===String(selected));
  if (activeIndex>=0) pins.push(pins.splice(activeIndex,1)[0]);
  svg.innerHTML = '<style>[data-pin]{'+(canMove?'cursor:grab;touch-action:none':'cursor:pointer;touch-action:manipulation')+
    ';-webkit-user-select:none;user-select:none;outline:none}[data-pin].moving{cursor:grabbing}[data-pin]:focus-visible .halo,[data-pin]:hover .halo{opacity:1}</style>'+
    '<g font-family="ui-monospace, monospace"><rect x="'+(-halfWidth)+'" y="'+(-halfDepth)+'" width="'+2*halfWidth+'" height="'+2*halfDepth+'" fill="none" stroke="#75988a" stroke-width="1" stroke-dasharray="5 4"/>'+
    '<circle data-base-outline="" r="'+radius+'" fill="#23463c" fill-opacity=".52" stroke="#a8d5bc" stroke-width="1.65"/>'+
    (settings.grid!==false ? gridMarkup(halfWidth,halfDepth,gridStep*scale) : '')+
    '<path d="M'+(-halfWidth)+' 0H'+(halfWidth+12)+' M0 '+(-halfDepth)+'V'+(halfDepth+12)+'" stroke="#87b1a4" stroke-dasharray="3 6" opacity=".65"/>'+
    '<g fill="#b4d1c8" font-size="12"><text x="'+(halfWidth+15)+'" y="4">+X</text><text text-anchor="middle" y="'+(halfDepth+31)+tr('">+Z · ПЕРЕД</text>')+
    '<text text-anchor="middle" y="'+(-halfDepth-30)+'">X · '+ru(boardWidth)+tr(' см</text>')+
    '<text text-anchor="middle" y="'+(-halfDepth-11)+tr('" fill="#d0f4dc">Основа · R ')+ru(getBaseRadius(settings))+tr(' см</text>')+
    '<text text-anchor="middle" transform="translate('+(-halfWidth-17)+' 0) rotate(-90)">Z · '+ru(boardDepth)+tr(' см</text></g>')+
    '<path d="M-4 -4L4 4 M-4 4L4 -4" stroke="#b5cec2"/>'+pins.join('')+'</g>';
  host.replaceChildren(svg, live);
  if (focusId) [...svg.querySelectorAll('[data-pin]')].find(pin=>pin.dataset.pin===focusId)?.focus({preventScroll:true});

  function findPin(event) {
    const pin = event.target.closest('[data-pin]');
    const item = pin && items.find(it=>String(it.id)===pin.dataset.pin);
    return item ? {pin,item} : null;
  }
  function inBoard(event) {
    const p = svg.createSVGPoint();
    p.x = event.clientX; p.y = event.clientY;
    const local = p.matrixTransform(svg.getScreenCTM().inverse());
    return {x: local.x / scale, z: local.y / scale};
  }
  function commit(item, pos) {
    live.textContent = tr('Отверстие ')+itemNumber(item.id)+'. X '+ru(pos.x)+tr(' см, Z ')+ru(pos.z)+tr(' см.');
    onMove(item.id, pos.x, pos.z);
  }
  let drag;
  svg.addEventListener('pointerdown', event => {
    if (event.button!==0 || !event.isPrimary || drag) return;
    const target = findPin(event);
    if (!target) return;
    event.preventDefault();
    const p = inBoard(event);
    drag = {...target, pointer:event.pointerId, offsetX:target.item.x-p.x, offsetZ:target.item.z-p.z,
      startX:event.clientX, startY:event.clientY, pos:null};
    target.pin.focus({preventScroll:true});
    svg.setPointerCapture(event.pointerId);
  });
  function preview(event) {
    if (!drag || drag.pointer!==event.pointerId) return;
    if (!drag.pos && Math.hypot(event.clientX-drag.startX,event.clientY-drag.startY)<3) return;
    if (!canMove) {drag.moved=true;return;}
    const p = inBoard(event);
    drag.pos = clampPoint(p.x+drag.offsetX,p.z+drag.offsetZ,settings);
    drag.pin.setAttribute('transform','translate('+number(drag.pos.x*scale)+' '+number(drag.pos.z*scale)+')');
    drag.pin.classList.add('moving');
  }
  svg.addEventListener('pointermove', preview);
  svg.addEventListener('pointerup', event => {
    if (!drag || drag.pointer!==event.pointerId) return;
    preview(event);
    const {pin, item, pos, moved} = drag;
    drag=null;
    pin.classList.remove('moving');
    svg.releasePointerCapture(event.pointerId);
    if (pos) commit(item,pos);
    else if (!moved) onSelect(item.id);
  });
  svg.addEventListener('lostpointercapture', () => {
    if (!drag) return;
    drag.pin.setAttribute('transform','translate('+number(drag.item.x*scale)+' '+number(drag.item.z*scale)+')');
    drag.pin.classList.remove('moving');
    drag=null;
  });
  svg.addEventListener('click', event => {
    // Synthesized clicks from assistive technology have no pointerdown.
    if (event.detail===0) {
      const target=findPin(event);
      if (target) onSelect(target.item.id);
    }
  });
  svg.addEventListener('keydown', event => {
    const target = findPin(event);
    if (!target) return;
    const {item} = target;
    if (event.key==='Enter' || event.key===' ') {
      event.preventDefault();
      if (event.key==='Enter' && !event.repeat) onSelect(item.id);
      return;
    }
    if (!canMove) return;
    const delta = {ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[event.key];
    if (!delta) return;
    event.preventDefault();
    const step = event.shiftKey ? .1 : 1;
    commit(item,clampPoint(item.x + delta[0]*step,item.z + delta[1]*step,settings));
  });
  svg.addEventListener('keyup', event => {
    if (event.key!==' ') return;
    const target = findPin(event);
    if (target) onSelect(target.item.id);
  });
}

function printBoard(items, settings) {
  const hw = settings.boardWidth*5, hd = settings.boardDepth*5;
  const points = items.map(item=>({id:item.id,x:item.x*10,y:item.z*10}));
  const radius = getBaseRadius(settings)*10;
  const layout = labels(points,3.3,2.2,radius);
  const holes = points.map((p,i)=>
    '<g transform="translate('+number(p.x)+' '+number(p.y)+')"><path d="M-2 0H2 M0 -2V2" fill="none" stroke="#111" stroke-width=".28"/>'+
    '<circle r=".36" fill="#111"/><text x="'+layout[i].dx+'" y="'+number(layout[i].dy+1.12)+'" fill="#111" font-size="3.3" text-anchor="middle" stroke="white" stroke-width=".6" paint-order="stroke">'+escape(itemNumber(p.id))+'</text></g>');
  return '<g font-family="Arial,sans-serif"><rect x="'+(-hw)+'" y="'+(-hd)+'" width="'+2*hw+'" height="'+2*hd+'" stroke="#777" stroke-width=".24" stroke-dasharray="2.5 2" fill="none"/>'+
    '<circle r="'+radius+'" stroke="#222" stroke-width=".4" fill="none"/>'+
    '<path d="M-'+hw+' 0H'+hw+' M0 -'+hd+'V'+hd+'" stroke="#aaa" stroke-width=".2" stroke-dasharray="4 2 1 2"/>'+
    '<circle r="3" fill="none" stroke="#888" stroke-width=".25"/>'+
    '<g font-size="3.2" fill="#444"><text x="'+(hw-2)+'" y="-3" text-anchor="end">+X</text><text x="3" y="'+(hd-3)+tr('">+Z · перед</text></g>')+
    holes.join('')+'</g>';
}

function gauge(x, y) {
  return '<g transform="translate('+x+' '+y+')" fill="#111" font-family="Arial,sans-serif"><path transform="scale('+(us?1.016:1)+' 1)" d="M0 0H100 M0 -2.3V2.3 M50 -1.5V1.5 M100 -2.3V2.3" stroke="#111" stroke-width=".28"/>'+
    tr('<text x="50" y="-2.5" text-anchor="middle" font-size="3">Контроль · 100 мм</text></g>');
}

function download(name, type, content) {
  const url = URL.createObjectURL(new Blob([content],{type}));
  const a = document.createElement('a');
  a.href=url; a.download=name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}

function planSvg(items, settings) {
  const width=settings.boardWidth*10, height=settings.boardDepth*10;
  const title=tr('Круг R ')+ru(getBaseRadius(settings))+tr(' см · основание ')+ru(settings.boardWidth)+' × '+ru(settings.boardDepth)+tr(' см');
  // The outer SVG is the physical foam sheet. Put the legend inside its boundary.
  const svg = '<svg xmlns="'+SVG+'" width="'+width+'mm" height="'+height+'mm" viewBox="0 0 '+width+' '+height+'">'+
    '<title>'+title+tr('</title><desc>Вид сверху. Наклеить на верхнюю сторону. Центр (0, 0), +X вправо, +Z к переднему краю. Крестики — центры сверления.</desc>')+
    '<rect width="100%" height="100%" fill="white"/>'+
    '<g font-family="Arial,sans-serif" fill="#333"><text x="4" y="7" font-size="3.8">'+title+'</text>'+
    tr('<text x="4" y="12" font-size="2.8">Вид сверху · окружность — линия выреза · пунктир — габариты основания · крестики — центры отверстий</text></g>')+
    gauge(4,height-4)+
    '<g transform="translate('+width/2+' '+height/2+')">'+printBoard(items,settings)+'</g></svg>';
  return svg;
}

function lengths(items, allowance) {
  const free = items.reduce((sum,item)=>sum+item.drop,0);
  const reserve = items.length*allowance;
  return {free, reserve, total:free+reserve};
}

function sharedHoles(items) {
  const same = new Map();
  for (const item of items) {
    const key = [number(item.x), number(item.z)].join('|');
    if (!same.has(key)) same.set(key,[]);
    same.get(key).push(itemNumber(item.id));
  }
  return [...same.values()].filter(ids=>ids.length>1);
}

function listCsv(items, types, settings) {
  const allowance = Number(settings.allowance) || 0;
  const rows = [['№',tr('Украшение'),tr('X вправо от центра, см'),tr('Z к переднему краю от центра, см'),tr('От низа плиты до ушка, см'),tr('Ширина, см'),tr('Высота с ушком, см'),tr('Запас на крепление, см'),tr('Отрезок лески с запасом, см')]];
  for (const item of items) rows.push([item.id,types[item.type].name.replace(/^(?=[=+@\-\t\r])/, "'"),ru(item.x),ru(item.z),ru(item.drop),ru(item.width),ru(item.height),ru(allowance),ru(item.drop+allowance)]);
  const totals = lengths(items,allowance);
  rows.push(['',tr('Итого, см'),'','',ru(totals.free),'','',ru(totals.reserve),ru(totals.total)]);
  const content = rows.map(row=>row.map(field=>'"'+String(field).replaceAll('"','""')+'"').join(language==='en'?',':';')).join('\r\n');
  return '\uFEFF'+content+'\r\n';
}

export async function downloadKit(items,types,settings,issues=[],photos=null) {
  // Take one snapshot so that all three files describe exactly the same layout.
  const snapshot = items.map(item=>({...item}));
  const config = {...settings,baseRadius:getBaseRadius(settings),ceilingGap:settings.ceilingGap ?? 0};
  const points = snapshot.map(item=>({id:item.id,x:item.x*10,y:item.z*10}));
  const {assemblyPdf} = await import('./kit-pdf.js');
  const [pdf, {zipSync,strToU8}] = await Promise.all([
    assemblyPdf(snapshot,types,config,labels(points,3.3,2.2,config.baseRadius*10),lengths(snapshot,Number(config.allowance)||0),sharedHoles(snapshot),issues,photos),
    import('./vendor/fflate-0.8.3.js')
  ]);
  const zip = zipSync({
    [tr('01_Шаблон_A4_и_монтаж.pdf')]:[pdf,{level:0}],
    [tr('02_Шаблон_1к1.svg')]:strToU8(planSvg(snapshot,config)),
    [tr('03_Ведомость_подвесов.csv')]:strToU8(listCsv(snapshot,types,config))
  },{level:6});
  const styleName=config.layoutStyle==='scatter'?tr('Россыпь'):tr('Кольца');
  download((issues.length?tr('Черновик_'):'')+tr('Парящая_ёлка_')+styleName+'_'+fmt(config.boardWidth)+'x'+fmt(config.boardDepth)+tr('см_R')+fmt(config.baseRadius)+tr('см_')+snapshot.length+tr('шт.zip'),'application/zip',zip);
}
