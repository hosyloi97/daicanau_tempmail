// No message, credential or API response is cached. Network only.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{if(e.request.mode==='navigate')e.respondWith(fetch(e.request).catch(()=>new Response('<!doctype html><html><meta charset="utf-8"><title>Offline</title><p>Daicanau Mail is offline. Please reconnect.</p></html>',{headers:{'content-type':'text/html;charset=utf-8'}})))});
