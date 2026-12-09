// One atomic transaction keeps a draft and its newly added or removed pictures together.
// Layout edits only write the small draft record, so slider changes never copy the photos.
export async function openDraftStore() {
  const request = indexedDB.open('podves-photo-project', 1);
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
      const draft = await result(db.transaction('draft').objectStore('draft').get('current'));
      const images = new Map();
      version=draft?.storageVersion || 0;
      if (draft) {
        const store = db.transaction('images').objectStore('images');
        await Promise.all(draft.photos.map(async photo => {
          images.set(photo.id, await result(store.get(photo.id)));
        }));
      }
      return {draft,images};
    },
    save(draft, added, removed) {
      if(added)pendingImages.set(added.id,added.data);
      if(removed)pendingImages.set(removed,null);
      const writes=new Map(pendingImages),snapshot=structuredCopy(draft);
      const tx = db.transaction(['draft','images'],'readwrite');
      const docs=tx.objectStore('draft'), current=docs.get('current');
      let conflict=false;
      current.onsuccess=()=>{
        // IDB serializes read-write transactions. Detect a newer edit in another tab
        // inside this same transaction before replacing either metadata or pictures.
        if((current.result?.storageVersion || 0)!==version){conflict=true;tx.abort();return;}
        snapshot.storageVersion=version+1;
        docs.put(snapshot,'current');
        for(const [id,data] of writes){
          if(data===null)tx.objectStore('images').delete(id);
          else tx.objectStore('images').put(data,id);
        }
      };
      return new Promise((resolve,reject) => {
        tx.oncomplete = () => {
          version=snapshot.storageVersion;
          for(const [id,data] of writes)if(pendingImages.get(id)===data)pendingImages.delete(id);
          resolve();
        };
        tx.onabort = () => reject(conflict ? new Error('conflict') : tx.error);
      });
    }
  };
}

// The LAN entry point can be plain HTTP, where some browsers omit structuredClone.
function structuredCopy(value) {
  return typeof structuredClone==='function' ? structuredClone(value) : JSON.parse(JSON.stringify(value));
}
