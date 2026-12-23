import {tr} from './units.js';
// The landscape is painted once per resize or lighting change, independently of WebGL.
const moods=[
  {name:tr('Лунный свет'),sky:['#050c1f','#0f2549','#416d9a','#ecbfaa'],snow:'#a6c8eb',rock:'#20375c',lights:[0xe6f4ff,0x82bdff]},
  {name:tr('Закат'),sky:['#180e24','#532444','#c36558','#ffcd88'],snow:'#ffceb4',rock:'#502937',lights:[0xffcb82,0xff7840]},
  {name:tr('Сияние'),sky:['#041427','#0b3249','#188e93','#afecd6'],snow:'#97e9f4',rock:'#184452',lights:[0xacffed,0x9a8bff]}
];

function paint(canvas,theme){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  const scale=Math.min(devicePixelRatio,2);
  canvas.width=w*scale;canvas.height=h*scale;
  const c=canvas.getContext('2d');
  c.scale(scale,scale);
  let seed=739;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const {sky,snow,rock}=moods[theme];
  const studio=canvas.parentElement.id==='stage';
  const focus=(studio||w<760) ? .5 : .73;
  const gradient=c.createLinearGradient(0,0,0,h);
  sky.forEach((v,i)=>gradient.addColorStop([0,.42,.77,1][i],v));
  c.fillStyle=gradient;c.fillRect(0,0,w,h);
  function light(x,y,r,color,strength=1){
    const glow=c.createRadialGradient(x,y,0,x,y,r);
    glow.addColorStop(0,color);glow.addColorStop(1,color+'00');
    c.globalAlpha=strength;c.fillStyle=glow;c.fillRect(x-r,y-r,2*r,2*r);c.globalAlpha=1;
  }
  light(w*focus,h*.45,h*.55,snow,.24);
  if(theme===2){
    for(let i=0;i<w;i+=2){
      const y=h*(.33+.11*Math.sin(i/w*8)+.055*Math.sin(i/w*17));
      const g=c.createLinearGradient(i,y-h*.28,i,y+h*.08);
      g.addColorStop(0,'#868aff00');g.addColorStop(.8,'#48ffc7');g.addColorStop(1,'#27afc000');
      c.globalAlpha=.12+.14*rnd();c.fillStyle=g;c.fillRect(i,y-h*.28,2,h*.36);
    }
    c.globalAlpha=1;
  }
  for(let i=0;i<w*h/1250;i++){
    const x=rnd()*w,y=rnd()*h*.86,r=.25+rnd()**5*1.25;
    c.fillStyle='rgba(235,249,255,'+(.18+rnd()*.74)+')';
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
    if(r>1.3)light(x,y,r*6,snow,.55);
  }
  const poly=(color,...p)=>{
    c.fillStyle=color;c.beginPath();c.moveTo(...p[0]);for(const pt of p.slice(1))c.lineTo(...pt);c.closePath();c.fill();
  };
  // Fractal ridgelines with a cut of reflected snow on each summit.
  function ridge(a,b,noise){
    if(b[0]-a[0]<3)return [a];
    const mid=[(a[0]+b[0])/2,(a[1]+b[1])/2+(rnd()-.5)*noise];
    return ridge(a,mid,noise*.62).concat(ridge(mid,b,noise*.62));
  }
  for(let j=0;j<3;j++){
    const n=Math.max(5,Math.round(w/145));
    const base=h*(.87+.045*j);
    c.globalAlpha=[.36,.62,.94][j];
    for(let i=-1;i<n+1;i++){
      const left=w*(i-j*.24)/n,right=left+w/n,peak=left+w/n*(.24+.52*rnd());
      const high=base-h*(.06+rnd()*.155)*(studio?.64:1);
      const points=[...ridge([left,base],[peak,high],h*.044),...ridge([peak,high],[right,base],h*.05),[right,base]];
      poly(j===2?'#0c1932':rock,...points,[right,h],[left,h]);
      if(j<2){
        const edge=points.filter(([x,y])=>y<high+(base-high)*.54&&x<=peak);
        poly(snow,...edge,[peak+(right-peak)*.14,high+(base-high)*.4],[peak-(peak-left)*.24,high+(base-high)*.27]);
      }
    }
    c.globalAlpha=1;
  }
  function pine(x,y,size){
    for(let j=0;j<11;j++){
      const r=size*(.031+j*.014),top=y-size*(1-j*.083);
      poly('#050f21',[x,top],[x-r,top+size*.185],[x,top+size*.144],[x+r,top+size*.185]);
    }
  }
  for(let x=0;x<w;x+=2+rnd()*3){
    const y=h*(.97+.026*Math.sin(x/w*13));
    c.fillStyle='#050f21';c.fillRect(x,y-2,6,h);
    pine(x,y,h*(.018+rnd()**3*.102));
  }
  for(let i=0;i<(studio?54:114);i++){
    const x=rnd()*w,y=h*(.90+Math.sin(x/w*13)*.026+rnd()*.045);
    light(x,y,2+rnd()*6,'#ffb566',.45);
    c.fillStyle='#ffe6b4';c.fillRect(x,y,.8+rnd()*2,1.5);
  }
  if(!studio){
    const shade=w<760?c.createLinearGradient(0,0,0,h):c.createLinearGradient(0,0,w*.72,0);
    shade.addColorStop(0,'#050d20e0');shade.addColorStop(.55,'#050d2090');shade.addColorStop(1,'#050d2000');
    c.fillStyle=shade;c.fillRect(0,0,w,h);
    for(const side of [0,1])for(let i=0;i<32;i++){
      const offset=rnd()*.18;
      pine((side?1-offset:offset)*w,h,h*(.09+(.18-offset)*rnd()*1.75));
    }
  }
}

export function winter(scene){
  let theme=0;
  const skies=[...document.querySelectorAll('.winter-sky')];
  const observer=new ResizeObserver(entries=>entries.forEach(e=>paint(e.target,theme)));
  skies.forEach(c=>observer.observe(c));
  function choose(index){
    theme=index;
    document.body.dataset.light=index;
    scene.light(...moods[index].lights);
    skies.forEach(c=>paint(c,theme));
    for(const b of document.querySelectorAll('[data-mood]'))b.setAttribute('aria-pressed',Number(b.dataset.mood)===index);
    for(const label of document.querySelectorAll('.mood-name'))label.textContent=moods[index].name;
  }
  for(const picker of document.querySelectorAll('.moods')){
    for(const [i,m] of moods.entries()){
      const button=document.createElement('button');
      button.dataset.mood=i;button.title=m.name;button.setAttribute('aria-label',m.name);
      button.style.setProperty('--swatch','linear-gradient(145deg,'+m.sky.slice(1).reverse().join(',')+')');
      button.onclick=()=>choose(i);
      picker.append(button);
    }
  }
  choose(2);
  const spinButtons=document.querySelectorAll('.turn');
  const spin=on=>{
    scene.spin(on);
    for(const b of spinButtons){
      b.setAttribute('aria-pressed',on);
      b.setAttribute('aria-label',on?tr('Остановить вращение'):tr('Вращать ёлку'));
      b.title=b.getAttribute('aria-label');
    }
  };
  spinButtons.forEach(b=>b.onclick=()=>spin(b.getAttribute('aria-pressed')!=='true'));
  document.getElementById('scene').addEventListener('pointerdown',()=>spin(false));
  spin(false);
  return ()=>spin(false);
}
