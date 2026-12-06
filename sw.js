/* Content-addressed game downloads. Firebase and player saves are never cached. */
'use strict';
const BASE=new URL(self.registration.scope), PREFIX='daishugo-data:'+BASE.pathname;
const DATA=PREFIX+':blobs-v1',META=PREFIX+':meta-v1';
const key=name=>new URL('__daishugo__/'+name,BASE).href;
const blobKey=hash=>key('sha256/'+hash);
async function readMeta(name){const r=await(await caches.open(META)).match(key(name));return r?await r.json():null;}
async function writeMeta(name,value){await(await caches.open(META)).put(key(name),new Response(JSON.stringify(value),{headers:{'Content-Type':'application/json'}}));}
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
let downloading=null;
async function download(send){
 const response=await fetch(new URL('data-manifest.json',BASE),{cache:'no-store'});
 if(!response.ok)throw Error('データ一覧を取得できませんでした。');
 const manifest=await response.json();
 if(manifest.schema!==1||!Array.isArray(manifest.files)||!manifest.files.length)throw Error('データ一覧の形式が不正です。');
 const seen=new Set();
 for(const f of manifest.files){const url=new URL(f.path,BASE);if(url.origin!==BASE.origin||!url.pathname.startsWith(BASE.pathname)||url.search||url.hash||seen.has(url.pathname)||!/^([a-f0-9]{64})$/.test(f.sha256)||!Number.isSafeInteger(f.size)||f.size<0)throw Error('データ一覧を確認してください。');seen.add(url.pathname);}
 const cache=await caches.open(DATA),total=manifest.files.reduce((n,f)=>n+f.size,0);
 let done=0,downloaded=0,reused=0;
 for(const f of manifest.files){
  const requestKey=blobKey(f.sha256);
  if(await cache.match(requestKey)){reused++;done+=f.size;}
  else{
   send({type:'progress',done,total,file:f.path,downloaded,reused});
   const r=await fetch(new URL(f.path,BASE),{cache:'no-store'});
   if(!r.ok||r.type==='opaque')throw Error(f.path+' を取得できませんでした。');
   const bytes=await r.arrayBuffer();
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
   if(bytes.byteLength!==f.size||hash!==f.sha256)throw Error('更新中のデータを検出しました。少し待って再試行してください。');
   const headers=new Headers(r.headers);headers.delete('content-encoding');headers.delete('content-length');
   await cache.put(requestKey,new Response(bytes,{status:200,headers}));done+=f.size;downloaded++;
  }
  send({type:'progress',done,total,file:f.path,downloaded,reused});
 }
 // Commit only after every file is verified. Failed attempts leave the last release active.
 const previous=await readMeta('active');
 await writeMeta('active',manifest);
 send({type:'done',revision:manifest.revision,changed:previous?.revision!==manifest.revision,downloaded,reused,total});
 // Keep assets used by open pages; remove retired data only when no client needs it.
 const clients=await self.clients.matchAll({includeUncontrolled:true,type:'window'});
 const keep=new Set(manifest.files.map(f=>f.sha256));
 for(const client of clients){const pinned=await readMeta('client/'+client.id);for(const f of pinned?.files||[])keep.add(f.sha256);}
 for(const request of await cache.keys()){const hash=new URL(request.url).pathname.split('/').at(-1);if(!keep.has(hash))await cache.delete(request);}
}
self.addEventListener('message',event=>{
 const port=event.ports[0],send=data=>port?.postMessage(data);
 if(event.data?.type==='STATUS'){event.waitUntil(readMeta('active').then(m=>send({type:'status',ready:!!m,revision:m?.revision})));return;}
 if(event.data?.type!=='DOWNLOAD')return;
 if(downloading){send({type:'error',message:'別の画面でダウンロード中です。完了後に再試行してください。'});return;}
 downloading=download(send).catch(e=>send({type:'error',message:e.name==='QuotaExceededError'?'保存容量が不足しています。端末の空き容量を増やして再試行してください。':e.message})).finally(()=>{downloading=null;});
 event.waitUntil(downloading);
});
async function serve(event){
 const req=event.request,url=new URL(req.url),meta=await readMeta('active');
 if(!meta)return fetch(req);
 let manifest=meta;
 if(req.mode==='navigate'){
  if(event.resultingClientId)await writeMeta('client/'+event.resultingClientId,meta);
 }else if(event.clientId){
  const pinned=await readMeta('client/'+event.clientId);
  manifest=pinned||meta;
  if(!pinned)await writeMeta('client/'+event.clientId,manifest);
 }
 const entry=manifest.files.find(f=>new URL(f.path,BASE).pathname===url.pathname||(url.pathname===BASE.pathname&&f.path==='index.html'));
 if(!entry)return fetch(req);
 const cached=await(await caches.open(DATA)).match(blobKey(entry.sha256));
 if(!cached)return fetch(req);
 const range=req.headers.get('range');
 if(!range)return cached;
 const m=/^bytes=(\d*)-(\d*)$/.exec(range);if(!m)return new Response(null,{status:416});
 const bytes=await cached.arrayBuffer(),size=bytes.byteLength;
 let start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2])),end=m[1]?(m[2]?Math.min(size-1,Number(m[2])):size-1):size-1;
 if(start>end||start>=size)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
 const headers=new Headers(cached.headers);headers.set('Content-Range',`bytes ${start}-${end}/${size}`);headers.set('Content-Length',String(end-start+1));headers.set('Accept-Ranges','bytes');
 return new Response(bytes.slice(start,end+1),{status:206,headers});
}
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==BASE.origin||!url.pathname.startsWith(BASE.pathname)||url.pathname.endsWith('/sw.js')||url.pathname.endsWith('/data-manifest.json')||url.pathname.includes('/__daishugo__/'))return;
 event.respondWith(serve(event));
});
