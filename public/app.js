import {findCodes} from './otp.js';
const $ = id => document.getElementById(id);
let user=null, domains=[], active=null, messages=[], page=0, hasMore=false, selected=null, dialogMode='create', busy=false, seq=0, detailSeq=0;
let toastTimer;
function toast(text){$('toast').textContent=text;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),3500)}
async function api(path, options={}){
  const response=await fetch('/api'+path,{credentials:'same-origin',...options,headers:{...(options.body?{'content-type':'application/json'}:{}),...options.headers}});
  let data;try{data=await response.json()}catch{throw new Error('Không thể kết nối máy chủ.')}
  if(!response.ok){const error=new Error(data.error||'Có lỗi xảy ra.');error.status=response.status;throw error}
  return data;
}
const post=(p,b)=>api(p,{method:'POST',body:JSON.stringify(b)});
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e}
function savePublic(address){try{localStorage.setItem('daicanau_public',address)}catch{}}
function readPublic(){try{return localStorage.getItem('daicanau_public')}catch{return null}}
function clearPublic(){try{localStorage.removeItem('daicanau_public')}catch{}}
function formatDate(v){return new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'short'}).format(new Date(v))}
function renderAccount(loginAvailable){
  $('account').replaceChildren();
  if(user){
    $('account').append(el('span','account-name',user.name));
    const out=el('button','outline','Đăng xuất');out.addEventListener('click',async()=>{try{await post('/logout',{});location.replace('/')}catch(e){toast(e.message)}});$('account').append(out)
  }else{
    const badge=el('span','guest-badge','Khách');badge.prepend(el('i'));const login=el('button','outline','Đăng nhập');login.onclick=()=>showAuth(false);
    $('account').append(badge,login)
  }
  $('privateChoice').querySelector('input').disabled=!user;
}
async function renderMine(){
  const target=$('mine');target.replaceChildren();
  if(!user){target.append(el('p','','Đăng nhập để tạo và quản lý email dành riêng cho m.'));return}
  try{
    const data=await api('/mine');
    if(!data.mailboxes.length)target.append(el('p','','Chưa có email riêng. Tạo email mới để bắt đầu.'));
    for(const box of data.mailboxes){
      const b=el('button','own-box'+(active?.id===box.id?' selected':''),box.address);b.append(el('small','','Riêng tư'));
      b.addEventListener('click',()=>activate(box));target.append(b)
    }
  }catch(e){target.append(el('p','',e.message))}
}
function blankDetail(){selected=null;detailSeq++;const d=el('div','detail-empty');d.append(el('span','','▤'),el('strong','','Chọn một email để đọc'),el('p','','Nội dung thư sẽ hiển thị ở đây.'));$('detail').replaceChildren(d)}
function emptyList(msg='Chưa có thư nào', body='Thư mới sẽ tự động xuất hiện tại đây.'){const l=el('div','empty');l.append(el('div','empty-icon','✉'),el('strong','',msg),el('p','',body));$('list').replaceChildren(l)}
function renderActive(){ 
  $('mailAddress').textContent=active?.address||'Tạo một địa chỉ email';
  const tag=$('visibility');tag.className='tag '+(active?.visibility||'neutral');tag.textContent=active?active.visibility==='private'?'Riêng tư':'Công khai':'Chưa có địa chỉ';
  $('addressNote').textContent=active?active.visibility==='private'?'Chỉ m có quyền đọc thư và sở hữu địa chỉ này.':'Bất kỳ ai biết địa chỉ đều có thể mở và đọc thư.':'Tạo email ngẫu nhiên hoặc tự chọn tên để bắt đầu nhận thư.';
  $('privacyNote').textContent=user?'Địa chỉ riêng tư chỉ thuộc về tài khoản của m.':'Đăng nhập để tạo email riêng tư.';
  $('copy').disabled=!active;$('refresh').disabled=!active;
}
function activate(box){seq++;active=box;page=0;hasMore=false;messages=[];blankDetail();renderActive();if(box.visibility==='public')savePublic(box.address);emptyList('Đang tải…','Đang lấy thư từ máy chủ.');renderMine();refresh()}
function updateStatus(value){$('status').replaceChildren(el('i'),document.createTextNode(' '+value))}
function renderMessages(){
  $('count').textContent=String(messages.length)+(hasMore?'+':'');$('prev').disabled=page===0;$('next').disabled=!hasMore;$('pageNum').textContent='Trang '+(page+1);
  if(!messages.length){emptyList();return}
  $('list').replaceChildren();
  for(const m of messages){
    const b=el('button','message-item'+(m.id===selected?' active':''));const row=el('div','sender-row');row.append(el('span','sender',m.sender),el('span','time',formatDate(m.receivedAt)));
    b.append(row,el('div','subject',m.subject),el('p','preview',m.preview||'Không có văn bản'));
    b.onclick=()=>readMessage(m.id);$('list').append(b)
  }
}
async function refresh(){
  if(!active)return;
  const req=++seq, id=active.id, p=page;$('refresh').disabled=true;updateStatus('Đang đồng bộ');
  try{
    const data=await api('/mailboxes/'+id+'/messages?page='+p);if(req!==seq||active.id!==id)return;
    messages=data.messages;hasMore=data.hasMore;renderMessages();$('syncState').textContent='Đồng bộ tự động mỗi 15 giây · Cập nhật '+new Date().toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit',second:'2-digit'});updateStatus('Đang nhận thư');
  }catch(e){if(req!==seq)return;updateStatus('Chưa đồng bộ');$('syncState').textContent=e.message;if(e.status===404){messages=[];blankDetail();emptyList('Không có quyền truy cập',e.message)}}
  finally{if(req===seq)$('refresh').disabled=false}
}
async function readMessage(id){
  if(!active)return;const mailbox=active.id, req=++detailSeq;selected=id;renderMessages();
  $('detail').replaceChildren(el('div','message-content','Đang đọc thư…'));
  try{
    const {message:m}=await api('/mailboxes/'+mailbox+'/messages/'+id);if(req!==detailSeq||active?.id!==mailbox)return;
    const d=el('div','message-content');d.append(el('h3','',m.subject),el('p','message-meta','Từ: '+m.sender),el('p','message-meta','Gửi đến: '+active.address),el('p','message-meta','Nhận lúc: '+formatDate(m.receivedAt)));
    if(m.attachmentCount)d.append(el('p','message-meta','File đính kèm: '+m.attachmentCount+' (bản này chưa hỗ trợ tải)'));
    const codes=findCodes(m.subject,m.body);if(codes.length){const panel=el('div','otp-panel');panel.append(el('strong','','Mã xác minh'));for(const code of codes){const b=el('button','otp-code',code+'  ▢');b.onclick=async()=>{try{await navigator.clipboard.writeText(code);toast('Đã sao chép mã '+code+' vào clipboard!')}catch{toast('Không thể sao chép tự động.')}};panel.append(b)}d.append(panel)}
    d.append(el('pre','',m.body||'Thư không có nội dung văn bản.'));$('detail').replaceChildren(d);
  }catch(e){if(req===detailSeq)$('detail').replaceChildren(el('div','message-content',e.message))}
}
function visibility(){return document.querySelector('input[name="visibility"]:checked').value}
function showDialog(mode){
  dialogMode=mode;$('formError').textContent='';$('createFields').hidden=mode==='open';$('openFields').hidden=mode!=='open';$('openAddress').required=mode==='open';$('domain').required=mode!=='open';
  $('dialogTitle').textContent=mode==='open'?'Mở địa chỉ có sẵn':'Tạo email mới';$('dialogDesc').textContent=mode==='open'?'Mở hộp thư công khai hoặc địa chỉ riêng thuộc tài khoản m.':'Chọn tên, tên miền và quyền truy cập.';
  $('submitBox').textContent=mode==='open'?'Mở hộp thư':'Tạo email';$('local').value='';$('openAddress').value='';
  document.querySelector('input[name="visibility"][value="'+(user?'private':'public')+'"]').checked=true;
  $('boxDialog').showModal();(mode==='open'?$('openAddress'):$('local')).focus()
}
async function create(local='', domain=domains[0], value=user?'private':'public'){
  if(!domain)throw new Error('Chưa có tên miền được cấu hình.');
  const result=await post('/mailboxes',{local,domain,visibility:value});activate(result.mailbox);toast(result.existing?'Đã mở hộp thư':'Đã tạo địa chỉ email');return result
}
$('boxForm').addEventListener('submit',async e=>{
  e.preventDefault();if(busy)return;busy=true;$('submitBox').disabled=true;
  try{
    if(dialogMode==='open'){
      const result=await api('/open?address='+encodeURIComponent($('openAddress').value));activate(result.mailbox);toast('Đã mở hộp thư');
    }else await create($('local').value,$('domain').value,visibility());
    $('boxDialog').close()
  }catch(e){$('formError').textContent=e.message}
  finally{busy=false;$('submitBox').disabled=false}
});
$('closeDialog').onclick=()=>$('boxDialog').close();$('newBox').onclick=()=>showDialog('create');$('custom').onclick=()=>showDialog('create');$('openNav').onclick=()=>showDialog('open');$('currentNav').onclick=()=>$('mailAddress').scrollIntoView({behavior:'smooth'});
$('random').onclick=async()=>{if(busy)return;busy=true;$('random').disabled=true;try{await create('',active?.address.split('@')[1]||domains[0])}catch(e){toast(e.message)}finally{busy=false;$('random').disabled=false}};
$('copy').onclick=async()=>{if(!active)return;try{await navigator.clipboard.writeText(active.address);toast('Đã sao chép địa chỉ')}catch{toast('Không thể tự sao chép. Hãy chọn và sao chép địa chỉ.')}};
$('refresh').onclick=refresh;$('prev').onclick=()=>{if(page>0){page--;refresh()}};$('next').onclick=()=>{if(hasMore){page++;refresh()}};
async function init(){
  renderActive();
  try{
    const [me,ds]=await Promise.all([api('/me'),api('/domains')]);user=me.user;domains=ds.domains.map(d=>d.name);renderAccount(me.loginAvailable);renderActive();$('domain').replaceChildren(...domains.map(d=>{const o=el('option','',d);o.value=d;return o}));renderMine();
    const q=new URLSearchParams(location.search);if(q.get('auth')==='failed'){toast('Đăng nhập không thành công. Vui lòng thử lại.');history.replaceState({},'','/')}
    const saved=readPublic();if(saved){try{const r=await api('/open?address='+encodeURIComponent(saved));activate(r.mailbox)}catch{clearPublic()}}
  }catch(e){toast(e.message);$('syncState').textContent=e.message}
}
init();setInterval(()=>{if(active&&!document.hidden)refresh()},15000);

let registering=false;
function showAuth(mode){registering=mode;$('authTitle').textContent=mode?'Đăng ký':'Đăng nhập';$('authSubmit').textContent=mode?'Tạo tài khoản':'Đăng nhập';$('authSwitch').textContent=mode?'Đã có tài khoản? Đăng nhập':'Chưa có tài khoản? Đăng ký';$('authConfirmWrap').hidden=!mode;$('authConfirm').required=mode;$('authPassword').autocomplete=mode?'new-password':'current-password';$('authError').textContent='';$('authPassword').value='';$('authConfirm').value='';if(!$('authDialog').open)$('authDialog').showModal();}
$('authSwitch').onclick=()=>showAuth(!registering);$('authClose').onclick=()=>$('authDialog').close();
$('authForm').onsubmit=async e=>{e.preventDefault();const password=$('authPassword').value;if(registering&&password!==$('authConfirm').value){$('authError').textContent='Mật khẩu không khớp.';return}$('authSubmit').disabled=true;try{await post('/auth/'+(registering?'register':'login'),{username:$('authUsername').value,password});location.reload()}catch(e){$('authError').textContent=e.message}finally{$('authSubmit').disabled=false}};
