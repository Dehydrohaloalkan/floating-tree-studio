const published=location.origin==='https://dehydrohaloalkan.github.io';
const repositoryRoute='https://api.github.com/repos/Dehydrohaloalkan/floating-tree-studio/contents/recognition-endpoint.json';
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function requestJSON(url,options,timeout){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),timeout);
  try{
    const response=await fetch(url,{...options,signal:controller.signal,cache:'no-store'});
    return {status:response.status,data:await response.json()};
  }finally{clearTimeout(timer);}
}

async function recognitionEndpoint(useRepository){
  if(!published)return '/api/recognize';
  const route=useRepository ? new URL(repositoryRoute) : new URL('./recognition-endpoint.json',import.meta.url);
  // A Pages edge can cache the old filename through a tunnel rotation.
  route.searchParams.set('t',String(Date.now()));
  const headers=useRepository ? {Accept:'application/vnd.github.raw+json'} : {};
  const {status,data}=await requestJSON(route,{headers},6000);
  if(status!==200)throw new Error('Адрес распознавания временно недоступен.');
  const endpoint=new URL(data.url);
  if(!/^[a-z0-9-]+(?:\.app)?\.lhr\.life$/.test(endpoint.hostname) ||
     endpoint.protocol!=='https:' || endpoint.pathname!=='/api/recognize' ||
     endpoint.username || endpoint.password || endpoint.port || endpoint.search || endpoint.hash){
    throw new Error('Адрес распознавания настроен неверно.');
  }
  return endpoint.href;
}

function post(endpoint,body,timeout){
  return requestJSON(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)},timeout);
}

// Check the route without an image. Repeat only these inexpensive status
// requests when a relay closes the connection or its address changes.
export async function recognizePhoto(photo,image,save,onPending){
  let endpoint;
  const job=photo.job || Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
  async function check(){
    for(let attempt=0;attempt<3;attempt++){
      try{
        endpoint??=await recognitionEndpoint(attempt===1);
        const reply=await post(endpoint,{job},8000);
        if(reply.data?.status==='unknown' || reply.data?.status==='pending' ||
           Array.isArray(reply.data?.items) || typeof reply.data?.error==='string')return reply;
      }catch{/* Retry status via an updated route. */}
      endpoint=null;
      if(attempt===1)await pause(1500);
    }
    throw new Error('Нет связи с сервером распознавания. Фото осталось в браузере. Попробуйте ещё раз.');
  }
  let reply=await check();
  if(reply.status===404 && reply.data.status==='unknown'){
    photo.job=job;
    await save();
    try{
      reply=await post(endpoint,{job,image},180000);
      if(reply.data?.status!=='pending' && !Array.isArray(reply.data?.items) && !reply.data?.error)throw new Error();
    }catch{
      endpoint=null;
      // Relays can acknowledge a slow upload after the client disconnects.
      // Poll briefly, and keep the same token even if the user retries later.
      const grace=Date.now()+45000;
      do{
        reply=await check();
        if(reply.status!==404)break;
        await pause(2500);
      }while(Date.now()<grace);
    }
  }
  const deadline=Date.now()+150000;
  if(reply.status===202)onPending();
  while(reply.status===202 && reply.data.status==='pending' && Date.now()<deadline){
    await pause(2500);
    reply=await check();
  }
  if(reply.status===202)throw new Error('Фото ещё обрабатывается. Откройте проверку ещё раз, чтобы получить результат.');
  if(reply.status===404)throw new Error('Сервер пока не подтвердил загрузку. Фото осталось в браузере. Нажмите «Продолжить распознавание».');
  delete photo.job;
  if(reply.status!==200 || !Array.isArray(reply.data.items))throw new Error(reply.data.error || 'Сервис распознавания временно недоступен.');
  return reply.data.items;
}
