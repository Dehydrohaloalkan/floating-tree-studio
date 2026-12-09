import {downloadProjectFile,readProjectFile} from './project-file.js';
import {shapes,manualEntry,batchThumbnail} from './manual-batches.js';
import {openDraftStore} from './draft-store.js';
import {recognizePhoto} from './recognition-endpoint.js';
import {initialSettings,photoTiers,shuffleTree,layoutIssues} from './model.js';

const $ = id => document.getElementById(id);
const manualOnly = globalThis.PODVES_MANUAL_ONLY === true;
const escape = value => String(value).replace(/[&<>"']/g,char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const option = (value,label,chosen) => '<option value="'+escape(value)+'"'+(chosen?' selected':'')+'>'+escape(label)+'</option>';
const cm = value => value.toLocaleString('ru-RU',{maximumFractionDigits:1});
const clamp = (n,low,high) => Math.max(low,Math.min(n,high));
const unit = (value,max=100) => clamp(Math.round(value*10)/10,.1,max);
const imageElement = src => new Promise((resolve,reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error('Браузер не смог открыть изображение. Используйте JPEG, PNG или WebP.'));
  img.src = src;
});

async function readPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await imageElement(url);
    const scale = Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1,Math.round(img.naturalWidth*scale));
    canvas.height = Math.max(1,Math.round(img.naturalHeight*scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(img,0,0,canvas.width,canvas.height);
    return {image:canvas.toDataURL('image/jpeg',.86),width:canvas.width,height:canvas.height};
  } finally { URL.revokeObjectURL(url); }
}

