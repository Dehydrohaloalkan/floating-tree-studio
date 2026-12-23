import {tr} from './units.js';
import {shapes} from './manual-batches.js';
import {initialItems,initialSettings} from './model.js';

const format='podves-project',version=1;
function check(condition,label) {if(!condition)throw new Error(tr('Некорректный файл проекта: ')+label+'.');}
function record(v) {check(v&&typeof v==='object'&&!Array.isArray(v),tr('ожидался объект'));return v;}
function list(v,max=3000) {check(Array.isArray(v)&&v.length<=max,tr('список объектов'));return v;}
function number(v,lo,hi) {check(Number.isFinite(v)&&v>=lo&&v<=hi,tr('число вне допустимых границ'));return v;}
function integer(v,lo=0,hi=Number.MAX_SAFE_INTEGER-1) {check(Number.isSafeInteger(number(v,lo,hi)),tr('целое число'));return v;}
function id(v) {return integer(v,1);}
function text(v,limit=256) {check(typeof v==='string'&&v.length<=limit,tr('текстовое поле'));return v;}
function bool(v) {check(typeof v==='boolean',tr('переключатель'));return v;}
function one(v,choices) {check(choices.includes(v),tr('неизвестное значение'));return v;}
function matches(v,pattern,label) {check(typeof v==='string'&&pattern.test(v),label);return v;}
const color=v=>matches(v,/^#[a-fA-F0-9]{6}$/,tr('цвет'));
const shape=v=>one(v,Object.keys(shapes));
const sourceId=v=>matches(v,/^[pb][1-9]\d{0,14}$/,tr('номер источника'));
const typeId=v=>matches(v,/^(?:photo-|b)[1-9]\d{0,14}$/,tr('вид игрушки'));
const width=v=>number(v,.1,100),height=v=>number(v,.1,150);
const coordinate=v=>number(v,-100,100),drop=v=>number(v,0,1000),fraction=v=>number(v,0,1);
const defaulted=(v,f,fallback)=>v==null?fallback:f(v);
function unique(values,label) {check(values.length===new Set(values).size,label);}
function position(v) {record(v);return {x:coordinate(v.x),z:coordinate(v.z),drop:drop(v.drop)};}
function sizes(v) {
  const values={};
  if(v.manualWidth!=null)values.manualWidth=width(v.manualWidth);
  if(v.manualHeight!=null)values.manualHeight=height(v.manualHeight);
  return values;
}
function mark(v,manual) {
  record(v);
  const m={id:id(v.id),name:text(v.name),excluded:defaulted(v.excluded,bool,false),...sizes(v)};
  if(manual)return m;
  return {...m,x:fraction(v.x),y:fraction(v.y),width:number(v.width,.00001,1),height:number(v.height,.00001,1),
    color:color(v.color),shape:shape(v.shape),duplicateOf:defaulted(v.duplicateOf,id,null)};
}
function photo(v) {
  record(v);
  return {id:matches(v.id,/^p[1-9]\d{0,14}$/,tr('номер фотографии')),name:text(v.name,512),width:integer(v.width,1,4096),height:integer(v.height,1,4096),
    marks:list(v.marks).map(m=>mark(m,false)),status:one(v.status,['new','ready','failed']),reference:defaulted(v.reference,id,null),
    referenceCm:width(v.referenceCm),error:defaulted(v.error,s=>text(s,2048),'')};
}
const finish=v=>defaulted(v,x=>one(x,['satin','mirror','glitter']),'satin');
function batch(v) {
  record(v);
  const marks=list(v.marks,300).map(m=>mark(m,true));
  check(marks.length>0,tr('пустая партия'));
  return {id:matches(v.id,/^b[1-9]\d{0,14}$/,tr('номер партии')),manual:true,name:text(v.name),userName:defaulted(v.userName,text,''),
    shape:shape(v.shape),color:color(v.color),finish:finish(v.finish),width:width(v.width),height:height(v.height),enteredHeight:inputNumber(v.enteredHeight??''),marks};
}
// A user can export their unfinished number input (including an empty or out-of-range value).
function inputNumber(v) {
  if(typeof v==='number') {check(Number.isFinite(v),tr('число в форме'));return v;}
  return matches(v,/^(?:|-?\d{0,12}(?:[.]\d{0,12})?(?:e[+-]?\d{1,3})?)$/i,tr('число в форме'));
}
function batchForm(v) {
  if(!v)return null;
  record(v);
  const form={shape:shape(v.shape),color:color(v.color),finish:finish(v.finish),width:inputNumber(v.width),height:inputNumber(v.height),quantity:inputNumber(v.quantity),name:text(v.name)};
  if(v.id!=null)form.id=sourceId(v.id);
  return form;
}
function settings(v,custom) {
  record(v);
  const fields={boardWidth:x=>number(x,20,200),boardDepth:x=>number(x,20,200),baseRadius:x=>number(x,.1,100),
    ceilingGap:x=>number(x,0,1000),allowance:x=>number(x,0,100),spread:x=>number(x,0,100),treeHeight:x=>number(x,.1,1200),
    layoutSeed:x=>integer(x,0,4294967295),layoutStyle:x=>one(x,['rings','scatter']),lines:bool,grid:bool,flatBottom:bool};
  const out={...initialSettings};
  for(const [key,validate] of Object.entries(fields)){
    if(v[key]!=null)out[key]=validate(v[key]);
    else if(key==='treeHeight'||key==='layoutSeed')delete out[key];
  }
  if(custom){out.customSet=true;out.topId=id(v.topId);}
  return out;
}

function exampleProject(v) {
  if(!v)return null;
  record(v);
  const items=initialItems(),rows=list(v.items,100);
  check(rows.length===items.length,tr('состав встроенного примера'));
  const byId=new Map(rows.map(row=>[id(record(row).id),row]));
  for(const item of items) {
    const row=byId.get(item.id);
    check(row&&row.type===item.type,tr('виды примера'));
    Object.assign(item,position(row),{width:width(row.width),height:height(row.height)});
  }
  return {items,settings:settings(v.settings,false)};
}

function layout(v,raster) {
  if(!v)return null;
  record(v);
  const entries=Object.entries(record(v.types));
  check(entries.length<=3000,tr('слишком много видов игрушек'));
  const types={};
  for(const [key,t] of entries){
    typeId(key);record(t);
    types[key]={name:text(t.name),shape:shape(t.shape),color:color(t.color),finish:one(t.finish,['satin','mirror','glitter']),
      thumb:raster(t.thumb)};
  }
  const items=list(v.items).map(row=>{
    record(row);
    const item={id:id(row.id),type:typeId(row.type),pinned:bool(row.pinned),width:width(row.width),height:height(row.height),...position(row)};
    check(Object.hasOwn(types,item.type),tr('неизвестная модель украшения'));
    if(row.batchId) {
      item.batchId=sourceId(row.batchId);
      check(item.batchId===item.type,tr('экземпляр партии'));
    }else{
      item.photoId=matches(row.photoId,/^p[1-9]\d{0,14}$/,tr('снимок модели'));
      item.u=fraction(row.u);item.v=fraction(row.v);
      check(item.type==='photo-'+item.id,tr('украшение с фотографии'));
    }
    return item;
  });
  const cfg=settings(v.settings,true);
  check(items.length>0&&items.filter(o=>o.pinned).length===1&&items.find(o=>o.pinned).id===cfg.topId,tr('закреплённая верхушка'));
  unique(items.map(o=>o.id),tr('повтор номера в расстановке'));
  return {items,types,settings:cfg,revision:integer(v.revision)};
}

function photoRasterChecks() {
  const pictures=new Map();
  function add(data,expected=null) {
    check(typeof data==='string'&&data.length<=16*1024*1024,tr('размер изображения'));
    const prefix=/^data:image\/(jpeg|png|webp);base64,/.exec(data);
    check(prefix,tr('встроенное растровое изображение'));
    const encoded=data.slice(prefix[0].length);
    check(encoded.length>=12&&encoded.length%4===0&&!/[^A-Za-z0-9+/=]/.test(encoded),tr('данные изображения'));
    const bytes=atob(encoded.slice(0,12));
    check(prefix[1]==='jpeg'?bytes.startsWith('\xff\xd8\xff'):prefix[1]==='png'?bytes.startsWith('\x89PNG\r\n\x1a\n'):bytes.startsWith('RIFF'),tr('тип изображения'));
    if(expected||!pictures.has(data))pictures.set(data,expected);
    return data;
  }
  async function verify(){
    for(const [data,expected] of pictures){
      const img=new Image();
      const ok=await new Promise(resolve=>{img.onload=()=>resolve(true);img.onerror=()=>resolve(false);img.src=data;});
      check(ok&&img.naturalWidth<=4096&&img.naturalHeight<=4096,tr('повреждённое или слишком большое изображение'));
      if(expected)check(img.naturalWidth===expected.width&&img.naturalHeight===expected.height,tr('размеры фотографии'));
    }
  }
  return {add,verify};
}

export async function readProjectFile(file) {
  check(file.size>0&&file.size<=128*1024*1024,tr('размер файла (до 128 МБ)'));
  let raw;
  try {raw=JSON.parse(await file.text());}catch{throw new Error(tr('Не удалось прочитать JSON-файл проекта.'));}
  check(raw?.format===format&&raw.version===version,tr('неизвестный формат или версия'));
  const source=record(raw.draft),pictures=photoRasterChecks();
  const photos=list(source.photos,512).map(photo),batches=list(source.batches??[],2000).map(batch);
  const sources=[...photos,...batches],marks=sources.flatMap(p=>p.marks);
  check(marks.length<=3000,tr('слишком много украшений'));
  unique(sources.map(p=>p.id),tr('повтор номера фотографии или партии'));
  unique(marks.map(m=>m.id),tr('повтор номера игрушки'));
  const images=new Map(),imageRecords=record(raw.images),byId=new Map(marks.map(m=>[m.id,m]));
  check(Object.keys(imageRecords).length===photos.length,tr('количество фотографий'));
  for(const p of photos){
    check(Object.hasOwn(imageRecords,p.id),tr('отсутствующее фото'));
    images.set(p.id,pictures.add(imageRecords[p.id],p));
    if(p.reference)check(p.marks.some(m=>m.id===p.reference),tr('образец масштаба'));
    for(const m of p.marks)if(m.duplicateOf){
      check(byId.has(m.duplicateOf)&&!byId.get(m.duplicateOf).duplicateOf&&!p.marks.some(n=>n.id===m.duplicateOf),tr('связь снимков'));
    }
  }
  const slots={};
  for(const [key,v] of Object.entries(record(source.slots??{}))){
    matches(key,/^[1-9]\d{0,14}$/,tr('номер подвеса'));slots[key]=position(v);
  }
  const draft={photos,batches,slots,step:integer(source.step,1,4),nextId:id(source.nextId),revision:integer(source.revision),
    nextPhoto:defaulted(source.nextPhoto,integer,0),photoId:defaulted(source.photoId,sourceId,null),topId:defaulted(source.topId,id,null),
    activeMark:defaulted(source.activeMark,id,null),batchForm:batchForm(source.batchForm),example:bool(source.example),
    exampleProject:exampleProject(source.exampleProject),layout:layout(source.layout,pictures.add)};
  check(marks.every(m=>m.id<draft.nextId),tr('счётчик украшений'));
  draft.nextPhoto=Math.max(draft.nextPhoto,...photos.map(p=>Number(p.id.slice(1))));
  if(draft.photoId&&!sources.some(s=>s.id===draft.photoId))draft.photoId=sources[0]?.id??null;
  if(draft.batchForm?.id)check(batches.some(b=>b.id===draft.batchForm.id),tr('редактируемая партия'));
  check(draft.step===1||sources.length>0,tr('пустой шаг'));
  const eligible=marks.filter(m=>!m.duplicateOf&&!m.excluded);
  check(draft.step<3||eligible.length>0,tr('набор без включённых игрушек'));
  if(draft.step===4){
    check(draft.layout?.revision===draft.revision&&draft.layout.settings.topId===draft.topId,tr('незавершённая расстановка'));
    check(eligible.length===draft.layout.items.length&&draft.layout.items.every(i=>eligible.some(m=>m.id===i.id)
      &&sources.some(p=>p.id===(i.photoId||i.batchId)&&p.marks.some(m=>m.id===i.id))),tr('состав расстановки'));
  }
  await pictures.verify();
  return {draft,images};
}

export function downloadProjectFile(draft,images,example) {
  const photos=draft.photos.map(({job,...photo})=>photo);
  const snapshot={...draft,photos,exampleProject:example};
  delete snapshot.storageVersion;
  const blob=new Blob([JSON.stringify({format,version,draft:snapshot,images:Object.fromEntries(images)})],{type:'application/json'});
  const url=URL.createObjectURL(blob),link=document.createElement('a');
  link.href=url;link.download=tr('Парящая-ёлка.podves.json');
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
