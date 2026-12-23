import words from './translations.js';
const {language='ru',us=false,measures=text=>text}=globalThis.podves||{};
export {language,us};
const column={en:0,es:1}[language];
const phrases=/[а-яА-ЯёЁ]+(?:[а-яА-ЯёЁ0-9A-Za-z.,:?! ·«»()№%–—/+_\-× ]*[а-яА-ЯёЁ])?/g;
export function tr(source){
  let text=column===undefined?source:source.replace(phrases,key=>words[key]?.[column]??key);
  if(language==='en')text=text.replaceAll('»','”').replaceAll('«','“');
  return measures(text);
}

// The model, project files and range sliders always use centimeters.
export function shown(cm){
  return us && cm!=='' ? Number((Number(cm)/2.54).toFixed(2)) : cm;
}
export function fmt(cm){
  return Number(shown(cm)).toLocaleString(language,{useGrouping:false,maximumFractionDigits:us?2:3});
}
export function total(meters){
  return (us?meters/.3048:meters).toLocaleString(language,{maximumFractionDigits:us?2:3,useGrouping:false});
}
export function readLength(input){
  if(!us || input.type==='range')return input.valueAsNumber;
  const n=input.valueAsNumber;
  if(n===shown(input.dataset.cm))return Number(input.dataset.cm);
  const cm=Number((n*2.54).toFixed(4));
  if(n===Number(input.min)&&input.min)return Number(input.dataset.minCm);
  if(n===Number(input.max)&&input.max)return Number(input.dataset.maxCm);
  return cm;
}
export function writeLength(input,cm){
  input.dataset.cm=cm;
  input.value=shown(cm);
}
export function configure(input,min,max,cm){
  input.step='any';
  input.dataset.minCm=min;
  input.dataset.maxCm=max;
  if(min!=='')input.min=shown(min);
  if(max!=='')input.max=shown(max);
  writeLength(input,cm);
}
export function initLengths(container){
  for(const field of container.querySelectorAll('input[type=number]:not([name=quantity]):not([id^=mark-])')){
    configure(field,field.min,field.max,field.value);
  }
}