// Keep the larger photo for editing and printing. Send a lighter copy over the public tunnel.
async function recognitionImage(source) {
  if (source.length < 160000) return source;
  const img = await imageElement(source);
  const scale = Math.min(1,1200/Math.max(img.naturalWidth,img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1,Math.round(img.naturalWidth*scale));
  canvas.height = Math.max(1,Math.round(img.naturalHeight*scale));
  canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
  const result = canvas.toDataURL('image/webp',.72);
  return result.startsWith('data:image/webp;') ? result : canvas.toDataURL('image/jpeg',.65);
}

function normalizeBox(box) {
  if (![box.x,box.y,box.width,box.height].every(Number.isFinite) || box.width<=0 || box.height<=0) return null;
  const width = clamp(box.width,.005,1), height = clamp(box.height,.005,1);
  const shape = Object.hasOwn(shapes,box.shape) ? box.shape : 'ball';
  return {x:clamp(box.x,width/2,1-width/2),y:clamp(box.y,height/2,1-height/2),width,height,
    shape,color:/^#[0-9a-f]{6}$/i.test(box.color) ? box.color : '#b4caca',
    name:String(box.name || shapes[shape]).slice(0,52)};
}

function measurements(photo,mark) {
  if(photo.manual)return {width:mark.manualWidth??photo.width,height:mark.manualHeight??photo.height};
  const reference = photo.marks.find(m=>m.id===photo.reference);
  const pixels = (reference?.width ?? Math.max(...photo.marks.map(m=>m.width))) * photo.width;
  const perPixel = (reference ? photo.referenceCm : 8) / pixels;
  return {width:mark.manualWidth ?? unit(mark.width*photo.width*perPixel),
    height:mark.manualHeight ?? unit(mark.height*photo.height*perPixel,150)};
}

function thumbFor(img,mark) {
  const canvas = document.createElement('canvas');
  canvas.width=canvas.height=120;
  const side=Math.max(mark.width*img.width,mark.height*img.height)*1.12;
  canvas.getContext('2d').drawImage(img,mark.x*img.width-side/2,mark.y*img.height-side/2,side,side,0,0,120,120);
  return canvas.toDataURL('image/jpeg',.78);
}

export async function setupWizard({example,activate,onNotice}) {
  const panel=$('wizard-panel'), message=$('wizard-message'), wizard=$('wizard');
  let store,stored,images=new Map(),storageFailure=false;
  try {
    store=await openDraftStore();
    const loaded=await store.read();
    stored=loaded.draft;images=loaded.images;
  } catch { store=null;storageFailure=true; }
  let legacy=false;
  try {legacy=!globalThis.PODVES_MANUAL_ONLY && Boolean(localStorage.getItem('podves-tree-project-v2')||localStorage.getItem('podves-tree-project-v1'));} catch {}
  let draft=stored || {step:1,example:legacy,photos:[],nextId:1,photoId:null,topId:null,revision:0,layout:null};
  draft.batches??=[];
  const savedExample=()=>draft.exampleProject || example();
  const sources=()=>[...draft.photos,...draft.batches];
  let busy=false,placing=false,activeMark=draft.activeMark ?? null,transient='',savedWrites=0,saveIssue='';
  function paintMessage() {
    message.textContent=saveIssue || (storageFailure ? 'Автосохранение недоступно. Проверьте свободное место и разрешения браузера.' :
      transient || (savedWrites ? 'Сохраняем в браузере…' : (sources().length||draft.batchForm) ? 'Проект сохранён в этом браузере.' : ''));
  }
  async function save(added,removed) {
    if (!store) {paintMessage();return false;}
    draft.activeMark=activeMark;
    ++savedWrites;paintMessage();
    try {await store.save(draft,added,removed);saveIssue='';return true;}
    catch(err) {saveIssue=err?.message==='conflict'?'Проект изменён в другой вкладке. Обновите страницу, чтобы продолжить с сохранённой версией.':'Не удалось сохранить проект. Проверьте свободное место и разрешения браузера.';return false;}
    finally {--savedWrites;paintMessage();}
  }
  const currentPhoto=()=>sources().find(p=>p.id===draft.photoId) || sources()[0];
  const originals=()=>sources().flatMap(p=>p.marks.filter(m=>!m.duplicateOf));
  const included=()=>originals().filter(m=>!m.excluded);
  const known=id=>included().find(m=>m.id===Number(id));
  const allMarked=()=>sources().length>0 && draft.photos.every(p=>p.status==='ready');
  function touch() {draft.revision++;void save();}
  function photoOptions() {
    return sources().map((p,i)=>option(p.id,p.manual?'Партия · '+p.name:'Фото '+(i+1)+' · '+p.name,p===currentPhoto())).join('');
  }
  function markOptions(marks,selected) {
    return marks.map(m=>option(m.id,'№ '+m.id+' · '+m.name+(m.excluded?' · вне ёлки':''),m.id===selected)).join('');
  }
  const primary=(id,label)=>'<button type="button" class="button primary" id="'+id+'">'+label+'</button>';
  const secondary=(id,label)=>'<button type="button" class="button plain" id="'+id+'">'+label+'</button>';
  function page(title,lead,contents) {
    panel.innerHTML='<section class="wiz-card"><h1 id="wizard-title" tabindex="-1">'+title+'</h1><p>'+lead+'</p>'+contents+'</section>';
  }
  function show() {
    const editing=draft.example||draft.step===4;
    wizard.hidden=draft.example;
    $('editor').hidden=!editing;
    $('photo').hidden=!editing;
    $('photo').querySelector('span').textContent=draft.example?'Фото набора':'Состав набора';
    $('photo').setAttribute('aria-label',draft.example?'Фото набора':'Состав набора');
    $('download').hidden=!editing;
    $('config').hidden=!editing;
    $('switch-set').textContent=draft.example ? 'Мой набор' : 'Открыть пример';
    $('switch-set').disabled=busy;
    $('export-project').disabled=busy;$('import-project').disabled=busy;
    panel.hidden=editing;
    for(const button of wizard.querySelectorAll('[data-step]')) {
      const n=Number(button.dataset.step);
      button.disabled=busy||!canGo(n);
      if(n===draft.step)button.setAttribute('aria-current','step');
      else button.removeAttribute('aria-current');
    }
    if(!editing) {
      if(draft.step===1)uploadPage();
      else if(draft.step===2)reviewPage();
      else topPage();
    }
    paintMessage();
  }
  function canGo(n) {
    if(n===1)return true;
    if(n===2)return sources().length>0;
    if(n===3)return allMarked()&&included().length>0;
    return Boolean(draft.layout && draft.layout.revision===draft.revision && known(draft.topId));
  }
  function go(n) {
    if(busy||!canGo(n))return;
    draft.step=n;placing=false;transient='';
    void save();show();$('wizard-title')?.focus();
    if(n===4)activate(draft.layout);
  }
  function bind(id,handler) {$(id).onclick=handler;}
  function uploadPage() {
    const entries=draft.photos.map((p,i)=>'<li class="wiz-photo"><img alt="" src="'+images.get(p.id)+'"><span>Фото '+(i+1)+' · '+escape(p.name)+'</span><button type="button" class="button plain" data-remove="'+p.id+'">Убрать фото</button></li>').join('');
    const photoInput=manualOnly ? '' : '<h2>Добавить по фотографиям</h2><p>Снимите игрушки отдельно друг от друга. Для нескольких кадров используйте общий образец размера.</p>'+
      '<label class="wiz-file">Добавить одно или несколько фото<input id="my-files" type="file" accept="image/*" multiple></label>';
    const photoSection=photoInput||entries ? '<section>'+photoInput+(manualOnly?'<h2>Фото из проекта</h2>':'')+'<ul class="wiz-photos">'+entries+'</ul></section>' : '';
    const portableDownload=manualOnly ? '' : '<a class="button plain" href="./manual.html" download="Парящая ёлка.html">Скачать автономную версию</a>';
    page('Соберите свой набор',manualOnly ? 'Добавьте игрушки вручную или загрузите сохранённый проект.' : 'Добавьте фотографии, одинаковые игрушки вручную или совместите оба способа.',
      '<div'+(photoSection?' class="source-columns"':'')+'>'+photoSection+'<section id="manual-entry"></section></div><div class="wiz-actions">'+
      primary('review',draft.photos.length?'Перейти к разметке':'Проверить экземпляры')+
      (!draft.photos.length&&included().length?secondary('manual-top','К выбору верхушки'):'')+portableDownload+'</div>');
    manualEntry({draft,host:$('manual-entry'),save,changed:()=>{touch();show();},escape,option,busy});
    if($('manual-top'))bind('manual-top',()=>go(3));
    $('review').disabled=busy||!sources().length;
    if(!manualOnly) {
      $('my-files').disabled=busy;
      $('my-files').onchange=addFiles;
    }
    async function addFiles(e) {
      const files=[...e.target.files];
      if(!files.length)return;
      busy=true;transient='Подготавливаем фотографии…';show();
      const errors=[];
      let firstAdded=null;
      for(const file of files) {
        try {
          const {image,width,height}=await readPhoto(file);
          const id='p'+(draft.nextPhoto=(draft.nextPhoto??draft.nextId)+1);
          const photo={id,name:file.name,width,height,marks:[],status:'new',reference:null,referenceCm:8};
          images.set(id,image);
          draft.photos.push(photo);firstAdded??=id;draft.photoId=firstAdded;draft.revision++;
          await save({id,data:image});
        } catch(err) {errors.push(file.name+' — '+err.message);}
      }
      busy=false;transient=errors.join(' ');show();
    }
    for(const button of panel.querySelectorAll('[data-remove]')) {
      button.disabled=busy;
      button.onclick=()=>{
        const id=button.dataset.remove,photo=draft.photos.find(p=>p.id===id);
        const ids=new Set(photo.marks.map(m=>m.id));
        draft.photos=draft.photos.filter(p=>p!==photo);
        for(const p of draft.photos)for(const m of p.marks)if(ids.has(m.duplicateOf))delete m.duplicateOf;
        images.delete(id);draft.photoId=currentPhoto()?.id ?? null;draft.revision++;
        void save(null,id);show();
      };
    }
    bind('review',()=>go(2));
  }
  async function recognize(photos) {
    if(busy)return;
    busy=true;
    for(const photo of photos) {
      draft.photoId=photo.id;activeMark=null;placing=false;
      transient=photo.job?'Проверяем запрос для «'+photo.name+'»…':'Отправляем «'+photo.name+'»…';show();
      try {
        const image=await recognitionImage(images.get(photo.id));
        const items=await recognizePhoto(photo,image,save,()=>{
          transient='Фото «'+photo.name+'» получено. Ждём разметку…';paintMessage();
        });
        photo.marks=items.map(normalizeBox).filter(Boolean).map(m=>({...m,id:draft.nextId++}));
        photo.status='ready';photo.error=photo.marks.length?'':'Украшения не найдены. Добавьте их вручную или повторите распознавание.';
        draft.revision++;
      } catch(err) {
        photo.status='failed';photo.error=err.message;
      }
      await save();
    }
    busy=false;transient='';show();
  }
  function addMark(photo) {
    const mark={...normalizeBox({x:.5,y:.5,width:.12,height:clamp(.12*photo.width/photo.height,.015,1),shape:'ball',color:'#bf4141',name:'Шар'}),id:draft.nextId++};
    photo.marks.push(mark);photo.status='ready';photo.error='';activeMark=mark.id;placing=true;
    transient='Нажмите на фото, чтобы поставить рамку на игрушку.';touch();show();
  }
  function bindReviewSource() {
    $('edit-photo').onchange=e=>{draft.photoId=e.target.value;activeMark=null;placing=false;transient='';void save();show();};
  }
  function bindDimensions(mark) {
    $('mark-included').onchange=e=>{mark.excluded=!e.target.checked;touch();show();};
    for(const [field,key] of [['manual-width','manualWidth'],['manual-height','manualHeight']]) {
      $(field).onchange=e=>{
        if(!e.target.reportValidity())return;
        if(e.target.value)mark[key]=e.target.valueAsNumber;
        else delete mark[key];
        touch();show();
      };
    }
  }
  function manualReview() {
    const batch=currentPhoto();
    const m=batch.marks.find(item=>item.id===activeMark)||batch.marks[0];
    const dims=measurements(batch,m);
    page('Проверьте экземпляры','Каждой игрушке соответствует свой номер. Здесь можно уточнить её размер или убрать из ёлки.',
      '<div class="wiz-split"><div><label>Фото или партия<select id="edit-photo">'+photoOptions()+'</select></label>'+
      '<img class="batch-preview" src="'+batchThumbnail(batch)+'" alt="'+escape(batch.name)+'"></div>'+
      '<div class="wiz-tools"><label>Экземпляр<select id="edit-mark">'+markOptions(batch.marks,m.id)+'</select></label>'+
      '<label class="wiz-include"><input type="checkbox" id="mark-included" '+(m.excluded?'':'checked')+'>Включить в ёлку</label>'+
      '<div class="wiz-fields"><label>Ширина игрушки, см<input type="number" id="manual-width" min=".1" max="100" step=".1" value="'+(m.manualWidth??'')+'" placeholder="'+cm(batch.width)+'"></label>'+
      '<label>Высота с ушком, см<input type="number" id="manual-height" min=".1" max="150" step=".1" value="'+(m.manualHeight??'')+'" placeholder="'+cm(batch.height)+'"></label></div>'+
      '<p class="wiz-help">Пустое поле берёт размер из партии.</p><p class="wiz-readout">Размер в модели '+cm(dims.width)+' × '+cm(dims.height)+' см</p>'+
      '<p>В ёлке '+included().length+' из '+originals().length+' игрушек набора.</p></div></div>'+
      '<div class="wiz-actions">'+secondary('prev-step','К набору')+primary('next-step','К выбору верхушки')+'</div>');
    bindReviewSource();bindDimensions(m);
    $('edit-mark').onchange=e=>{activeMark=Number(e.target.value);void save();show();};
    bind('prev-step',()=>go(1));$('next-step').disabled=!canGo(3);bind('next-step',()=>go(3));
  }
  function reviewPage() {
    if(currentPhoto()?.manual){manualReview();return;}
    const p=currentPhoto(), m=p.marks.find(item=>item.id===activeMark)||p.marks[0];
    const pending=manualOnly ? [] : draft.photos.filter(photo=>!photo.marks.length && photo.status!=='ready');
    const boxes=p.marks.map(mark=>'<button type="button" class="wiz-box'+(mark.excluded?' excluded':'')+(placing?' placing':'')+'" data-mark="'+mark.id+'" aria-label="Выбрать украшение № '+mark.id+'" aria-pressed="'+(m===mark)+'" style="left:'+mark.x*100+'%;top:'+mark.y*100+'%;width:'+mark.width*100+'%;height:'+mark.height*100+'%"><span>'+mark.id+'</span></button>').join('');
    const availableDuplicates=originals().filter(other=>!p.marks.includes(other));
    const usedAsOriginal=m && draft.photos.some(photo=>photo.marks.some(mark=>mark.duplicateOf===m.id));
    const dims=m?measurements(p,m):null;
    const inclusion=m&&!m.duplicateOf?'<label class="wiz-include"><input type="checkbox" id="mark-included" '+(m.excluded?'':'checked')+'>Включить в ёлку</label>':'';
    const attrs=m?inclusion+'<div class="wiz-fields"><label class="wide">Украшение<select id="edit-mark">'+markOptions(p.marks,m.id)+'</select></label>'+
      '<label class="wide">Название<input id="mark-name" maxlength="52" value="'+escape(m.name)+'"></label>'+
      '<label>Форма<select id="mark-shape">'+Object.entries(shapes).map(([v,n])=>option(v,n,v===m.shape)).join('')+'</select></label>'+
      '<label>Цвет<input id="mark-color" type="color" value="'+m.color+'"></label>'+
      '<label>Ширина игрушки, см<input type="number" id="manual-width" min="0.1" max="100" step="0.1" value="'+(m.manualWidth??'')+'" placeholder="≈ '+cm(dims.width)+'"></label>'+
      '<label>Высота с ушком, см<input type="number" id="manual-height" min="0.1" max="150" step="0.1" value="'+(m.manualHeight??'')+'" placeholder="≈ '+cm(dims.height)+'"></label>'+
      '<small class="wide">Введите свой замер или оставьте поле пустым для оценки по фото.</small>'+
      '<label>Ширина рамки, % фото<input type="number" id="mark-width" min="0.5" max="100" step="0.1" value="'+Number((m.width*100).toFixed(1))+'"></label>'+
      '<label>Высота рамки, % фото<input type="number" id="mark-height" min="0.5" max="100" step="0.1" value="'+Number((m.height*100).toFixed(1))+'"></label>'+
      (availableDuplicates.length&&!usedAsOriginal?'<label class="wide">Эта игрушка на другом фото<select id="duplicate">'+option('','Новая игрушка',!m.duplicateOf)+markOptions(availableDuplicates,m.duplicateOf)+'</select></label>':'')+
      '</div><div class="wiz-actions">'+secondary('move-mark',placing?'Отменить перемещение':'Переместить рамку')+secondary('remove-mark','Убрать рамку')+'</div>'+
      '<p class="wiz-readout">Размер в модели ≈ '+cm(dims.width)+' × '+cm(dims.height)+' см</p>':'';
    const scale=p.marks.length?'<h3>Масштаб снимка</h3><div class="wiz-fields"><label>Образец<select id="ref-mark">'+option('','Оценить по фото',!p.reference)+markOptions(p.marks,p.reference)+'</select></label>'+
      '<label>Ширина образца, см<input type="number" id="ref-size" min=".1" max="100" step=".1" value="'+p.referenceCm+'" '+(p.reference?'':'disabled')+'></label></div>'+
      '<p class="wiz-help">Без образца принимаем ширину самой широкой игрушки за 8 см. Общий образец можно связать с игрушкой на другом снимке.</p>':'';
    page('Разметка и размеры',manualOnly ? 'Проверьте размеры и рамки игрушек на сохранённом снимке.' : 'Для авторазметки выбранные снимки будут отправлены в OpenAI. Проверьте найденные рамки или добавьте игрушки вручную.',
      '<div class="wiz-split"><div><label>Фото или партия<select id="edit-photo">'+photoOptions()+'</select></label>'+
      '<div class="wiz-canvas" id="wiz-map"><img alt="Игрушки на выбранном снимке" src="'+images.get(p.id)+'">'+boxes+'</div></div>'+
      '<div class="wiz-tools">'+(p.error?'<p role="status">'+escape(p.error==='Failed to fetch'?'Не удалось получить ответ сервера. Фото осталось в браузере. Попробуйте ещё раз.':p.error)+'</p>':'')+
      '<div class="wiz-actions">'+(pending.length?primary('recognize',pending.length===1 && pending[0].job?'Продолжить распознавание':'Распознать '+(pending.length>1?'фото ('+pending.length+')':'фото')):'')+
      (!manualOnly&&!p.marks.length&&!pending.includes(p)?secondary('retry-recognize','Повторить распознавание'):'')+secondary('add-mark','Добавить игрушку')+'</div>'+
      attrs+scale+(!p.marks.length?secondary('empty','На фото нет игрушек'):'')+'</div></div>'+
      '<p class="wiz-readout">В ёлке '+included().length+' из '+originals().length+' размеченных игрушек.</p>'+
      '<div class="wiz-actions">'+secondary('prev-step','К набору')+primary('next-step','К выбору верхушки')+'</div>');
    if(busy) {for(const el of panel.querySelectorAll('button,input,select'))el.disabled=true;return;}
    bindReviewSource();
    if($('recognize'))bind('recognize',()=>recognize(pending));
    if($('retry-recognize'))bind('retry-recognize',()=>recognize([p]));
    if($('empty'))bind('empty',()=>{p.status='ready';p.error='';touch();show();});
    bind('add-mark',()=>addMark(p));
    $('wiz-map').onclick=e=>{
      if(placing&&m) {
        const box=$('wiz-map').getBoundingClientRect();
        m.x=clamp((e.clientX-box.left)/box.width,m.width/2,1-m.width/2);
        m.y=clamp((e.clientY-box.top)/box.height,m.height/2,1-m.height/2);
        placing=false;transient='';touch();show();return;
      }
      const el=e.target.closest('[data-mark]');
      if(el){activeMark=Number(el.dataset.mark);void save();show();}
    };
    if(m) {
      if($('mark-included'))bindDimensions(m);
      else for(const field of ['manual-width','manual-height'])$(field).disabled=true;
      $('edit-mark').onchange=e=>{activeMark=Number(e.target.value);placing=false;void save();show();};
      for(const key of ['shape','name','color'])$('mark-'+key).onchange=e=>{m[key]=e.target.value.trim()||shapes[m.shape];touch();};
      for(const key of ['width','height'])$('mark-'+key).onchange=e=>{
        if(e.target.reportValidity()&&e.target.value){m[key]=e.target.valueAsNumber/100;Object.assign(m,normalizeBox(m));touch();show();}
      };
      bind('move-mark',()=>{placing=!placing;transient=placing?'Нажмите на новое положение игрушки на фото.':'';show();});
      bind('remove-mark',()=>{
        p.marks=p.marks.filter(mark=>mark!==m);
        for(const photo of draft.photos)for(const mark of photo.marks)if(mark.duplicateOf===m.id)delete mark.duplicateOf;
        if(p.reference===m.id)p.reference=null;
        activeMark=null;placing=false;transient='';touch();show();
      });
      if($('duplicate'))$('duplicate').onchange=e=>{m.duplicateOf=Number(e.target.value)||null;touch();show();};
      $('ref-mark').onchange=e=>{p.reference=Number(e.target.value)||null;touch();show();};
      $('ref-size').onchange=e=>{if(e.target.value&&e.target.reportValidity()){p.referenceCm=e.target.valueAsNumber;touch();show();}};
    }
    bind('prev-step',()=>go(1));
    $('next-step').disabled=!canGo(3);
    bind('next-step',()=>go(3));
  }
  let buildBounds=null;
  function topPage() {
    if(buildBounds?.revision!==draft.revision)buildBounds=null;
    const marks=included(), tip=known(draft.topId)||marks[0];
    const p=sources().find(photo=>photo.marks.includes(tip));
    const dims=measurements(p,tip);
    page('Выберите верхушку','Это украшение останется в центре верхнего яруса при перемешивании. Выбор можно изменить позже.',
      '<div class="wiz-split">'+(p.manual?'<img class="batch-preview" src="'+batchThumbnail(p)+'" alt="'+escape(p.name)+'">':
      '<div class="wiz-canvas"><img src="'+images.get(p.id)+'" alt="Фото с выбранной верхушкой"><div class="wiz-box" aria-pressed="true" style="left:'+tip.x*100+'%;top:'+tip.y*100+'%;width:'+tip.width*100+'%;height:'+tip.height*100+'%"><span>'+tip.id+'</span></div></div>')+
      '<div><label>Закрепить на верхушке<select id="top-mark">'+markOptions(marks,tip.id)+'</select></label>'+
      '<p>≈ '+cm(dims.width)+' × '+cm(dims.height)+' см</p>'+
      (buildBounds?'<div class="wiz-fields"><label>Радиус основания, см<input type="number" id="build-radius" min=".1" max="100" step=".1" required value="'+buildBounds.radius+'"></label>'+
        '<label>Высота ёлки, см<input type="number" id="build-height" min=".1" max="1000" step=".1" required value="'+buildBounds.height+'"></label></div>':'')+
      '<div class="wiz-actions">'+secondary('prev-step','К разметке')+primary('build-set','Открыть мою ёлку')+'</div></div></div>');
    $('top-mark').onchange=e=>{draft.topId=Number(e.target.value);touch();show();};
    bind('prev-step',()=>go(2));
    bind('build-set',async()=>{
      if(busy)return;
      if(draft.topId!==tip.id){draft.topId=tip.id;draft.revision++;}
      if(canGo(4)){go(4);return;}
      if(buildBounds){
        if(!$('build-radius').reportValidity() || !$('build-height').reportValidity())return;
        buildBounds.radius=$('build-radius').valueAsNumber;
        buildBounds.height=$('build-height').valueAsNumber;
      }
      busy=true;$('build-set').disabled=true;$('top-mark').disabled=true;$('prev-step').disabled=true;
      $('switch-set').disabled=true;transient='Собираем 3D-модель…';paintMessage();
      try {
        const types={},items=[];
        for(const photo of draft.photos) {
          const img=await imageElement(images.get(photo.id));
          for(const mark of photo.marks) {
            if(mark.duplicateOf||mark.excluded)continue;
            const key='photo-'+mark.id;
            types[key]={shape:mark.shape,name:mark.name,finish:'satin',color:mark.color,thumb:thumbFor(img,mark)};
            items.push({...measurements(photo,mark),id:mark.id,type:key,pinned:mark.id===tip.id,photoId:photo.id,u:mark.x,v:mark.y,drop:30});
          }
        }
        for(const batch of draft.batches) {
          const key=batch.id;
          types[key]={shape:batch.shape,name:batch.name,finish:'satin',color:batch.color,thumb:batchThumbnail(batch)};
          for(const mark of batch.marks){
            if(mark.excluded)continue;
            items.push({...measurements(batch,mark),id:mark.id,type:key,pinned:mark.id===tip.id,batchId:batch.id,drop:30});
          }
        }
        const layers=photoTiers(items.length).length, maxWidth=Math.max(...items.map(item=>item.width)),maxHeight=Math.max(...items.map(item=>item.height));
        const radius=Math.min(100,Math.max(14,Math.ceil((maxWidth+1)*(layers+.5))));
        let settings={...initialSettings,customSet:true,topId:tip.id,baseRadius:radius,boardWidth:radius*2,boardDepth:radius*2,
          treeHeight:items.length===1 ? maxHeight : Math.min(900,Math.round(Math.max((maxHeight+2)*(layers+1),radius*2.8)))};
        const previous=draft.layout;
        const oldPositions=new Map(previous?.items.map(item=>[item.id,item])||[]);
        if(previous){
          settings={...previous.settings,topId:tip.id};
          const oldTip=previous.items.find(item=>item.pinned);
          if(oldTip)items.find(item=>item.pinned).drop=oldTip.drop;
        }
        if(buildBounds){
          settings.baseRadius=buildBounds.radius;
          settings.boardWidth=Math.max(settings.boardWidth,buildBounds.radius*2);
          settings.boardDepth=Math.max(settings.boardDepth,buildBounds.radius*2);
          settings.treeHeight=buildBounds.height;
        }
        // Try the hand-edited slots as a set. A changed size or a returning
        // ornament may invalidate them, in which case use the checked layout.
        const slots={...draft.slots};
        for(const [id,{x,z,drop}] of oldPositions)slots[id]={x,z,drop};
        const problem=shuffleTree(items,settings,settings.layoutStyle,{catalog:types});
        let restored=false;
        if(!buildBounds && previous?.settings.topId===tip.id){
          const saved=items.map(item=>({...item,...slots[item.id]}));
          if(!layoutIssues(saved,settings,types).length){
            for(const [i,{x,z,drop}] of saved.entries())Object.assign(items[i],{x,z,drop});
            restored=true;
          }
        }
        if(problem && !restored){
          buildBounds={radius:settings.baseRadius,height:settings.treeHeight,revision:draft.revision};
          busy=false;transient=problem.error;show();return;
        }
        draft.slots=slots;
        buildBounds=null;
        draft.layout={revision:draft.revision,types,items,settings};
        busy=false;go(4);
      } catch {
        busy=false;transient='Не удалось собрать модель из сохранённых снимков. Проверьте фотографии.';show();
      }
    });
  }
  const filesMenu=$('project-files'),fileStatus=$('file-status');
  $('export-project').onclick=()=>{
    if(busy)return;
    try {
      draft.activeMark=activeMark;
      downloadProjectFile(draft,images,savedExample());
      fileStatus.textContent='Файл проекта готов к скачиванию.';
    }catch{fileStatus.textContent='Не удалось сохранить файл проекта.';}
  };
  $('import-project').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';
    if(!file||busy)return;
    busy=true;fileStatus.textContent='Проверяем файл…';
    $('editor').inert=true;wizard.inert=true;
    const toolbar=$('switch-set').parentElement;
    const controls=[...toolbar.querySelectorAll('button,input')];
    const disabled=controls.map(el=>el.disabled);
    controls.forEach(el=>el.disabled=true);
    let imported=false;
    try {
      const loaded=await readProjectFile(file);
      if((sources().length||draft.batchForm||draft.example||draft.exampleProject) &&
        !confirm('Заменить текущий проект данными из файла? Для сохранения текущей работы можно сначала скачать её в файл.')){
        fileStatus.textContent='Загрузка отменена.';return;
      }
      if(store)await store.replace(loaded.draft,loaded.images);
      draft=loaded.draft;images=loaded.images;activeMark=draft.activeMark;
      transient='';placing=false;saveIssue='';imported=true;
      fileStatus.textContent=store?'Проект загружен.':'Проект открыт. Автосохранение в этом браузере недоступно.';
    }catch(err){
      fileStatus.textContent=err?.message==='conflict'?'Другая вкладка сохранила изменения. Обновите страницу перед загрузкой.':
        err?.message || 'Не удалось загрузить файл проекта.';
    }finally{
      busy=false;wizard.inert=false;$('editor').inert=false;
      controls.forEach((el,i)=>el.disabled=disabled[i]);
      if(imported){
        show();
        if(draft.example)activate(savedExample());
        else if(draft.step===4)activate(draft.layout);
        filesMenu.open=false;
        if(!storageFailure)onNotice('Проект загружен.');
      }
    }
  };
  $('switch-set').onclick=()=>{
    if(busy)return;
    draft.example=!draft.example;
    void save();show();
    if(draft.example)activate(savedExample());
    else if(draft.step===4 && draft.layout)activate(draft.layout);
    else $('wizard-title')?.focus();
  };
  for(const button of wizard.querySelectorAll('[data-step]'))button.onclick=()=>go(Number(button.dataset.step));
  if(!draft.example && draft.step===4 && !draft.layout)draft.step=1;
  if(!sources().length && draft.step>1)draft.step=1;
  show();
  if(draft.example)activate(savedExample());
  else if(draft.step===4)activate(draft.layout);
  return {
    saveExample(items,settings) {
      draft.exampleProject={items,settings};
      void save();
    },
    resizeItem(id,width,height) {
      const m=known(id);
      if(!m)return;
      m.manualWidth=width;m.manualHeight=height;
      draft.revision++;
      draft.layout.revision=draft.revision;
    },
    saveLayout() { void save().then(ok=>{if(!ok)onNotice('Не удалось сохранить проект в браузере.');}); },
    reviewPhoto(photoId,markId) {draft.photoId=photoId;activeMark=markId;go(2);},
    pdfPhotos() {
      const ids=new Set(draft.layout.items.map(item=>item.id));
      return draft.photos.map(photo=>({image:images.get(photo.id),width:photo.width,height:photo.height,
        points:photo.marks.filter(m=>ids.has(m.duplicateOf||m.id)).map(m=>({id:m.duplicateOf||m.id,u:m.x,v:m.y}))})).filter(page=>page.points.length);
    }
  };
}
