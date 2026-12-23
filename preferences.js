// Runs before the planner and is shared by the assembly guide and offline copies.
(() => {
  const language=document.documentElement.lang;
  const url=new URL(location.href);
  const offline=Boolean(globalThis.PODVES_MANUAL_ONLY);
  const get=key=>{try{return localStorage.getItem('podves-'+key)}catch{return null}};
  const set=(key,value)=>{try{localStorage.setItem('podves-'+key,value)}catch{}};
  const region=navigator.language.split('-').at(-1).toUpperCase();
  const system=url.searchParams.get('units')||get('units')||(region==='US'?'us':'metric');
  const us=system==='us';
  const base=new URL(language==='ru'?'./':'../',url);
  const page=lang=>new URL(lang==='ru'?'./':lang+'/',base);
  const preferred=get('language')||({ru:'ru',es:'es'}[navigator.language.split('-')[0]]||'en');
  if(!offline && language==='ru' && ['es','en'].includes(preferred) && !url.searchParams.has('lang')){
    const next=page(preferred);
    location.replace(next.href+location.search+location.hash);
    return;
  }
  const format=n=>n.toLocaleString(language,{maximumFractionDigits:2,useGrouping:false});
  // Only for fixed copy and labels. Project values and user text never pass through here.
  function measures(text){
    if(!us)return text;
    return text.replaceAll('сантиметрах','дюймах').replace(/[АA]4/g,'Letter')
      .replace(/100\s*(?:мм|mm)/g,'4 in')
      .replace(/43 × 59(?=\s*(?:см|cm))/g,'43 cm × 59')
      .replace(/(\d+(?:[.,]\d+)?)\s*(см|cm|м|m)(?!\p{L})/gu,
        (_,n,u)=>u.length===1?format(parseFloat(n.replace(',','.'))/.3048)+' ft':format(parseFloat(n.replace(',','.'))/2.54)+' in')
      .replace(/(?<!\p{L})(?:см|cm)(?!\p{L})/gu,'in')
      .replace(/(?<!\p{L})(?:м|m)(?!\p{L})/gu,'ft').replace(/\bin in\b/g,'in inches');
  }
  globalThis.podves={us,language,measures};
  document.addEventListener('DOMContentLoaded',()=>{
    const languages=document.querySelector('#language'),units=document.querySelector('#units');
    const [languageLabel,unitsLabel]={
      ru:['Язык','Единицы измерения'],en:['Language','Measurement units'],es:['Idioma','Unidades de medida']
    }[language];
    languages.setAttribute('aria-label',languageLabel);
    units.setAttribute('aria-label',unitsLabel);
    languages.value=language;
    for(const option of languages.options){
      if(option.value!==language)option.textContent={ru:'Русский',en:'English',es:'Español'}[option.value];
    }
    languages.hidden=offline;
    units.value=us?'us':'metric';
    if(us){
      const root=document.querySelector('#welcome')||document.querySelector('main');
      const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
      while(walker.nextNode()){
        const node=walker.currentNode;
        if(!node.parentElement.closest('script,style,select') && /см|cm|[АA]4|\d\s*[мm]/.test(node.data))node.data=measures(node.data);
      }
      for(const el of document.querySelectorAll('.num-wrap > span,.coords label > span,.plan-stamp,.range-ends > span')){
        el.textContent=measures(el.textContent);
      }
      for(const el of document.querySelectorAll('main svg[aria-label],#drop-slider'))el.ariaLabel=measures(el.ariaLabel);
    }
    async function change(){
      const lang=languages.value;
      const next=offline?new URL(location.href):page(lang);
      next.hash=location.hash;
      if(globalThis.podves.beforeChange && !await globalThis.podves.beforeChange(next)){
        const [languageLabel,unitsLabel]={
      ru:['Язык','Единицы измерения'],en:['Language','Measurement units'],es:['Idioma','Unidades de medida']
    }[language];
    languages.setAttribute('aria-label',languageLabel);
    units.setAttribute('aria-label',unitsLabel);
    languages.value=language;
    for(const option of languages.options){
      if(option.value!==language)option.textContent={ru:'Русский',en:'English',es:'Español'}[option.value];
    }units.value=system;return;
      }
      if(lang!==language)set('language',lang);
      if(lang==='ru')next.searchParams.set('lang','ru');
      set('units',units.value);
      if(get('units')!==units.value)next.searchParams.set('units',units.value);
      else next.searchParams.delete('units');
      if(next.pathname===location.pathname&&next.search===location.search){
        history.replaceState(null,'',next);
        location.reload();
      }
      else location.assign(next);
    }
    languages.onchange=units.onchange=change;
  });
})();
