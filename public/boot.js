// Load the versioned module graph and surface a useful error if any asset is stale
// or missing. This script intentionally has no static module imports.
(async()=>{
 try{await import('/app.js?v=3.0')}
 catch(error){
  console.error('Daicanau Mail boot failed:',error);
  const app=document.getElementById('app');if(!app)return;
  const wrapper=document.createElement('div');wrapper.className='boot';
  const title=document.createElement('h1');title.textContent='Daicanau Mail';
  const note=document.createElement('p');
  const en=document.documentElement.lang==='en';
  note.textContent=en?'Unable to load the website. The application files may be outdated or missing.':'Không thể tải website. Có thể các file ứng dụng chưa đồng bộ phiên bản.';
  const retry=document.createElement('button');retry.type='button';retry.className='btn primary';retry.textContent=en?'Reload':'Tải lại trang';retry.onclick=()=>location.reload();
  wrapper.append(title,note,retry);app.replaceChildren(wrapper);
 }
})();
