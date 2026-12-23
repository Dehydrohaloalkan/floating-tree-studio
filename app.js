import {tr,fmt,configure,readLength,shown,writeLength,initLengths,total,language} from './units.js';
import {winter} from './winter.js';
import {types} from './inventory.js';
import {setupWizard} from './photo-wizard.js';
import {assetUrl} from './asset-url.js';
import {measureTree,setTreeGap,heightProfile,setTreeHeight} from './dimensions.js';
import {initialItems,initialSettings,loadProject,saveProject,clampPoint,shuffleTree,layoutIssues,bodyCenterOffset} from './model.js';
import {icons} from './icons.js';
import {createScene} from './scene.js';
import {renderPlan,downloadKit} from './plan.js';

const $=id=>document.getElementById(id);
const pad=n=>String(n).padStart(2,'0');
let items=[],settings={},wizard;
const styleOptions=document.querySelectorAll('input[name="layout-style"]');
function showLayoutStyle(){
  for(const option of styleOptions)option.checked=option.value===settings.layoutStyle;
  $('flat-bottom').checked=settings.layoutStyle==='scatter' && settings.flatBottom;
}
const itemById=new Map(),groups=new Map();
let galleryOrder=[];
const exampleGallery=['glitterIce','pearl','facetedStar','ribbedPearl','mirror','chromeFinial','spiralPearl','ribbedStar','pinkFinial','silverFinial'];
let heightSource=null,radiusSource=null;
let selected=1,mode='scene',timer,previous=null;
let swapping=false,swapFirst=null;
const swapButton=$('swap');
icons();
const sceneHost=$('scene');
const scene=createScene(sceneHost,choosePosition);
const stopSpin=winter(scene);
function picked(){return itemById.get(selected)}
function notify(message){clearTimeout(timer);$('toast').textContent=message;timer=setTimeout(()=>$('toast').textContent='',3400);}
function persist(keepUndo=false,source=null){
  if(source!=='height')heightSource=null;
  if(source!=='radius')radiusSource=null;
  if(!keepUndo){previous=null;$('undo').hidden=true;}
  if(settings.customSet){wizard?.saveLayout();return true;}
  wizard?.saveExample(items,settings);
  const saved=globalThis.PODVES_MANUAL_ONLY || saveProject(items,settings);
  if(!saved)notify(tr('Браузер не смог сохранить изменения на устройстве.'));
  return saved;
}
function select(id){
  if(!itemById.has(Number(id)))return;
  selected=Number(id);
  if(swapFirst!==selected)swapFirst=null;
  refresh();
}
const positionOf=({x,z,drop})=>({x,z,drop});
function captureLayout(){
  return {settings:{...settings},positions:items.map(positionOf)};
}
function finishLayoutChange(before){
  previous=before;
  swapping=false;swapFirst=null;
  const saved=persist(true);
  $('undo').hidden=false;
  refresh();
  return saved;
}
function choosePosition(id){
  if($('editor').hidden)return;
  if(!swapping){select(id);return;}
  const item=itemById.get(Number(id));
  if(!item)return;
  if(item.pinned){notify(tr('Верхушка закреплена. Выберите другое украшение.'));return;}
  if(swapFirst===null || swapFirst===item.id){
    swapFirst=swapFirst===null ? item.id : null;
    select(item.id);
    return;
  }
  const first=itemById.get(swapFirst);
  const before=captureLayout(), firstPosition=positionOf(first);
  Object.assign(first,positionOf(item));
  Object.assign(item,firstPosition);
  if(finishLayoutChange(before))notify(tr('Украшения № ')+pad(first.id)+tr(' и № ')+pad(item.id)+tr(' поменялись местами.'));
}
function setSwapMode(active){
  swapping=active;swapFirst=null;
  refresh();
}
swapButton.onclick=()=>setSwapMode(!swapping);
function showSwapMode(){
  swapButton.setAttribute('aria-pressed',swapping);
  $('view-hint').hidden=swapping;
  const status=$('swap-status');
  const text=!swapping ? '' : swapFirst===null ? tr('Выберите первое украшение') : '№ '+pad(swapFirst)+tr(' выбрано. Укажите второе.');
  if(status.textContent!==text)status.textContent=text;
}
function moveHole(id,x,z){
  selected=id;
  if(picked().pinned){refresh();return;}
  Object.assign(picked(),clampPoint(x,z,settings));
  persist();refresh();
}
const roundCm=n=>Number(n.toFixed(4));
function showControl(id,value,min,max,unit,preferredMaximum=max){
  const number=$(id),slider=$(id+'-slider');
  if(id==='spread'){number.min=min;number.max=max;number.value=value;}
  else configure(number,min,max,roundCm(value));
  number.dataset.lower=min;number.dataset.upper=max;
  slider.min=min;
  const expanded=Math.max(preferredMaximum,Number(slider.dataset.span)||0,value);
  slider.dataset.span=expanded;
  slider.max=Math.min(max,expanded);slider.value=value;
  slider.setAttribute('aria-valuetext',(id==='spread'?value:fmt(value))+' '+unit);
}
function refresh(){
  showSwapMode();
  const item=picked(),group=groups.get(item.type),name=types[item.type].name;
  $('item-id').textContent='№ '+pad(selected);
  $('item-name').textContent=name;
  $('edit-composition').hidden=!settings.customSet;
  $('current-img').src=types[item.type].thumb || assetUrl('./thumbs/'+item.type+'.png');
  for(const key of ['x','z','drop','drop-slider'])$(key).disabled=Boolean(item.pinned);
  $('item-id').textContent+=(item.pinned?tr(' · Верхушка закреплена'):'');
  $('instance').replaceChildren(...group.map((o,i)=>new Option('№ '+pad(o.id)+' · '+(i+1)+tr(' из ')+group.length,o.id,false,o.id===selected)));
  for(const key of ['x','z'])configure($(key),'','',item[key]);
  configure($('drop'),0,1000,item.drop);
  $('drop-slider').setAttribute('aria-valuetext',fmt(item.drop)+tr(' см'));
  const max=Math.max(160,Math.ceil(item.drop/20)*20);
  $('drop-slider').max=max;$('drop-slider').value=item.drop;
  $('drop-slider').style.setProperty('--progress',(item.drop/max*100)+'%');
  $('range-max').textContent=fmt(max)+tr(' см');
  const {gap,maxGap,height}=measureTree(items);
  const ceiling=settings.ceilingGap??0;
  const radiusMax=Math.min(settings.boardWidth,settings.boardDepth)/2;
  showControl('tree-gap',gap+ceiling,ceiling,maxGap+ceiling,tr('см'),ceiling+120);
  showControl('tree-height',height,Math.max(...items.map(o=>o.height)),Math.max(height,1000-gap+Math.min(...items.map(o=>o.height))),tr('см'),180);
  showControl('base-radius',settings.baseRadius,.1,radiusMax,tr('см'));
  showControl('spread',settings.spread,0,100,'%');
  $('spread-help').textContent=settings.layoutStyle==='scatter'?tr('От регулярного шага до свободного разброса по поверхности'):tr('Меняет расстановку на «Россыпь»');
  $('base-radius-help').textContent=tr('До края круга · максимум ')+fmt(radiusMax)+tr(' см');
  $('tier-control').hidden=settings.layoutStyle==='scatter';
  $('cut-info').textContent=tr('Отрезать ')+fmt(item.drop+settings.allowance)+tr(' см с запасом ')+fmt(settings.allowance)+tr(' см.');
  $('count').innerHTML=items.length+tr(' <small>шт.</small>');
  $('height').innerHTML=fmt(Math.max(...items.map(i=>i.drop+i.height)))+tr(' <small>см</small>');
  $('board-size').innerHTML=fmt(settings.boardWidth)+' × '+fmt(settings.boardDepth)+tr(' <small>см</small>');
  showLayoutStyle();
  const meters=items.reduce((sum,o)=>sum+o.drop+settings.allowance,0)/100;
  $('line-total').innerHTML=total(meters)+tr(' <small>м</small>');
  $('lines').checked=settings.lines;
  $('rack').querySelectorAll('[data-type]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.type===item.type));
  const issues=layoutIssues(items,settings);
  $('conflicts').hidden=!issues.length;
  if(issues.length){
    $('conflict-summary').textContent=tr('Проверить подвесы · ')+issues[0];
    const entries=issues.map(message=>{const li=document.createElement('li');li.textContent=message;return li;});
    $('issues').replaceChildren(...entries);
  }
  const active=swapping ? swapFirst : selected;
  scene.update(items,types,settings,active);
  if(mode==='plan')renderPlan($('plan'),items,types,settings,active,choosePosition,swapping ? null : moveHole);
}
function gallery(){
  const filter=$('filter').value;
  const figurines=['bell','heart','gift','pinecone','snowflake'];
  const shown=galleryOrder.filter(key=>filter==='all'||(filter==='figurines'?figurines.includes(types[key].shape):types[key].shape.toLowerCase().includes(filter)));
  $('types-count').textContent=galleryOrder.length+tr(' видов');
  if(settings.customSet){
    $('rack').replaceChildren(...shown.map(key=>{
      const button=document.createElement('button');button.type='button';button.className='card';button.dataset.type=key;
      button.setAttribute('aria-pressed',key===picked().type);button.innerHTML='<span class="card-art"><img alt=""></span><span class="card-copy"></span>';
      button.querySelector('img').src=types[key].thumb;
      const count=document.createElement('span');count.className='type-count';count.textContent='× '+groups.get(key).length;
      button.firstElementChild.append(count);button.lastElementChild.textContent=types[key].name;return button;
    }));
  }else $('rack').innerHTML=shown.map(key=>'<button class="card" data-type="'+key+'" aria-pressed="'+(key===picked().type)+'"><span class="card-art"><img src="'+assetUrl('./thumbs/'+key+'.png')+'" alt=""><span class="type-count">× '+groups.get(key).length+'</span></span><span class="card-copy">'+types[key].name+'</span></button>').join('');
  $('rack').scrollLeft=0;requestAnimationFrame(rackArrows);
}
function rackArrows(){const rack=$('rack');$('prev').disabled=rack.scrollLeft<3;$('next').disabled=rack.scrollLeft+rack.clientWidth>=rack.scrollWidth-3;}
$('rack').onclick=e=>{const key=e.target.closest('[data-type]')?.dataset.type;if(key&&key!==picked().type)select(groups.get(key)[0].id)};
$('filter').onchange=gallery;
$('rack').onscroll=rackArrows;
new ResizeObserver(rackArrows).observe($('rack'));
for(const [id,dir] of [['prev',-1],['next',1]])$(id).onclick=()=>$('rack').scrollBy({left:dir*$('rack').clientWidth*.75,behavior:'smooth'});
$('instance').onchange=e=>select(e.target.value);
function changeDrop(value){
  const target=picked();
  let tier=[target];
  if(settings.layoutStyle==='rings' && $('tier-shift').checked){
    const center=o=>o.drop+bodyCenterOffset(o);
    tier=items.filter(o=>Math.abs(center(o)-center(target))<=.15);
  }
  const delta=Math.max(-Math.min(...tier.map(o=>o.drop)),
    Math.min(value-target.drop,1000-Math.max(...tier.map(o=>o.drop))));
  const tip=items.find(o=>o.pinned);
  const original=tier.map(o=>o.drop);
  function move(fraction){
    tier.forEach((o,i)=>{
      if(o.pinned)return;
      const floor=tip?Math.max(tip.drop+.2,tip.drop+bodyCenterOffset(tip)-bodyCenterOffset(o)+.2):0;
      o.drop=fraction===0 ? original[i] : roundCm(Math.max(floor,original[i]+delta*fraction));
    });
  }
  move(1);
  if(settings.layoutStyle==='rings' && $('tier-shift').checked && layoutIssues(items,settings).length){
    let low=0,high=1;
    for(let i=0;i<14;i++){
      const mid=(low+high)/2;
      move(mid);
      if(layoutIssues(items,settings).length)high=mid;else low=mid;
    }
    move(low);
    notify(tr('Достигнута граница свободного хода яруса.'));
  }
  persist();refresh();
}
$('drop').onchange=e=>{const n=readLength(e.target);Number.isFinite(n)?changeDrop(n):refresh()};
$('drop-slider').oninput=e=>changeDrop(e.target.valueAsNumber);
function bindControl(id,apply){
  const handle=e=>{
    const value=id==='spread'?e.target.valueAsNumber:readLength(e.target);
    if(Number.isFinite(value))apply(value);
    refresh();
  };
  $(id+'-slider').oninput=handle;
  $(id).onchange=handle;
}
bindControl('tree-gap',value=>{
  setTreeGap(items,value-settings.ceilingGap);persist();
});
bindControl('tree-height',value=>{
  heightSource??=heightProfile(items,settings);
  const field=$('tree-height');
  setTreeHeight(items,heightSource,Math.max(Number(field.dataset.lower),Math.min(Number(field.dataset.upper),value)));
  settings.treeHeight=measureTree(items).height;
  persist(false,'height');
});
function scaleBaseRadius(value,positions){
  settings.baseRadius=value;
  items.forEach((o,i)=>Object.assign(o,clampPoint(positions[i].x*value,positions[i].z*value,settings)));
}
bindControl('base-radius',value=>{
  radiusSource??=items.map(o=>({x:o.x/settings.baseRadius,z:o.z/settings.baseRadius}));
  scaleBaseRadius(roundCm(Math.min(Number($('base-radius').dataset.upper),Math.max(.1,value))),radiusSource);
  persist(false,'radius');
});
bindControl('spread',value=>randomize('scatter',{spread:Math.max(0,Math.min(100,Math.round(value)))}));
$('flat-bottom').onchange=e=>randomize('scatter',{flatBottom:e.target.checked});
for(const key of ['x','z'])$(key).onchange=e=>{
  const n=readLength(e.target);
  if(Number.isFinite(n)&&!picked().pinned){
    const point={x:picked().x,z:picked().z,[key]:n};
    Object.assign(picked(),clampPoint(point.x,point.z,settings));persist();
  }
  refresh();
};
$('lines').onchange=e=>{settings.lines=e.target.checked;persist();refresh()};
$('camera').onchange=e=>scene.setView(e.target.value);
$('zoom-in').onclick=()=>scene.zoom(1.2);$('zoom-out').onclick=()=>scene.zoom(1/1.2);
$('reset-camera').onclick=()=>{$('camera').value='perspective';scene.reset();scene.setView('perspective')};
const fullscreenButton=$('fullscreen');
const root=document.documentElement;
let scrollBeforeExpand=0;
function setExpanded(expanded){
  if(root.classList.contains('viewer-expanded')===expanded)return;
  if(expanded)scrollBeforeExpand=window.scrollY;
  root.classList.toggle('viewer-expanded',expanded);
  fullscreenButton.querySelector('span').textContent=expanded?tr('Свернуть'):tr('На весь экран');
  fullscreenButton.querySelector('i').dataset.i=expanded?'collapse':'expand';
  icons(fullscreenButton);
  if(!expanded){
    fullscreenButton.focus({preventScroll:true});
    window.scrollTo(0,scrollBeforeExpand);
  }
}
async function closeExpanded(){
  if(document.fullscreenElement===root){
    try{await document.exitFullscreen();}catch{/* The browser may already be exiting. */}
  }
  setExpanded(false);
}
fullscreenButton.onclick=async()=>{
  if(root.classList.contains('viewer-expanded'))return closeExpanded();
  setExpanded(true);
  if(document.fullscreenEnabled){
    try{await root.requestFullscreen();}catch{/* The expanded viewer also works inside a browser tab. */}
  }
};
document.addEventListener('fullscreenchange',()=>{
  if(!document.fullscreenElement)setExpanded(false);
});
document.addEventListener('keydown',event=>{
  if(event.key!=='Escape' || $('dialog').open)return;
  if(swapping){
    event.preventDefault();
    setSwapMode(false);
  }else if(root.classList.contains('viewer-expanded')){
    event.preventDefault();
    closeExpanded();
  }
});
function tab(next){
  stopSpin();
  mode=next;const plan=next==='plan';
  $('tab-scene').setAttribute('aria-pressed',!plan);$('tab-plan').setAttribute('aria-pressed',plan);
  $('scene').hidden=plan;$('plan').hidden=!plan;
  document.querySelector('.camera-choice').hidden=plan;document.querySelector('.plan-stamp').hidden=!plan;
  $('stage-tools').hidden=plan;$('lines-wrap').hidden=plan;
  $('caption').textContent=plan?tr('Разметка основы'):tr('Объёмный вид');
  $('view-hint').textContent=plan?tr('Тяните отверстие или меняйте координаты'):tr('Тяните для вращения · колесо для масштаба');
  refresh();
}
$('tab-plan').onclick=()=>tab('plan');$('tab-scene').onclick=()=>tab('scene');
const dialog=$('dialog');
function openDialog(title,markup){
  $('dialog-title').textContent=title;$('dialog-body').innerHTML=markup;initLengths($('dialog-body'));icons($('dialog-body'));dialog.showModal();
}
$('close').onclick=()=>dialog.close();
dialog.onclick=e=>{if(e.target===dialog){const box=dialog.getBoundingClientRect();if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)dialog.close()}};
$('photo').onclick=()=>{
  if(settings.customSet){wizard.reviewPhoto(picked().photoId || picked().batchId);return;}
  openDialog(tr('Украшения на фотографии'),tr('<p>Нажмите на номер, чтобы выбрать это украшение в конструкторе.</p><div class="photo-map"><img src="')+assetUrl('./reference.jpg')+tr('" alt="Исходный набор украшений на столе">')+items.map(o=>'<button aria-label="№ '+o.id+' '+types[o.type].name+'" aria-pressed="'+(o.id===selected)+'" data-id="'+o.id+'" style="left:'+o.u*100+'%;top:'+o.v*100+'%">'+o.id+'</button>').join('')+'</div>');
  $('dialog-body').onclick=e=>{if(e.target.dataset.id){select(e.target.dataset.id);dialog.close()}};
};
dialog.onclose=()=>{$('dialog-body').onclick=null};
$('edit-composition').onclick=()=>wizard.reviewPhoto(picked().photoId || picked().batchId,picked().id);
const field=(key,label,value,min,max)=>'<label class="dialog-row">'+label+'<span class="dialog-field"><input name="'+key+'" type="number" required step="0.1" value="'+value+'" min="'+min+'" max="'+max+tr('"><span>см</span></span></label>');
const applyButton=tr('<div class="dialog-actions"><button class="button primary" type="submit">Применить</button></div>');
$('size').onclick=()=>{
  const o=picked();
  const isBall=['ball','ribbedBall'].includes(types[o.type].shape);
  const note=o.sizeClass==='largestRound'
    ? tr('Диаметр крупных шаров по вашему замеру — 8 см. Высота с креплением оценена по фото.')
    : tr('Исходные размеры оценены по фото. Здесь можно ввести замеры этого экземпляра.');
  openDialog(tr('Размеры украшения № ')+pad(o.id),'<form id="size-form"><p>'+note+'</p>'+field('width',isBall?tr('Диаметр шара'):tr('Ширина'),o.width,.1,100)+field('height',tr('Высота вместе с ушком'),o.height,.1,150)+applyButton+'</form>');
  $('size-form').onsubmit=e=>{e.preventDefault();const f=e.target.elements;o.width=readLength(f.width);o.height=readLength(f.height);if(settings.customSet)wizard.resizeItem(o.id,o.width,o.height);persist();refresh();dialog.close()};
};
$('guide').onclick=()=>{
  const manual=globalThis.PODVES_MANUAL_ONLY;
  const source=manual ? '' : tr(' Фотографии можно разметить вручную на шаге «Проверка».');
  const scale=manual ? '' : tr(' Для размеров по фото выберите образец и укажите его измеренную ширину.');
  openDialog(tr('Как пользоваться'),'<ol class="guide-steps">'+
    tr('<li><strong>Игрушки.</strong> Задайте форму, покрытие, цвет, размер и количество. Для другого цвета добавьте ещё одну партию.')+source+'</li>'+
    tr('<li><strong>Проверка.</strong> Уточните размеры игрушек. Чтобы убрать украшение, снимите галочку «Включить в ёлку».')+scale+'</li>'+
    tr('<li><strong>Верхушка.</strong> Выберите игрушку и нажмите «Открыть мою ёлку». Она останется сверху при перемешивании.</li>')+
    tr('<li><strong>Модель.</strong> В «Настройках» задайте ширину и глубину основания и радиус круга. Выберите «Кольца» для ярусов или «Россыпь» для разных высот. Нажмите «Перемешать», чтобы подобрать новую расстановку.</li></ol>')+
    tr('<p>Проект сохраняется в этом браузере. Чтобы передать его другому человеку, выберите «Файл проекта» → «Сохранить в файл». Получатель открывает его через «Загрузить из файла».</p>')+
    tr('<p>Для сборки нажмите «Скачать комплект» в редакторе. В комплекте есть схема отверстий и длины лесок.</p><a href="https://dehydrohaloalkan.github.io/'+(language==='ru'?'?lang=ru':language+'/')+'" target="_blank" rel="noopener">Инструкция по сборке</a>'));
};
$('config').onclick=()=>{
  openDialog(tr('Настройки'),'<form id="setup-form">'+field('boardWidth',tr('Ширина основания по X'),settings.boardWidth,20,200)+field('boardDepth',tr('Глубина основания по Z'),settings.boardDepth,20,200)+field('baseRadius',tr('Радиус круга с подвесами'),settings.baseRadius,.1,100)+tr('<p>Круг расположен в центре основания. Его диаметр ограничен короткой стороной основания.</p>')+field('ceilingGap',tr('От потолка до основы'),settings.ceilingGap,0,1000)+tr('<p>Укажите 0 см, если основа прилегает к потолку. Длина лески отсчитывается от нижней стороны основы.</p>')+field('allowance',tr('Запас на один отрезок'),settings.allowance,0,100)+tr('<p>Запас учитывает оба узла и прибавляется к каждому подвесу. Он входит в общий расход лески.</p><label class="dialog-row">Координатная сетка<input type="checkbox" name="grid" ')+(settings.grid?'checked':'')+'></label>'+applyButton+'</form>');
  const form=$('setup-form'),fields=form.elements;
  function updateRadiusLimit(){
    const limit=Math.min(readLength(fields.boardWidth),readLength(fields.boardDepth))/2;
    if(!Number.isFinite(limit) || limit<=0)return;
    fields.baseRadius.max=shown(limit);
    fields.baseRadius.dataset.maxCm=limit;
    if(readLength(fields.baseRadius)>limit)writeLength(fields.baseRadius,limit);
  }
  updateRadiusLimit();
  fields.boardWidth.onchange=fields.boardDepth.onchange=updateRadiusLimit;
  form.onsubmit=e=>{
    e.preventDefault();
    const f=e.target.elements;
    const boardWidth=readLength(f.boardWidth),boardDepth=readLength(f.boardDepth);
    const oldRadius=settings.baseRadius;
    const baseRadius=Math.min(readLength(f.baseRadius),Math.min(boardWidth,boardDepth)/2);
    Object.assign(settings,{boardWidth,boardDepth,ceilingGap:readLength(f.ceilingGap),allowance:readLength(f.allowance),grid:f.grid.checked});
    if(baseRadius!==oldRadius){
      scaleBaseRadius(baseRadius,items.map(o=>({x:o.x/oldRadius,z:o.z/oldRadius})));
    }
    persist();refresh();dialog.close();
  };
};
$('download').onclick=async()=>{
  const issues=layoutIssues(items,settings);
  const button=$('download'),label=button.querySelector('span');button.disabled=true;label.textContent=tr('Собираем файлы…');
  const snapshot=items.map(o=>({...o})),cfg={...settings};
  try{
    await downloadKit(snapshot,types,cfg,issues,settings.customSet?wizard.pdfPhotos():null);
    globalThis.podves.goal?.('kit_download');
    notify(issues.length?tr('Скачан черновик. Замечания к подвесам указаны в PDF.'):tr('Комплект макета готов к скачиванию.'));
  }catch(err){console.error(err);notify(tr('Не удалось собрать комплект. Попробуйте скачать ещё раз.'));}
  finally{button.disabled=false;label.textContent=tr('Скачать комплект');}
};
function randomize(style,adjustments){
  const tuning=adjustments!==undefined;
  const before=captureLayout();
  const {gap,height}=measureTree(items);
  const candidate=items.map(o=>({...o}));
  const next={...settings,...adjustments};
  const target=tuning ? height : settings.treeHeight ?? height;
  if(Number.isFinite(target))next.treeHeight=target;
  const options=tuning&&Number.isInteger(settings.layoutSeed)?{seed:settings.layoutSeed}:{};
  const problem=shuffleTree(candidate,next,style,options);
  if(problem?.error){
    showLayoutStyle();notify(problem.error);return;
  }
  if(!next.customSet){
    setTreeGap(candidate,gap);
    if(Number.isFinite(target) && Math.abs(measureTree(candidate).height-target)>.09){
      setTreeHeight(candidate,heightProfile(candidate,next),target);
    }
  }
  const issues=layoutIssues(candidate,next);
  if(issues.length){
    showLayoutStyle();
    notify(tr('Для этой высоты и радиуса вариант не поместился. Увеличьте высоту или радиус.'));
    return;
  }
  for(let i=0;i<items.length;i++)Object.assign(items[i],{x:candidate[i].x,z:candidate[i].z,drop:candidate[i].drop});
  Object.assign(settings,next);
  if(finishLayoutChange(before)&&!tuning)notify(style==='rings'?tr('Готова новая расстановка кольцами.'):tr('Украшения расставлены в режиме «Россыпь».'));
}
$('shuffle').onclick=()=>randomize(settings.layoutStyle);
for(const option of styleOptions)option.onchange=()=>randomize(option.value);
$('undo').onclick=()=>{
  if(!previous)return;
  items.forEach((item,i)=>Object.assign(item,previous.positions[i]));
  for(const key of ['layoutSeed','treeHeight'])if(!(key in previous.settings))delete settings[key];
  Object.assign(settings,previous.settings);
  swapping=false;swapFirst=null;
  const saved=persist();
  refresh();
  if(saved)notify(tr('Предыдущая расстановка восстановлена.'));
};
function activate(project){
  ({items,settings}=project);
  Object.assign(types,project.types||{});
  itemById.clear();groups.clear();
  for(const item of items){
    itemById.set(item.id,item);
    if(!groups.has(item.type))groups.set(item.type,[]);
    groups.get(item.type).push(item);
  }
  galleryOrder=settings.customSet?[...groups.keys()]:exampleGallery;
  selected=items.find(item=>item.pinned)?.id??items[0].id;
  swapping=false;swapFirst=null;previous=null;heightSource=null;radiusSource=null;$('undo').hidden=true;
  $('filter').value='all';
  gallery();tab('scene');
  scene.setView($('camera').value);
}
// Reuse the WebGL context for the single ornament in the batch form.
document.addEventListener('batch-preview',({detail})=>{
  if(!detail){
    if(sceneHost.parentElement?.id==='sample'){
      $('stage').prepend(sceneHost);
      scene.sample(false);
    }
    return;
  }
  const {shape,color,finish,width,height}=detail;
  const scale=22/Math.max(width,height);
  const w=width*scale,h=height*scale;
  const sample=$('sample');
  const fresh=sceneHost.parentElement!==sample;
  if(fresh){
    sample.append(sceneHost);sceneHost.hidden=false;
    scene.sample(true);
  }
  scene.update([{id:1,type:'sample',x:0,z:0,width:w,height:h,drop:(26-h)/2,batchId:'sample'}],
    {sample:{shape,color,finish}},{baseRadius:0,grid:false,lines:false},null);
  if(fresh)scene.reset();
});
function preview(visible,project){
  stopSpin();
  const host=sceneHost;
  if(host.parentElement!==$('stage')&&host.parentElement!==$('showcase')){
    $('stage').prepend(host);
    scene.sample(false);
  }
  if(visible){
    $('showcase').append(host);
    host.hidden=false;
    const {height}=measureTree(project.items);
    const ruler=$('tree-ruler');
    ruler.firstElementChild.textContent=fmt(height)+tr(' см');
    scene.update(project.items,types,{...project.settings,grid:false},null);
    scene.measure({ruler});
    scene.reset();

  }else if(host.parentElement===$('showcase')){
    scene.measure(null);
    $('stage').prepend(host);
    $('camera').value='perspective';
    scene.reset();
  }
}
wizard=await setupWizard({preview,example:()=>globalThis.PODVES_MANUAL_ONLY?{items:initialItems(),settings:{...initialSettings}}:loadProject(),activate,onNotice:notify});
