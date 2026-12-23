import {tr,fmt,total,us} from './units.js';
import './vendor/jspdf-4.2.1.min.js';
import {assetUrl} from './asset-url.js';

const units = fmt;
const offset=us?18:0;
const idText = id=>String(id).padStart(2,'0');
// The trim rectangle has a 5 mm overlap and fits inside A4 printer margins.
const tileWidth=188, tileHeight=236-offset, trimX=11, trimY=27;

async function asset(path) {
  const response = await fetch(assetUrl(path));
  if (!response.ok) throw new Error(tr('Не удалось загрузить файл комплекта: ')+path);
  return new Uint8Array(await response.arrayBuffer());
}

async function fontData() {
  const bytes = await asset('./vendor/LiberationSans-Regular.ttf');
  let binary = '';
  for (let i=0; i<bytes.length; i+=16384) binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return btoa(binary);
}

function text(doc, value, x, y, size, align='left') {
  doc.setFontSize(size);
  doc.text(String(value),x,y,{align});
}

function cross(doc,x,y,r) {
  doc.line(x-r,y,x+r,y);
  doc.line(x,y-r,x,y+r);
}

function boardTile(doc, items, settings, labels, row, col, rows, cols) {
  const hw = settings.boardWidth*5, hd = settings.boardDepth*5;
  const left = (col-cols/2)*tileWidth;
  const top = (row-rows/2)*tileHeight;
  // The two neighbors' 5 mm margins overlap. Each PDF coordinate is in mm.
  const cx = trimX-left, cy = trimY-top;
  doc.setTextColor(18);
  text(doc,tr('Круг R ')+units(settings.baseRadius)+tr(' см · основание ')+units(settings.boardWidth)+' × '+units(settings.boardDepth)+tr(' см'),15,12,14);
  text(doc,tr('Лист ')+(row+1)+'·'+(col+1)+'   /   '+rows+' × '+cols,195,13,11,'right');
  text(doc,tr('Наклеить сверху. Окружность — линия выреза, пунктир — габариты основания.'),15,16.8,8.5);
  text(doc,tr('X вправо, Z к переднему краю. Крестики с номерами — центры отверстий.'),15,20.6,8.5);
  doc.saveGraphicsState();
  doc.rect(trimX-5,trimY-5,tileWidth+10,tileHeight+10,null);
  doc.clip();
  doc.discardPath();
  doc.setDrawColor(115);
  doc.setLineWidth(.24);
  doc.setLineDashPattern([2.5,2],0);
  doc.rect(cx-hw,cy-hd,2*hw,2*hd);
  doc.setLineDashPattern([],0);
  doc.setDrawColor(33);
  doc.setLineWidth(.4);
  doc.circle(cx,cy,settings.baseRadius*10);
  doc.setDrawColor(155);
  doc.setLineWidth(.2);
  doc.setLineDashPattern([4,2,1,2],0);
  doc.line(cx-hw,cy,cx+hw,cy);
  doc.line(cx,cy-hd,cx,cy+hd);
  doc.setLineDashPattern([],0);
  doc.circle(cx,cy,3);
  doc.setTextColor(80);
  text(doc,'+X',cx+hw-2,cy-3,9,'right');
  text(doc,tr('+Z · перед'),cx+3,cy+hd-3,9);
  doc.setDrawColor(18);
  doc.setTextColor(18);
  doc.setLineWidth(.28);
  for (let i=0;i<items.length;i++) {
    const item = items[i];
    const x=cx+10*item.x, y=cy+10*item.z;
    if (x < -5 || x>215 || y<12 || y>279) continue;
    cross(doc,x,y,2);
    doc.setFillColor(20);
    doc.circle(x,y,.36,'F');
    text(doc,idText(item.id),x+labels[i].dx,y+labels[i].dy+1.12,9.35,'center');
  }
  doc.restoreGraphicsState();

  doc.setLineWidth(.17);
  doc.setDrawColor(140);
  doc.setLineDashPattern([2,2],0);
  doc.rect(trimX,trimY,tileWidth,tileHeight);
  doc.setLineDashPattern([],0);
  doc.setDrawColor(50);
  for (const x of [trimX,trimX+tileWidth]) for (const y of [trimY,trimY+tileHeight]) cross(doc,x,y,3);
  doc.setTextColor(30);
  if (row>0) text(doc,tr('Сверху ')+row+'·'+(col+1),78,271-offset,8,'center');
  if (row<rows-1) text(doc,tr('Снизу ')+(row+2)+'·'+(col+1),132,271-offset,8,'center');
  if (col>0) text(doc,tr('Слева ')+(row+1)+'·'+col,15,271-offset,8);
  if (col<cols-1) text(doc,tr('Справа ')+(row+1)+'·'+(col+2),195,271-offset,8,'right');
  text(doc,tr('Печать A4, 100 %. Подрежьте один край стыка по пунктиру и совместите угловые метки листов.'),15,275.5-offset,8.5);
  text(doc,tr('Сверьте контрольный отрезок линейкой. Диаметр сверла подберите под леску и крепление.'),15,280-offset,8.5);
  text(doc,tr('Контроль · 100 мм'),153,286-offset,8.5,'center');
  doc.setLineWidth(.28);
  const gauge=us?101.6:100;
  doc.line(15,285-offset,15+gauge,285-offset);
  for (const x of [15,15+gauge/2,15+gauge]) doc.line(x,283-offset,x,287-offset);
}

