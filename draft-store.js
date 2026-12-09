// One atomic transaction keeps a draft and its newly added or removed pictures together.
// Layout edits only write the small draft record, so slider changes never copy the photos.
export async function openDraftStore() {
  const request = indexedDB.open(globalThis.PODVES_MANUAL_ONLY ? 'podves-manual-project' : 'podves-photo-project',1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore('draft');
    request.result.createObjectStore('images');
  };
  const db = await new Promise((resolve,reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const result = request => new Promise((resolve,reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  let version=0;
  // Keep failed image writes available for the next save, e.g. after quota recovery.
  const pendingImages=new Map();
  return {
    async read() {
      const tx=db.transaction(['draft','images']);
      const draft = await result(tx.objectStore('draft').get('current'));
      const images = new Map();
      version=draft?.storageVersion || 0;
      if (draft) {
        const store = tx.objectStore('images');
        await Promise.all(draft.photos.map(async photo => {
          images.set(photo.id, await result(store.get(photo.id)));
        }));
      }
      return {draft,images};
    },
    save(draft, added, removed) {
      if(added)pendingImages.set(added.id,added.data);
      if(removed)pendingImages.set(removed,null);
      return commit(draft,new Map(pendingImages),false);
    },
    replace(draft,images) {
      return commit(draft,images,true);
    }
  };
  function commit(draft,writes,replace) {
      const snapshot=structuredCopy(draft);
      const tx = db.transaction(['draft','images'],'readwrite');
      const docs=tx.objectStore('draft'), current=docs.get('current');
      let conflict=false;
      current.onsuccess=()=>{
        // IDB serializes read-write transactions. Detect a newer edit in another tab
        // inside this same transaction before replacing either metadata or pictures.
        if((current.result?.storageVersion || 0)!==version){conflict=true;tx.abort();return;}
        snapshot.storageVersion=version+1;
        docs.put(snapshot,'current');
        if(replace)tx.objectStore('images').clear();
        for(const [id,data] of writes){
          if(data===null)tx.objectStore('images').delete(id);
          else tx.objectStore('images').put(data,id);
        }
      };
      return new Promise((resolve,reject) => {
        tx.oncomplete = () => {
          version=snapshot.storageVersion;
          if(replace)pendingImages.clear();
          else for(const [id,data] of writes)if(pendingImages.get(id)===data)pendingImages.delete(id);
          resolve();
        };
        tx.onabort = () => reject(conflict ? new Error('conflict') : tx.error);
      });
    }
}

// The LAN entry point can be plain HTTP, where some browsers omit structuredClone.
function structuredCopy(value) {
  return typeof structuredClone==='function' ? structuredClone(value) : JSON.parse(JSON.stringify(value));
}
