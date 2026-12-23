import {tr,fmt,shown,initLengths,readLength} from './units.js';
const neutral = {ball:tr('Шар'),ribbedBall:tr('Рифлёный шар'),star:tr('Гранёная звезда'),ribbedStar:tr('Рифлёная звезда'),openStar:tr('Ажурная звезда'),finial:tr('Луковка'),icicle:tr('Сосулька'),bell:tr('Колокольчик'),heart:tr('Сердце'),gift:tr('Подарок'),pinecone:tr('Шишка'),snowflake:tr('Снежинка')};
export const shapes = Object.freeze(neutral);
const finishes={satin:tr('Сатин'),mirror:tr('Зеркало'),glitter:tr('Блёстки')};
const colors = {'#c23b3b':tr('красный'),'#e2b44d':tr('золотой'),'#d7dde2':tr('серебристый'),'#447ac0':tr('синий'),'#36866c':tr('зелёный'),'#f1e9d8':tr('белый')};
const roundBall=shape=>shape==='ball'||shape==='ribbedBall';
const heightRatio={icicle:3,pinecone:1.65,bell:1.15,heart:1,gift:1,snowflake:1.05};
const autoHeight=(shape,width)=>Math.round(width*(heightRatio[shape]??1.1)*10)/10;
const blank=()=>({shape:'ball',color:'#c23b3b',name:'',width:'6',height:'',quantity:'1'});

export function batchThumbnail(batch) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=120;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#e7eee6';ctx.fillRect(0,0,120,120);
  const fit=82/Math.max(batch.width,batch.height);
  ctx.translate(60,63);ctx.scale(batch.width*fit,batch.height*fit);
  const grad=ctx.createRadialGradient(-.2,-.25,0,.03,.05,.67);
  grad.addColorStop(0,'#ffffff');grad.addColorStop(.21,batch.color);grad.addColorStop(.75,batch.color);grad.addColorStop(1,'#24362c');
  ctx.fillStyle=grad;ctx.beginPath();
  if(batch.shape.toLowerCase().includes('star')){
    for(let i=0;i<10;i++){
      const angle=Math.PI*i/5-Math.PI/2,r=i%2?.22:.5;
      if(i)ctx.lineTo(Math.cos(angle)*r,Math.sin(angle)*r);else ctx.moveTo(Math.cos(angle)*r,Math.sin(angle)*r);
    }
    ctx.closePath();
  }else if(batch.shape==='snowflake'){
    ctx.strokeStyle=grad;ctx.lineWidth=.055;
    for(let i=0;i<6;i++){
      ctx.save();ctx.rotate(i*Math.PI/3);
      ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,-.48);
      for(const y of [-.22,-.33]){ctx.moveTo(-.12,y-.09);ctx.lineTo(0,y);ctx.lineTo(.12,y-.09);}
      ctx.stroke();ctx.restore();
    }
    ctx.beginPath();
  }else if(batch.shape==='heart'){
    ctx.moveTo(0,.45);ctx.bezierCurveTo(-.15,.22,-.75,-.10,-.40,-.38);
    ctx.bezierCurveTo(-.20,-.56,-.03,-.33,0,-.22);
    ctx.bezierCurveTo(.12,-.55,.48,-.52,.49,-.23);ctx.bezierCurveTo(.52,0,.18,.28,0,.45);
  }else if(batch.shape==='gift'){
    ctx.fillRect(-.46,-.44,.92,.88);ctx.fillStyle='#efe4bc';
    ctx.fillRect(-.06,-.44,.12,.88);ctx.fillRect(-.46,-.08,.92,.12);
  }else if(batch.shape==='bell'){
    ctx.moveTo(-.48,.33);ctx.bezierCurveTo(-.27,.1,-.38,-.44,0,-.44);
    ctx.bezierCurveTo(.38,-.44,.27,.1,.48,.33);ctx.closePath();
    ctx.moveTo(.10,.36);ctx.arc(0,.36,.10,0,Math.PI);
  }else if(batch.shape==='pinecone'){
    ctx.moveTo(0,.49);ctx.bezierCurveTo(-.55,.25,-.68,-.44,0,-.48);
    ctx.bezierCurveTo(.68,-.44,.55,.25,0,.49);ctx.fill();
    ctx.strokeStyle='#4a433a';ctx.lineWidth=.018;
    for(const y of [-.25,-.06,.12]){ctx.beginPath();ctx.moveTo(-.32,y);ctx.quadraticCurveTo(0,y+.22,.32,y);ctx.stroke();}
    ctx.beginPath();
  }else if(batch.shape==='icicle'||batch.shape==='finial'){
    const end=batch.shape==='icicle'?.52:.46;
    ctx.moveTo(0,-.48);ctx.bezierCurveTo(.8,-.4,.4,.15,0,end);ctx.bezierCurveTo(-.4,.15,-.8,-.4,0,-.48);
  }else ctx.ellipse(0,0,.5,.46,0,0,2*Math.PI);
  ctx.fill();
  ctx.fillStyle='#8c958c';ctx.fillRect(-.09,-.52,.18,.09);
  return canvas.toDataURL('image/png');
}