function reference(doc,items,photo,aspect=3/4) {
  doc.addPage();
  doc.setTextColor(20);
  text(doc,tr('Украшения по номерам'),14,18,18);
  text(doc,tr('Найдите украшение на фото. Его номер указывает отверстие и строку в монтажной ведомости.'),14,26,10);
  const width=Math.min(182,(244-offset)*aspect), height=width/aspect, left=(210-width)/2, top=32;
  doc.addImage(photo,'JPEG',left,top,width,height);
  doc.setDrawColor(255);
  doc.setTextColor(255);
  doc.setLineWidth(.3);
  for (const item of items) {
    if (!Number.isFinite(item.u)||!Number.isFinite(item.v)) continue;
    const x=left+item.u*width, y=top+item.v*height;
    doc.setFillColor(20,37,34);
    doc.roundedRect(x-3.1,y-2.25,6.2,4.5,.85,.85,'FD');
    text(doc,idText(item.id),x,y+1.06,9.2,'center');
  }
  doc.setTextColor(45);
  text(doc,tr('Украшения без номера в эту ёлку не входят.'),14,283-offset,10);
}

function assembly(doc,items,types,settings,sums,duplicates) {
  const reserve=Number(settings.allowance)||0;
  const upper=items.length ? Math.min(...items.map(item=>item.drop)) : 0;
  const lower=items.length ? Math.max(...items.map(item=>item.drop+item.height)) : 0;
  const sorted=[...items].sort((a,b)=>a.id-b.id);
  const perPage=us?18:20;
  const pages=Math.max(1,Math.ceil(sorted.length/perPage));
  const title=tr('Подвесы (')+items.length+tr(' шт.) · ')+total(sums.free/100)+tr(' м без запаса + ')+total(sums.reserve/100)+tr(' м на крепления = ')+total(sums.total/100)+tr(' м лески для нарезки.');
  const cols = [14,25,89,114,131,148,171,195];
  for (let page=0;page<pages;page++) {
    doc.addPage();
    doc.setTextColor(20);
    text(doc,tr('Монтажная ведомость'),14,18,18);
    text(doc,tr('Лист ')+(page+1)+tr(' из ')+pages+tr(' · основание ')+units(settings.boardWidth)+' × '+units(settings.boardDepth)+tr(' см · радиус круга ')+units(settings.baseRadius)+tr(' см'),14,27,10);
    text(doc,tr('Вид сверху. X вправо, Z к переднему краю. Отсчёт от центра. Ширина и высота украшений указаны в см.'),14,36,10);
    text(doc,tr('Подвес измеряется от нижней стороны плиты до ушка. Запас включает оба конца одной лески.'),14,42,10);
    text(doc,tr('От потолка до основы — ')+units(settings.ceilingGap)+tr(' см. От потолка до верхнего ушка — ')+units(settings.ceilingGap+upper)+tr(' см.'),14,49,10);
    text(doc,tr('Высота ёлки от верхнего ушка до нижнего края украшений — ')+units(lower-upper)+tr(' см.'),14,55,10);
    doc.setFontSize(12);
    const titleLines=doc.splitTextToSize(title,182);
    doc.text(titleLines,14,66);
    let y = 66+titleLines.length*5+5;
    if (duplicates.length) {
      doc.setFontSize(9);
      const note=doc.splitTextToSize(tr('Совпадают центры отверстий: ')+duplicates.map(ids=>'№ '+ids.join(' / ')).join(', ')+'.',182);
      doc.text(note,14,y);
      y+=note.length*4+3;
    }
    doc.setDrawColor(85);
    doc.setLineWidth(.28);
    doc.line(14,y,196,y);
    y+=6;
    const headings = ['№',tr('Украшение'),tr('Ш × В'),tr('X, см'),tr('Z, см'),tr('Подвес, см'),tr('Запас, см'),tr('Отрезок, см')];
    headings.forEach((str,i)=>text(doc,str,cols[i],y,8.5,i<2?'left':'right'));
    y+=2;
    const batch=sorted.slice(page*perPage,(page+1)*perPage);
    for (const item of batch) {
      doc.setDrawColor(180);
      doc.setLineWidth(.15);
      doc.line(14,y,196,y);
      y+=5.6;
      const fields = [idText(item.id),types[item.type].name,units(item.width)+' × '+units(item.height),
        units(item.x),units(item.z),units(item.drop),units(reserve),units(item.drop+reserve)];
      fields.forEach((str,i)=>text(doc,str,cols[i],y,9,i<2?'left':'right'));
      y+=2.4;
    }
  }
}