export function manualEntry({draft,host,save,changed,escape,option,busy}){
  const formState=draft.batchForm;
  document.dispatchEvent(new CustomEvent('batch-preview',{detail:null}));
  const rows=draft.batches.map(batch=>
    '<li><span class="batch-chip" style="background:'+batch.color+'"></span><span>'+escape(batch.name)+' · '+finishes[batch.finish||"satin"]+' · '+batch.marks.length+tr(' шт. · ')+fmt(batch.width)+' × '+fmt(batch.height)+tr(' см</span>')+
    '<button type="button" class="button plain" data-batch="'+batch.id+tr('">Изменить</button></li>')).join('');
  host.innerHTML=tr('<h2>Партии украшений</h2>')+
    (rows?'<ul class="batch-list">'+rows+'</ul>':'')+'<button type="button" class="button plain" id="new-batch" '+(formState?'hidden':'')+tr('>Добавить партию</button>')+
    (formState?tr('<div id="sample"></div><form class="batch-form" id="batch-form" aria-label="Партия украшений"><div class="wiz-fields">')+
    tr('<label>Форма<select name="shape">')+Object.entries(shapes).map(([v,n])=>option(v,n,v===formState.shape)).join('')+'</select></label>'+
    tr('<label>Цвет<input name="color" list="batch-colors" type="color" value="')+formState.color+'"></label><datalist id="batch-colors">'+Object.keys(colors).map(color=>option(color,colors[color],false)).join('')+'</datalist>'+
    tr('<label class="wide">Покрытие<select name="finish">')+Object.entries(finishes).map(([v,n])=>option(v,n,v===formState.finish)).join('')+'</select></label>'+
    tr('<label><span id="batch-width-label">Ширина, см</span><input name="width" type="number" step=".1" min=".1" max="100" required value="')+escape(formState.width)+'"></label>'+
    tr('<label>Высота с ушком, см<input name="height" type="number" step=".1" min=".1" max="150" value="')+escape(formState.height)+'"></label>'+
    tr('<label>Количество, шт.<input name="quantity" type="number" step="1" min="1" max="300" required value="')+escape(formState.quantity)+'"></label>'+
    tr('<label>Название (по желанию)<input name="name" maxlength="52" value="')+escape(formState.name)+'"></label></div>'+
    tr('<p class="wiz-help">Пустое поле высоты — оценка по форме. Каждый экземпляр получит свой номер и подвес.</p>')+
    '<div class="wiz-actions"><button type="submit" class="button primary">'+(formState.id?tr('Сохранить партию'):tr('Добавить в набор'))+'</button>'+
    tr('<button type="button" class="button plain" id="close-batch">Отмена</button>')+
    (formState.id?tr('<button type="button" class="button plain" id="remove-batch">Убрать партию</button>'):'')+'</div></form>':'');
  initLengths(host);
  if(busy){for(const el of host.querySelectorAll('button,input,select'))el.disabled=true;return;}
  const $=id=>document.getElementById(id);
  const open=state=>{draft.batchForm=state;void save();manualEntry({draft,host,save,changed,escape,option,busy});$('batch-form')?.elements.shape.focus();};
  $('new-batch').onclick=()=>open(blank());
  for(const button of host.querySelectorAll('[data-batch]'))button.onclick=()=>{
    const b=draft.batches.find(batch=>batch.id===button.dataset.batch);
    open({id:b.id,shape:b.shape,finish:b.finish,color:b.color,name:b.userName || '',width:b.width,height:b.enteredHeight || '',quantity:b.marks.length});
  };
  if(!formState)return;
  const form=$('batch-form');
  const updateLabels=()=>{
    $('batch-width-label').textContent=roundBall(form.elements.shape.value)?tr('Диаметр, см'):tr('Ширина, см');
    form.elements.height.placeholder='≈ '+shown(Math.min(150,autoHeight(form.elements.shape.value,readLength(form.elements.width)||6)));
  };
  const preview=()=>{
    const f=form.elements;
    const width=Math.min(100,Math.max(.1,readLength(f.width)||6));
    const height=Math.min(150,Math.max(.1,readLength(f.height)||autoHeight(f.shape.value,width)));
    document.dispatchEvent(new CustomEvent('batch-preview',{detail:{shape:f.shape.value,color:f.color.value,finish:f.finish.value,width,height}}));
  };
  updateLabels();preview();
  const metric=input=>input.value?String(readLength(input)):'';
  form.oninput=()=>{Object.assign(formState,Object.fromEntries(new FormData(form)),{width:metric(form.elements.width),height:metric(form.elements.height)});updateLabels();preview();void save();};
  $('close-batch').onclick=()=>open(null);
  if($('remove-batch'))$('remove-batch').onclick=()=>{
    const batch=draft.batches.find(b=>b.id===formState.id);
    const removed=new Set(batch.marks.map(m=>m.id));
    for(const photo of draft.photos)for(const m of photo.marks)if(removed.has(m.duplicateOf))delete m.duplicateOf;
    draft.batches=draft.batches.filter(b=>b!==batch);
    draft.batchForm=null;
    changed();
  };
  form.onsubmit=e=>{
    e.preventDefault();
    const f=form.elements,quantity=f.quantity.valueAsNumber;
    let batch=draft.batches.find(b=>b.id===formState.id);
    if(!batch){batch={id:'b'+draft.nextId,manual:true,marks:[]};draft.batches.push(batch);}
    const shape=f.shape.value,color=f.color.value,userName=f.name.value.trim();
    const name=userName || shapes[shape]+(colors[color]?' · '+colors[color]:'');
    Object.assign(batch,{shape,finish:f.finish.value,color,name,userName,width:readLength(f.width),enteredHeight:metric(f.height),
      height:f.height.value ? readLength(f.height) : Math.min(150,autoHeight(shape,readLength(f.width)))});
    // Trim from the end without reusing IDs. Keep all surviving instance edits.
    const removed=new Set(batch.marks.splice(quantity).map(m=>m.id));
    if(removed.size)for(const p of draft.photos)for(const m of p.marks)if(removed.has(m.duplicateOf))delete m.duplicateOf;
    while(batch.marks.length<quantity)batch.marks.push({id:draft.nextId++});
    for(const mark of batch.marks)mark.name=name;
    draft.batchForm=null;draft.photoId=batch.id;
    changed();
  };
}