export async function assemblyPdf(items,types,settings,labels,sums,duplicates,issues=[],photos=null) {
  const [font, photo] = await Promise.all([fontData(),photos ? null : asset('./reference.jpg')]);
  const doc = new globalThis.jspdf.jsPDF({orientation:'portrait',unit:'mm',format:us?'letter':'a4',compress:true,putOnlyUsedFonts:true,precision:5});
  doc.addFileToVFS('Assembly.ttf',font);
  doc.addFont('Assembly.ttf','Assembly','normal');
  doc.setFont('Assembly','normal');
  doc.setProperties({title:tr('Парящая ёлка — шаблон и монтаж'),subject:tr('Шаблон A4 1:1, фотография украшений и ведомость подвесов')});
  if(issues.length){
    text(doc,tr('Черновик · проверьте расстановку перед разметкой'),14,18,15);
    doc.setFontSize(10);
    let y=30;
    for(const issue of issues){
      for(const line of doc.splitTextToSize(issue,180)){
        if(y>278-offset){doc.addPage();y=18;}
        doc.text(line,14,y);y+=5;
      }
      y+=2;
    }
    doc.addPage();
  }
  const cols=Math.ceil((settings.boardWidth*10+18)/tileWidth);
  const rows=Math.ceil((settings.boardDepth*10+18)/tileHeight);
  for (let row=0; row<rows; row++) {
    for (let col=0; col<cols; col++) {
      if (row || col) doc.addPage();
      boardTile(doc,items,settings,labels,row,col,rows,cols);
    }
  }
  if (photos) {
    for (const page of photos) reference(doc,page.points,page.image,page.width/page.height);
  } else reference(doc,items,photo);
  assembly(doc,items,types,settings,sums,duplicates);
  return new Uint8Array(doc.output('arraybuffer'));
}
