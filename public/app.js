import {paintQr} from './address-qr.js?v=3.1';
import {chooseDomain,validLocal,parseSender,recentMailboxes,imagePreference,unreadMessage} from './inbox-ui.js?v=3.1';
import {renderSidebarAccordion,bindSidebarAccordion} from './sidebar-menu.js?v=3.1';
import {initMusic,musicButton,draw as drawMusic,stopPreview} from './music.js';
import {$,$$,esc,t,lang,ls,save,localJSON,date,api,post,del,toast,copy,modal,confirmModal,download,icon,avatar} from './util.js?v=3.1';
import {applyTheme,banner,countdown,celebrate,activeTheme} from './theme.js?v=3.1';
import {renderPage} from './pages-ui.js?v=3.1';
import {renderAdmin} from './admin-ui.js?v=3.1';
// Email display is optional at startup. A stale V2.2 module must never prevent
// the inbox and navigation from booting.
export async function resolveEmailViewer(load=()=>import('./email-viewer.js?v=3.1')){
 try{const module=await load();return typeof module.mountEmailFrame==='function'?module.mountEmailFrame:null}
 catch{return null}
}
// Show email images on first use; preserve any deliberate global opt-out.
export function autoLoadEmailImages(value=ls('dcm_remote_images','on')){
 return imagePreference(value);
}
const state={user:null,config:{theme:'tet',animation:'full',allowPersonalTheme:true},domains:[],mine:[],active:null,messages:[],selected:null,detail:null,selectedIds:new Set(),page:0,more:false,search:'',filter:'all',domain:'',pendingAddress:'',route:0,refresh:0,detailSeq:0,mineSeq:0,password:null,visible:false,known:new Set(),baseline:false,busy:false};
const S=state, app=$('#app'), urlAddress=a=>'/'+a, isMailbox=()=>location.pathname==='/'||location.pathname.includes('@');
let openNavGroup='';
let compactSidebar=ls('dcm_sidebar','expanded')==='compact';
let listScroll=0;
const navGroups=()=>[
 [t('Hộp thư','Mail'),[['inbox','/',t('Hộp thư đến','Inbox')],['star','/favorites',t('Yêu thích','Favorites')],['history','/history',t('Lịch sử','History')]],'mail','inbox'],
 [t('Công cụ','Developer'),[['code','/api-docs','API Docs'],['key','/api-keys','API Keys'],['shield','/2fa','2FA Authenticator']],'tools','code'],
 [t('Tên miền','Domains'),[['globe','/domains',t('Danh sách domain','Domain directory')],['plus','/custom-domain',t('Thêm domain','Add custom domain')],['globe','/my-domains',t('Domain của tôi','My domains')]],'domains','globe'],
 [t('Hỗ trợ','Support'),[['chart','/status',t('Trạng thái','System status')],['help','/faq','FAQ'],['shield','/abuse',t('Báo cáo vi phạm','Report abuse')],['mail','/contact',t('Liên hệ','Contact')]],'support','help']
];
function navMarkup(){
 const groups=[...navGroups(),[t('Hệ thống','System'),[['settings','/settings',t('Cài đặt','Settings')],...(S.user?.role==='admin'?[['shield','/admin','Admin Dashboard']]:[])],'system','settings']];
 const current=path=>path==='/'?isMailbox():location.pathname===path;
 return '<aside class="sidebar" aria-label="'+esc(t('Thanh điều hướng','Navigation'))+'"><a class="brand" href="/" data-nav="/" aria-label="Daicanau Mail"><img src="/assets/logo.svg" alt=""><div><strong>daicanau<span>mail.</span></strong><small>'+esc(S.config.slogan||'Private. Simple. Instant.')+'</small></div></a><button class="btn primary new-button" id="new-box" title="'+esc(t('Tạo nhanh email','Quick create'))+'">'+icon('plus')+'<span>'+t('Tạo nhanh','Quick create')+'</span>'+'</button><section class="navgroup"><div class="navtitle">'+t('Email của tôi','My mailboxes')+'</div><div id="my-mailboxes"></div></section><nav class="sidebar-nav" aria-label="'+esc(t('Điều hướng chính','Main navigation'))+'">'+renderSidebarAccordion(groups,openNavGroup,current)+'</nav><div class="sidebar-footer">'+esc(S.config.brand||'Daicanau Mail')+' · V3.1</div><button class="btn sidebar-collapse" id="sidebar-collapse" aria-label="'+esc(t('Thu gọn hoặc mở sidebar','Toggle sidebar'))+'">'+icon('panel')+'<span>'+t('Thu gọn','Collapse')+'</span></button></aside>';
}
function language(){return '<details class="dropdown language"><summary><img class="flag" src="/assets/'+lang()+'.svg" alt="">'+lang().toUpperCase()+icon('chevron','sm')+'</summary><div class="dropdown-menu">'+[['vi','Tiếng Việt'],['en','English']].map(([v,n])=>'<button data-lang="'+v+'"><img class="flag" src="/assets/'+v+'.svg" alt="">'+n+(lang()===v?icon('check','sm'):'')+'</button>').join('')+'</div></details>'}
function profile(){if(!S.user)return '<button class="btn" id="sign-in">'+icon('user')+t('Đăng nhập','Sign in')+'</button><button class="btn primary" id="sign-up">'+t('Đăng ký','Register')+'</button>';return '<details class="dropdown account"><summary><span class="avatar">'+avatar(S.user)+'</span><span class="account-name">'+esc(S.user.username||S.user.name)+'</span>'+icon('chevron','sm')+'</summary><div class="dropdown-menu profile-menu"><div class="flex"><span class="avatar">'+avatar(S.user)+'</span><div><strong>'+esc(S.user.username||S.user.name)+'</strong><div class="small muted">'+(S.user.role==='admin'?'Administrator':t('Thành viên','Member'))+'</div></div></div><hr><div class="profile-line"><span class="muted">Username</span><strong>'+esc(S.user.username||S.user.name)+'</strong><button class="iconbtn" id="copy-user" aria-label="Copy username">'+icon('copy','sm')+'</button></div><div class="profile-line"><span class="muted">Password</span><button class="btn" id="show-pass">'+(S.visible&&S.password?esc(S.password):'••••••••••')+icon('eye','sm')+'</button></div><button class="btn full" id="copy-pass">'+icon('copy')+'Copy Email + Pass</button><p class="small muted" style="margin:7px 0">'+t('Mật khẩu chỉ giữ trong bộ nhớ của phiên này.','Password is held only in this tab’s memory.')+'</p><button data-nav="/settings">'+icon('settings')+t('Cài đặt tài khoản','Account settings')+'</button>'+(S.user.role==='admin'?'<button data-nav="/admin">'+icon('shield')+'Admin Dashboard</button>':'')+'<button id="logout">'+icon('logout')+t('Đăng xuất','Sign out')+'</button></div></details>'}
function shell(){document.documentElement.classList.remove('reading-email');app.innerHTML='<div class="shell'+(compactSidebar?' sidebar-compact':'')+'">'+navMarkup()+'<main class="main"><header class="topbar"><div class="flex"><button class="iconbtn mobile-toggle" id="mobile-toggle" aria-label="Menu">☰</button><div class="crumb">'+esc(S.config.brand||'Daicanau Mail')+' <span> / </span> '+(isMailbox()?t('Hộp thư','Inbox'):esc(location.pathname.slice(1).replaceAll('-',' ')))+'</div></div><div class="top-actions"><button class="iconbtn" id="command" title="Ctrl + K">'+icon('search')+'</button>'+musicButton()+language()+profile()+'</div></header><div class="content" id="content"></div></main></div>';bindShell();renderMine();drawMusic()}
function bindShell(){
 bindSidebarAccordion($('.sidebar'),key=>{openNavGroup=key});
 $('#new-box').onclick=quickCreate;
 const collapse=$('#sidebar-collapse');
 if(collapse){collapse.setAttribute('aria-pressed',String(compactSidebar));collapse.querySelector('span').textContent=compactSidebar?t('Mở rộng','Expand'):t('Thu gọn','Collapse');collapse.onclick=()=>{
  compactSidebar=!compactSidebar;save('dcm_sidebar',compactSidebar?'compact':'expanded');
  $('.shell').classList.toggle('sidebar-compact',compactSidebar);collapse.setAttribute('aria-pressed',String(compactSidebar));
  collapse.querySelector('span').textContent=compactSidebar?t('Mở rộng','Expand'):t('Thu gọn','Collapse');
  if(compactSidebar){openNavGroup='';$$('.sidebar-nav details').forEach(group=>group.open=false)}
 }}
 $$('.sidebar-nav summary').forEach(summary=>{summary.title=summary.querySelector('span')?.textContent||'';summary.addEventListener('click',()=>{if(compactSidebar&&!matchMedia('(max-width:760px)').matches){compactSidebar=false;save('dcm_sidebar','expanded');$('.shell').classList.remove('sidebar-compact');collapse?.setAttribute('aria-pressed','false');if(collapse)collapse.querySelector('span').textContent=t('Thu gọn','Collapse')}})});
$('#mobile-toggle').setAttribute('aria-expanded','false');$('#mobile-toggle').onclick=()=>$('#mobile-toggle').setAttribute('aria-expanded',String($('.sidebar').classList.toggle('open')));$('#command').onclick=command;
 $$('[data-lang]').forEach(b=>b.onclick=()=>changeLang(b.dataset.lang));if($('#sign-in'))$('#sign-in').onclick=()=>authDialog(false);if($('#sign-up'))$('#sign-up').onclick=()=>authDialog(true);
 if($('#logout'))$('#logout').onclick=async()=>{try{await post('/logout');S.password=null;S.visible=false;S.user=null;S.mine=[];S.active=null;S.detail=null;S.messages=[];S.selectedIds.clear();await loadDomains();await navigate('/',true);toast(t('Đã đăng xuất.','Signed out.'))}catch(e){toast(e.message,'error')}};
 if($('#copy-user'))$('#copy-user').onclick=()=>copy(S.user.username||S.user.name);
 if($('#show-pass'))$('#show-pass').onclick=()=>{if(!S.password){authDialog(false,true);return}S.visible=!S.visible;$('#show-pass').innerHTML=(S.visible?esc(S.password):'••••••••••')+icon('eye','sm')};
 if($('.account'))$('.account').ontoggle=()=>{if(!$('.account')?.open){S.visible=false;if($('#show-pass'))$('#show-pass').innerHTML='••••••••••'+icon('eye','sm')}};
 if($('#copy-pass'))$('#copy-pass').onclick=()=>{if(!S.active){toast(t('Chọn email trước.','Choose a mailbox first.'),'error');return}if(!S.password){authDialog(false,true);return}copy('Email|pass: '+S.active.address+'|'+S.password,t('Đã sao chép Email + Pass.','Email + Pass copied.'))};
}
function renderMine(){
 const node=$('#my-mailboxes');if(!node)return;
 if(!S.user){node.innerHTML='<button class="btn full" id="my-signin">'+icon('user','sm')+'<span>'+t('Quản lý email riêng','Private mailboxes')+'</span></button>';$('#my-signin').onclick=()=>authDialog(false);return}
 const boxes=[...new Map(S.mine.map(x=>[x.id,x])).values()];node.innerHTML='<select class="own-select" id="owned-select" aria-label="'+t('Email của tôi','My email')+'"><option value="">'+t('Chọn email','Select mailbox')+' ('+boxes.length+')</option>'+boxes.map(x=>'<option value="'+esc(x.id)+'" '+(S.active?.id===x.id?'selected':'')+'>'+esc((x.favorite?'★ ':'')+x.address)+'</option>').join('')+'</select><button class="btn full" id="manage-boxes">'+icon('settings','sm')+t('Quản lý email','Manage mailboxes')+'</button>';
 $('#owned-select').onchange=e=>{const b=boxes.find(x=>x.id===e.target.value);if(b)activate(b,true)};$('#manage-boxes').onclick=manageBoxes;
}
async function loadMine(){const seq=++S.mineSeq,u=S.user?.id;if(!u){S.mine=[];renderMine();return}try{const d=await api('/mine');if(seq===S.mineSeq&&S.user?.id===u){S.mine=[...new Map(d.mailboxes.map(x=>[x.id,x])).values()];renderMine();if(isMailbox())updateActions()}}catch(e){if(seq===S.mineSeq)toast(e.message,'error')}}
async function loadDomains(){const d=await api('/domains');S.domains=d.domains;S.domain=chooseDomain(S.domains,S.domain||ls('dcm_last_domain'),!!S.user)}
function changeLang(v){save('dcm_lang',v);document.documentElement.lang=v;navigate(location.pathname,true)}
function authDialog(register=false,reauth=false){
 const m=modal(reauth?t('Xác thực lại mật khẩu','Verify your password'):register?t('Tạo tài khoản','Create account'):t('Đăng nhập','Sign in'),'<form id="auth-form"><div class="field"><label>Username</label><input name="username" required minlength="3" maxlength="32" pattern="[A-Za-z0-9_]+" autocomplete="username" value="'+esc(reauth?S.user.username||S.user.name:'')+'" '+(reauth?'readonly':'')+'></div><div class="field"><label>'+t('Mật khẩu','Password')+'</label><input name="password" type="password" minlength="10" maxlength="128" required autocomplete="'+(register?'new-password':'current-password')+'"></div>'+(register?'<div class="field"><label>'+t('Nhập lại mật khẩu','Confirm password')+'</label><input name="confirm" type="password" required autocomplete="new-password"></div>':'')+'<div class="form-error" role="alert"></div><button class="btn primary full" type="submit">'+(register?t('Đăng ký','Register'):t('Đăng nhập','Sign in'))+'</button></form>'+(reauth?'<p class="small muted" style="margin-top:10px">'+t('Mật khẩu không được lưu. Nhập lại để xem/copy trong phiên hiện tại.','Your original password is not stored. Re-enter it to reveal/copy in this tab.')+'</p>':'<button class="btn ghost full" id="switch-auth">'+(register?t('Đã có tài khoản? Đăng nhập','Already registered? Sign in'):t('Chưa có tài khoản? Đăng ký','New here? Register'))+'</button>'));
 if($('#switch-auth'))$('#switch-auth').onclick=()=>authDialog(!register);
 $('#auth-form').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),password=f.get('password'),err=m.querySelector('.form-error'),btn=m.querySelector('button[type=submit]');if(register&&password!==f.get('confirm')){err.textContent=t('Mật khẩu không khớp.','Passwords do not match.');return}btn.disabled=true;try{await post('/auth/'+(register?'register':'login'),{username:f.get('username'),password});S.password=password;S.visible=false;const me=await api('/me');S.user=me.user;await loadDomains();await loadMine();m.close();toast(register?t('Đăng ký thành công!','Account created!'):t('Đăng nhập thành công!','Signed in!'));if(register)celebrate(S.config,'register');await navigate(location.pathname,true)}catch(x){err.textContent=x.message}finally{btn.disabled=false}};
}
function setCreateBusy(busy){
 S.busy=busy;
 for(const id of ['new-box','random','custom']){const b=$('#'+id);if(b)b.disabled=busy||(!S.domain&&id!=='custom')}
 const quick=$('#random');if(quick){quick.setAttribute('aria-busy',String(busy));quick.innerHTML=icon(busy?'refresh':'plus')+t(busy?'Đang tạo…':'Tạo nhanh',busy?'Creating…':'Quick create')}
}
async function quickCreate(){
 if(S.busy)return;
 try{await create()}catch(e){toast(e.message,'error')}
}
function createDialog(openOnly=false,prefill=''){
 if(S.busy)return;
 const [local='',d='']=prefill.split('@'),domain=chooseDomain(S.domains,d||S.domain||ls('dcm_last_domain'),!!S.user);
 const options=S.domains.map(x=>'<option value="'+esc(x.name)+'" '+(domain===x.name?'selected':'')+'>'+esc(x.name)+(x.kind==='private'?' · Private':'')+'</option>').join('');
 const m=modal(openOnly?t('Mở địa chỉ','Open address'):t('Tạo email tùy chỉnh','Customize email'),'<form id="create-form">'+(openOnly?'<div class="field"><label for="open-input">Email</label><input id="open-input" type="email" name="address" required placeholder="name@example.com" autocomplete="off"></div>':'<div class="field"><label for="local-input">'+t('Tên email','Email name')+'</label><div class="inline-field"><input id="local-input" name="local" maxlength="48" value="'+esc(local)+'" placeholder="your-name" autocomplete="off" autocapitalize="none" spellcheck="false"><button class="btn" id="random-name" type="button" title="'+t('Tạo tên ngẫu nhiên','Random name')+'">'+icon('shuffle')+t('Ngẫu nhiên','Random')+'</button></div><small>'+t('Để trống để hệ thống tự tạo tên.','Leave blank for a generated name.')+'</small></div><div class="field"><label for="domain-input">'+t('Tên miền','Domain')+'</label><select id="domain-input" name="domain" required>'+options+'</select></div><div class="field"><label>'+t('Quyền truy cập','Visibility')+'</label><select name="visibility" id="visibility-input">'+(S.user?'<option value="private">'+t('Riêng tư','Private')+'</option>':'')+'<option value="public">'+t('Công khai','Public')+'</option></select><small id="visibility-help"></small></div><div class="creation-preview"><span class="small muted">'+t('Địa chỉ dự kiến','Address preview')+'</span><strong id="creation-preview"></strong></div>')+'<div class="form-error" role="alert"></div><button class="btn primary full" type="submit">'+icon(openOnly?'external':'plus')+(openOnly?t('Mở hộp thư','Open mailbox'):t('Tạo email','Create email'))+'</button></form>');
 const form=m.querySelector('#create-form'),btn=form.querySelector('[type=submit]'),error=form.querySelector('.form-error');
 if(!openOnly){
  const input=form.elements.local,dom=form.elements.domain,vis=form.elements.visibility;
  const update=()=>{
   const name=input.value.trim().toLowerCase(),privateDomain=S.domains.find(x=>x.name===dom.value)?.kind==='private';
   if(privateDomain&&S.user)vis.value='private';
   vis.querySelector('[value="public"]').disabled=privateDomain;
   m.querySelector('#creation-preview').textContent=(name||t('tên-ngẫu-nhiên','random-name'))+'@'+(dom.value||'…');
   m.querySelector('#visibility-help').textContent=vis.value==='private'?t('Chỉ tài khoản sở hữu đọc được thư.','Only the account owner can read messages.'):t('Ai biết địa chỉ đều có thể đọc thư.','Anyone who knows the address can read messages.');
   error.textContent=name&&!validLocal(name)?t('Tên không hợp lệ: dùng a-z, 0-9, dấu chấm, gạch ngang hoặc gạch dưới.','Invalid name: use a-z, 0-9, dots, dashes or underscores.'):'';
   btn.disabled=!dom.value||!!error.textContent;
  };
  input.oninput=update;dom.onchange=update;vis.onchange=update;
  m.querySelector('#random-name').onclick=()=>{const bytes=new Uint8Array(8);crypto.getRandomValues(bytes);input.value='mail-'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');update()};
  update();
 }
 form.onsubmit=async e=>{
  e.preventDefault();if(S.busy)return;const f=Object.fromEntries(new FormData(form));
  if(!openOnly&&f.local.trim()&&!validLocal(f.local.trim().toLowerCase()))return;
  btn.disabled=true;try{if(openOnly){m.close();await navigate(urlAddress(f.address.trim().toLowerCase()))}else{await create(f.local.trim().toLowerCase(),f.domain,f.visibility);m.close()}}catch(x){error.textContent=x.message}finally{btn.disabled=false}
 };
}
async function create(local='',domain=S.domain,visibility=S.user?'private':'public'){
 if(domain&&!S.domains.some(d=>d.name===domain))throw Error(t('Domain không còn khả dụng.','Selected domain is no longer available.'));
 if(!domain)throw Error(t('Chưa có domain khả dụng.','No available domain.'));
 if(S.busy)return;setCreateBusy(true);
 try{const d=await post('/mailboxes',{local,domain,visibility});save('dcm_last_domain',domain);await activate(d.mailbox,true);toast(d.existing?t('Đã mở hộp thư.','Mailbox opened.'):t('Đã tạo email mới.','Email created.'));if(!d.existing)celebrate(S.config);loadMine();return d.mailbox}
 finally{setCreateBusy(false)}
}
function addHistory(box){const key=box.visibility==='private'&&S.user?'dcm_history_'+S.user.id:'dcm_history';let a=localJSON(key,[]);a=[{address:box.address,time:Date.now(),visibility:box.visibility},...a.filter(x=>x.address!==box.address)].slice(0,40);save(key,JSON.stringify(a));if(box.visibility==='public')save('daicanau_public',box.address)}
async function activate(box,go=false){S.active=box;S.pendingAddress='';listScroll=0;S.domain=chooseDomain(S.domains,box.address.split('@')[1],!!S.user);if(S.domain)save('dcm_last_domain',S.domain);S.messages=[];S.selected=null;S.detail=null;S.selectedIds.clear();S.page=0;S.more=false;S.search='';S.filter='all';S.baseline=false;S.known.clear();S.refresh++;S.detailSeq++;addHistory(box);if(go){if(location.pathname!==urlAddress(box.address))history.pushState({},'',urlAddress(box.address));S.route++;shell()}renderInbox();renderMine();await refresh()}
async function navigate(path,replace=false){
 stopPreview();
 if(!path.startsWith('/')||path.startsWith('//'))return;
 if(path!==location.pathname){history[replace?'replaceState':'pushState']({},'',path)}
 const n=++S.route;S.refresh++;S.detailSeq++;S.visible=false;
 if(path==='/admin'){if(S.user?.role==='admin'){await renderAdmin(ctx);return}shell();$('#content').innerHTML='<div class="panel"><h1>'+t('Cần quyền quản trị','Administrator access required')+'</h1><p class="muted">'+t('Đăng nhập tài khoản được cấp quyền Admin.','Sign in with an authorized admin account.')+'</p><button class="btn primary" id="admin-login">'+t('Đăng nhập','Sign in')+'</button></div>';$('#admin-login').onclick=()=>authDialog(false);return}
 shell();
 if(isMailbox()){
  let direct='';try{direct=path==='/'?'':decodeURIComponent(path.slice(1))}catch{direct=''};let target=direct||(S.active?.address||ls('daicanau_public'));
  if(target){try{const d=await api('/open?address='+encodeURIComponent(target));if(n!==S.route)return;await activate(d.mailbox,false);return}catch(e){if(n!==S.route)return;if(direct){S.pendingAddress=direct;S.active=null;S.messages=[];S.detail=null;S.selected=null;S.selectedIds.clear();S.search='';S.filter='all';S.page=0;S.more=false;renderInbox();return}}}
  S.active=null;S.pendingAddress='';S.messages=[];S.detail=null;S.selected=null;S.selectedIds.clear();S.search='';S.filter='all';S.page=0;S.more=false;renderInbox();return
 }
 S.pendingAddress='';document.documentElement.classList.remove('reading-email');await renderPage(path,ctx,n);
}
function visibilityLabel(x){return x==='private'?t('Riêng tư','Private'):t('Công khai','Public')}
function updateActions(){const star=$('#favorite-box');if(star)star.classList.toggle('active',!!S.mine.find(m=>m.id===S.active?.id)?.favorite)}
function recentAddresses(){return recentMailboxes(localJSON('dcm_history',[]),S.user?localJSON('dcm_history_'+S.user.id,[]):[],S.active?.address||'')}
function renderInbox(){
 const node=$('#content');if(!node)return;
 const a=S.active,c=S.config,ann=t(c.announcementVi,c.announcementEn),recent=recentAddresses();
 node.classList.toggle('compact-inbox',ls('dcm_inbox_density')==='compact');
 node.innerHTML='<div class="page-heading mailbox-heading"><h1>'+t('Hộp thư','Inbox')+'</h1><button class="btn" id="open-address">'+icon('external')+t('Mở địa chỉ','Open address')+'</button></div>'
 +(ann?'<div class="announcement">'+icon('mail')+esc(ann)+'</div>':'')
 +(c.maintenance?'<div class="announcement">'+t('Hệ thống đang bảo trì. Nhận thư vẫn hoạt động.','Maintenance mode. Incoming mail remains active.')+'</div>':'')
 +'<section class="address mailbox-workspace"><div class="mailbox-card-head"><span class="address-label">'+t('Địa chỉ email của bạn','Your email address')+'</span>'+(a?'<span class="badge '+(a.visibility==='private'?'good':'warn')+'">'+icon(a.visibility==='private'?'lock':'globe','sm')+visibilityLabel(a.visibility)+'</span>':'')+'</div>'
 +'<div class="address-display"><div class="address-main"><div class="address-value">'+esc(a?.address||S.pendingAddress||t('Chưa có địa chỉ email','No email address yet'))+'</div>'
 +'<p class="address-privacy">'+esc(a?(a.visibility==='private'?t('Chỉ tài khoản sở hữu có thể đọc thư.','Only the account owner can read messages.'):t('Công khai: người biết địa chỉ có thể đọc thư.','Public: anyone who knows the address can read messages.')):S.pendingAddress?t('Địa chỉ chưa tồn tại hoặc bạn không có quyền truy cập.','Address does not exist or you do not have access.'):t('Tạo email ngẫu nhiên để bắt đầu nhận thư.','Create a random email to start receiving messages.'))+'</p>'+'</div><button class="btn copy-address" id="copy-email" '+(!a?'disabled':'')+' title="'+t('Sao chép email (Alt+C)','Copy address (Alt+C)')+'" aria-label="'+t('Sao chép email','Copy address')+'">'+icon('copy')+'<span>'+t('Sao chép','Copy')+'</span></button></div>'
 +'<div class="mailbox-card-actions"><button class="btn primary quick-create" id="random" '+(!S.domain||S.busy?'disabled':'')+'>'+icon('plus')+t('Tạo nhanh','Quick create')+'</button><button class="btn" id="custom">'+icon('settings')+t('Tùy chỉnh email','Customize email')+'</button><div class="quick-domain">'+icon('globe','sm')+'<span>'+esc(S.domain||t('Chưa có domain','No domain'))+'</span></div><span class="grow"></span>'
 +(recent.length?'<select id="recent-box" class="recent-box" aria-label="'+t('Email gần đây','Recent addresses')+'"><option value="">'+t('Email gần đây','Recent addresses')+'</option>'+recent.map(x=>'<option value="'+esc(x.address)+'">'+esc(x.address)+'</option>').join('')+'</select>':'')
 +'<div class="mailbox-mini-actions"><button class="iconbtn" id="copy-url" '+(!a?'disabled':'')+' aria-label="'+t('Sao chép URL','Copy URL')+'" title="'+t('Sao chép URL','Copy URL')+'">'+icon('link')+'</button>'
 +(a?'<button class="iconbtn" id="address-qr" title="'+t('Mã QR địa chỉ','Address QR code')+'" aria-label="'+t('Mã QR địa chỉ','Address QR code')+'">'+icon('qr')+'</button>':'')
 +(a?.owned?'<button class="iconbtn" id="favorite-box" title="'+t('Ghim email','Favorite')+'" aria-label="'+t('Ghim email','Favorite')+'">'+icon('star')+'</button>':'')
 +(a?.canDelete?'<button class="iconbtn" id="delete-box" title="'+t('Xóa địa chỉ','Delete address')+'" aria-label="'+t('Xóa địa chỉ','Delete address')+'">'+icon('trash')+'</button>':'')+'</div></div>'
 +(S.pendingAddress?'<div class="flex wrap" style="margin-top:12px"><button class="btn" id="claim-pending">'+t('Thử tạo địa chỉ này','Try creating this address')+'</button>'+(!S.user?'<button class="btn" id="pending-login">'+t('Đăng nhập để mở email riêng','Sign in to open private mail')+'</button>':'')+'</div>':'')+'</section>'
 +'<section class="panel inbox" id="inbox-panel"><header class="inbox-head"><div><div class="flex"><h2>'+icon('inbox')+t('Hộp thư đến','Inbox')+'</h2><span class="badge" id="message-count">0</span><span class="inbox-unread" id="unread-count"></span></div><p id="sync-state">'+(a?t('Tự động đồng bộ mỗi 15 giây','Auto refresh every 15 seconds'):t('Tạo hoặc mở địa chỉ để nhận thư','Create or open an address to receive mail'))+'</p></div><div class="flex inbox-controls"><span id="live-state" class="live-status">'+(a?'<i class="dot"></i>'+t('Đang nhận thư','Receiving mail'):t('Chưa có địa chỉ','No address'))+'</span><button class="btn" id="refresh" '+(!a?'disabled':'')+' title="'+t('Làm mới (Alt+R)','Refresh (Alt+R)')+'">'+icon('refresh')+'<span>'+t('Làm mới','Refresh')+'</span></button>'+(a?.canDelete?'<button class="iconbtn" id="delete-all-messages" title="'+t('Xóa tất cả thư','Delete all messages')+'" aria-label="'+t('Xóa tất cả thư','Delete all messages')+'">'+icon('trash')+'</button>':'')+'</div></header>'
 +'<div class="inbox-filter"><div class="searchbox">'+icon('search','sm')+'<input id="search-mail" aria-label="'+t('Tìm thư','Search messages')+'" placeholder="'+t('Tìm thư, người gửi, OTP…','Search messages, senders, OTP…')+'" value="'+esc(S.search)+'"></div>'+[['all',t('Tất cả','All')],['unread',t('Chưa đọc','Unread')],['otp','OTP']].map(([id,l])=>'<button class="pill '+(S.filter===id?'active':'')+'" data-filter="'+id+'" aria-pressed="'+String(S.filter===id)+'">'+l+'</button>').join('')+(a?.canDelete?'<button class="btn" id="delete-selected" disabled>'+icon('trash','sm')+t('Xóa đã chọn','Delete selected')+'</button>':'')+'</div>'
 +'<div class="inbox-grid"><div class="list" id="list"></div><div class="detail" id="detail" hidden></div></div><div class="inbox-footer"><span class="small muted">'+t('Alt+N Tạo · Alt+C Sao chép · Alt+R Làm mới','Alt+N Create · Alt+C Copy · Alt+R Refresh')+'</span><div class="flex"><button class="btn" id="prev">'+t('Trước','Prev')+'</button><span id="page-label">1</span><button class="btn" id="next">'+t('Sau','Next')+'</button></div></div></section>'
 +'<div class="seasonal-footer">'+banner(c)+'</div><div class="footnote">'+icon('shield','sm')+t('Không dùng hộp thư tạm cho tài khoản quan trọng. Domain cộng đồng có thể ngừng hoạt động hoặc được kiểm soát bởi người đóng góp.','Do not use temporary mail for important accounts. Community domains may go offline or be controlled by their contributors.')+'</div>'+footer();
 $('#open-address').onclick=()=>createDialog(true);$('#custom').onclick=()=>createDialog(false);$('#random').onclick=quickCreate;$('#copy-email').onclick=()=>a&&copy(a.address,t('Đã sao chép email.','Email copied.'));$('#copy-url').onclick=()=>a&&copy(location.origin+urlAddress(a.address),t('Đã sao chép URL hộp thư.','Mailbox URL copied.'));
 if($('#address-qr'))$('#address-qr').onclick=()=>{const m=modal(t('Mã QR địa chỉ email','Address QR code'),'<div class="address-qr-card"><canvas id="qr-canvas" role="img" aria-label="'+esc(t('Mã QR email','Email QR code'))+'"></canvas><p>'+esc(a.address)+'</p><button class="btn full" id="qr-copy">'+icon('copy')+t('Sao chép địa chỉ','Copy address')+'</button></div>');try{paintQr(m.querySelector('#qr-canvas'),a.address)}catch(e){m.querySelector('#qr-canvas').hidden=true;toast(t('Không thể tạo QR.','Cannot generate QR.'),'error')}m.querySelector('#qr-copy').onclick=()=>copy(a.address)};
 if($('#recent-box'))$('#recent-box').onchange=e=>{if(e.target.value)navigate(urlAddress(e.target.value))};
 if($('#claim-pending'))$('#claim-pending').onclick=()=>createDialog(false,S.pendingAddress);if($('#pending-login'))$('#pending-login').onclick=()=>authDialog(false);
 if($('#favorite-box'))$('#favorite-box').onclick=async()=>{try{const favorite=!S.mine.find(x=>x.id===a.id)?.favorite;await post('/mailboxes/'+a.id+'/favorite',{favorite});await loadMine();toast(favorite?t('Đã ghim email.','Mailbox favorited.'):t('Đã bỏ ghim.','Favorite removed.'))}catch(e){toast(e.message,'error')}};
 if($('#delete-box'))$('#delete-box').onclick=()=>release([a.id]);if($('#delete-all-messages'))$('#delete-all-messages').onclick=()=>deleteMessages(true);if($('#delete-selected'))$('#delete-selected').onclick=()=>deleteMessages(false);
 $('#refresh').onclick=()=>refresh(true);$('#prev').onclick=()=>{if(S.page>0){S.page--;S.selectedIds.clear();refresh()}};$('#next').onclick=()=>{if(S.more){S.page++;S.selectedIds.clear();refresh()}};
 let tm;$('#search-mail').oninput=e=>{S.search=e.target.value;clearTimeout(tm);const route=S.route;tm=setTimeout(()=>{if(route!==S.route)return;S.page=0;refresh()},300)};
 $$('[data-filter]').forEach(b=>b.onclick=()=>{S.filter=b.dataset.filter;S.page=0;$$('[data-filter]').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b))});refresh()});
 renderMessages();renderDetail();updateActions();countdown();setCreateBusy(S.busy);
}
function footer(){return '<footer class="footer">'+[['/terms',t('Điều khoản','Terms')],['/privacy',t('Riêng tư','Privacy')],['/acceptable-use',t('Quy định sử dụng','Acceptable use')],['/about',t('Giới thiệu','About')],['/changelog','Changelog'],['/status',t('Trạng thái','Status')]].map(([p,l])=>'<a href="'+p+'" data-nav="'+p+'">'+l+'</a>').join('')+'</footer>'}
function empty(i,title,sub){return '<div class="empty"><div class="large-icon">'+icon(i)+'</div><strong>'+esc(title)+'</strong><p>'+esc(sub)+'</p></div>'}
function readLocal(id){return localJSON('dcm_read',[]).includes(id)}
function renderMessages(){const list=$('#list');if(!list)return;const isUnread=m=>unreadMessage(m,!!S.user,readLocal(m.id));const rows=S.messages.filter(m=>S.filter==='otp'?m.codes?.length:S.filter==='unread'?isUnread(m):true);
 const unread=S.messages.filter(isUnread).length;$('#unread-count').textContent=unread?unread+' '+t('chưa đọc','unread')+(S.more?' · '+t('trang này','this page'):''):'';
 $('#message-count').textContent=String(rows.length)+(S.more?'+':'');$('#page-label').textContent=t('Trang ','Page ')+(S.page+1);$('#prev').disabled=!S.active||S.page===0;$('#next').disabled=!S.active||!S.more;
 if(!rows.length){updateSelection();list.innerHTML=empty('mail',S.search||S.filter!=='all'?t('Không tìm thấy thư','No matching messages'):t('Chưa có thư nào','No messages'),S.search||S.filter!=='all'?t('Thử đổi bộ lọc hoặc từ khóa.','Try another filter or search term.'):t('Thư mới sẽ tự động xuất hiện tại đây.','New messages will appear here automatically.'));return}
 list.innerHTML=rows.map(m=>'<div class="message-row '+(m.id===S.selected?'selected ':'')+(!(S.user?m.read:readLocal(m.id))?'unread':'')+'" data-message="'+esc(m.id)+'" tabindex="0" role="button">'+(S.active?.canDelete?'<input type="checkbox" data-select-message="'+esc(m.id)+'" aria-label="'+t('Chọn thư','Select message')+'" '+(S.selectedIds.has(m.id)?'checked':'')+'>':'')+'<span class="sender-icon">'+esc((m.sender||'?').trim()[0]?.toUpperCase()||'?')+'</span><div class="grow"><div class="flex"><div class="sender grow" title="'+esc(m.sender)+'">'+esc(parseSender(m.sender).name)+'</div><span class="time">'+esc(date(m.receivedAt))+'</span>'+(!(S.user?m.read:readLocal(m.id))?'<span class="unread-dot"></span>':'')+'</div><div class="subject">'+esc(m.subject)+'</div><div class="preview">'+esc(m.preview||'')+'</div>'+(m.codes?.length?m.codes.map(code=>'<button class="otp-chip" data-copy-code="'+esc(code)+'">OTP '+esc(code)+' '+icon('copy','sm')+'</button>').join(' '):'')+'</div></div>').join('');
 $$('[data-message]').forEach(row=>{row.onclick=()=>readMessage(row.dataset.message);row.onkeydown=e=>{if(e.target===row&&(e.key==='Enter'||e.key===' ')){e.preventDefault();readMessage(row.dataset.message)}}});
 $$('[data-select-message]').forEach(ch=>{ch.onclick=e=>e.stopPropagation();ch.onchange=()=>{if(ch.checked)S.selectedIds.add(ch.dataset.selectMessage);else S.selectedIds.delete(ch.dataset.selectMessage);updateSelection()}});
 $$('[data-copy-code]').forEach(b=>b.onclick=e=>{e.stopPropagation();copy(b.dataset.copyCode,t('Đã sao chép mã OTP.','OTP copied.'))});updateSelection()
}
function updateSelection(){const b=$('#delete-selected');if(b){b.disabled=!S.selectedIds.size;b.innerHTML=icon('trash','sm')+t('Xóa đã chọn','Delete selected')+(S.selectedIds.size?' ('+S.selectedIds.size+')':'')}}
function showReading(open){
 const node=$('#detail'),content=$('#content');if(!node||!content)return;
 content.classList.toggle('reading-message',open);node.hidden=!open;
 node.closest('.inbox-grid')?.classList.toggle('email-expanded',open);
 $('#list').hidden=open;
 document.documentElement.classList.toggle('reading-email',open);
}
function backToList(){
 S.detail=null;S.selected=null;S.detailSeq++;renderMessages();renderDetail();window.scrollTo({top:listScroll,behavior:'auto'});
}
const backMarkup=()=>'<button class="btn email-back" id="email-back" type="button">'+icon('arrow-left')+'<span>'+t('Hộp thư đến','Inbox')+'</span></button>';
function renderDetail(){
 const node=$('#detail');if(!node)return;
 if(!S.detail){showReading(false);node.replaceChildren();return}
 showReading(true);const m=S.detail,sender=parseSender(m.sender);
 node.innerHTML='<article class="message-content"><div class="reader-actions">'+backMarkup()+'<span class="grow"></span>'+(S.active?.canDelete?'<button class="iconbtn" id="delete-current" title="'+t('Xóa thư','Delete message')+'" aria-label="'+t('Xóa thư','Delete message')+'">'+icon('trash')+'</button>':'')+'</div><h1 class="reader-subject">'+esc(m.subject||t('(Không có tiêu đề)','(No subject)'))+'</h1><div class="reader-sender"><span class="sender-icon">'+esc(sender.name[0]?.toUpperCase()||'?')+'</span><div class="grow"><strong>'+esc(sender.name)+'</strong><details class="message-metadata"><summary>'+t('Đến tôi','To me')+' '+icon('chevron','sm')+'</summary><div class="meta">'+t('Từ: ','From: ')+esc(m.sender)+'</div><div class="meta">'+t('Đến: ','To: ')+esc(S.active.address)+'</div><div class="meta">'+t('Ngày: ','Date: ')+esc(date(m.receivedAt))+'</div></details></div><time class="meta" datetime="'+esc(new Date(m.receivedAt||0).toISOString())+'">'+esc(date(m.receivedAt))+'</time></div>'
 +(m.attachmentCount?'<p class="meta">'+t('File đính kèm chưa hỗ trợ tải: ','Attachments (download unavailable): ')+esc(m.attachmentCount)+'</p>':'')
 +(m.codes?.length?'<section class="otp-panel"><strong>'+t('Mã xác minh','Verification code')+'</strong><div>'+m.codes.map(c=>'<button class="otp-code" data-code="'+esc(c)+'">'+esc(c)+' '+icon('copy')+'</button>').join('')+'</div></section>':'')
 +(S.active.visibility==='public'?'<p class="email-public-warning">'+icon('shield','sm')+t('Hộp thư công khai. Không dùng cho thông tin nhạy cảm.','Public mailbox. Do not use for sensitive information.')+'</p>':'')+'<div id="email-reader" class="reader-body"></div></article>';
 node.querySelector('#email-back').onclick=backToList;
 if($('#delete-current'))$('#delete-current').onclick=()=>{S.selectedIds=new Set([m.id]);deleteMessages(false)};
 $$('[data-code]').forEach(b=>b.onclick=()=>copy(b.dataset.code,t('Đã sao chép mã OTP.','OTP copied.')));
 const reader=node.querySelector('#email-reader'),current=()=>reader.isConnected&&S.detail===m;
 const plain=(error=false)=>{if(!current())return;reader.replaceChildren();if(error){const p=document.createElement('p');p.className='small muted';p.textContent=t('Không thể hiển thị HTML. Đang hiển thị văn bản.','HTML could not be displayed. Showing plain text.');reader.append(p)}const pre=document.createElement('pre');pre.textContent=m.body||t('Không có nội dung văn bản.','No text content.');reader.append(pre)};
 if(typeof m.html!=='string'||!m.html.trim()){plain();return}
 const remote=autoLoadEmailImages();
 if(!remote){const p=document.createElement('p');p.className='small muted reader-image-notice';p.textContent=t('Ảnh từ xa đang tắt trong Cài đặt.','Remote images are disabled in Settings.');reader.append(p)}
 resolveEmailViewer().then(mount=>{if(!current())return;if(!mount){plain(true);return}try{mount(reader,m.html,{remote,title:t('Nội dung email','Email content'),onError:()=>plain(true)})}catch{plain(true)}});
}
async function readMessage(id){
 if(!S.active)return;
 listScroll=window.scrollY;const b=S.active.id,seq=++S.detailSeq;S.selected=id;S.detail=null;renderMessages();showReading(true);
 $('#detail').innerHTML='<div class="message-content">'+backMarkup()+'<div class="empty"><span class="spinner"></span></div></div>';$('#email-back').onclick=backToList;window.scrollTo({top:0,behavior:'auto'});
 try{
  const d=await api('/mailboxes/'+b+'/messages/'+id);if(seq!==S.detailSeq||S.active?.id!==b||!isMailbox())return;
  S.detail=d.message;
  if(S.user){post('/mailboxes/'+b+'/messages/'+id+'/read').catch(()=>{});const m=S.messages.find(x=>x.id===id);if(m)m.read=1}else{const reads=localJSON('dcm_read',[]);save('dcm_read',JSON.stringify([...new Set([...reads,id])].slice(-1000)))}
  renderMessages();renderDetail();$('#email-back')?.focus({preventScroll:true})
 }catch(e){if(seq===S.detailSeq&&$('#detail')){$('#detail').innerHTML='<div class="message-content">'+backMarkup()+empty('lock',e.message,'')+'</div>';$('#email-back').onclick=backToList}}
}
async function refresh(manual=false){if(!S.active||!isMailbox()||!$('#list')||!$('#refresh'))return;const id=S.active.id,seq=++S.refresh;$('#refresh').disabled=true;try{
 const query=new URLSearchParams({page:String(S.page),q:S.search,unread:S.filter==='unread'?'1':'0'}),d=await api('/mailboxes/'+id+'/messages?'+query);
 if(seq!==S.refresh||S.active?.id!==id||!isMailbox())return;
 if(!S.search&&S.page===0&&S.filter==='all'){const incoming=d.messages.filter(x=>!S.known.has(x.id));if(S.baseline&&incoming.length){toast(t('Bạn có '+incoming.length+' thư mới.','You have '+incoming.length+' new message(s).'),'info');if(ls('dcm_notifications')==='yes'&&'Notification' in window&&Notification.permission==='granted')new Notification('Daicanau Mail',{body:t('Có thư mới trong hộp thư.','New message in your inbox.'),icon:'/assets/logo.svg'})}S.known=new Set(d.messages.map(x=>x.id));S.baseline=true}
 S.messages=d.messages;S.more=d.hasMore;S.active={...S.active,...d.mailbox};renderMessages();$('#sync-state').textContent=t('Đã cập nhật ','Updated ')+new Date().toLocaleTimeString(lang());$('#live-state').innerHTML='<i class="dot"></i>'+t('Đang nhận thư','Receiving mail');if(manual)toast(t('Đã làm mới hộp thư.','Inbox refreshed.'))
 }catch(e){if(seq===S.refresh){$('#sync-state').textContent=e.message;$('#live-state').textContent=t('Mất kết nối','Not connected');if(e.status===404){S.detail=null;S.selected=null;S.detailSeq++;S.messages=[];renderDetail();renderMessages()}}}finally{if(seq===S.refresh&&$('#refresh'))$('#refresh').disabled=false}}
async function deleteMessages(all=false){if(!S.active?.canDelete)return;const id=S.active.id,selected=[...S.selectedIds];if(!all&&!selected.length)return;confirmModal(t('Xóa thư','Delete messages'),all?t('Xóa toàn bộ thư đến? Không ảnh hưởng đến địa chỉ.','Delete all messages? The address remains.'):t('Xóa vĩnh viễn thư đã chọn?','Permanently delete selected messages?'),async()=>{if(all)await del('/mailboxes/'+id+'/messages');else for(const m of selected)await del('/mailboxes/'+id+'/messages/'+m);S.selectedIds.clear();S.detail=null;S.selected=null;S.detailSeq++;renderDetail();await refresh();toast(t('Đã xóa thư.','Messages deleted.'))})}
function release(ids,all=false){confirmModal(t('Giải phóng địa chỉ','Release addresses'),t('Địa chỉ và toàn bộ thư sẽ bị xóa vĩnh viễn. Người khác có thể đăng ký lại và nhận thư gửi đến sau này.','Addresses and all their messages will be permanently deleted. Other people may register the address and receive future mail.'),async()=>{await post('/mailboxes/bulk-delete',all?{all:true}:{ids});const removed=all?S.mine.map(x=>x.id):ids;if(removed.includes(S.active?.id)){S.active=null;S.messages=[];S.detail=null;save('daicanau_public','');await navigate('/',true)}await loadMine();toast(t('Đã giải phóng địa chỉ.','Addresses released.'))})}
function manageBoxes(){if(!S.user){authDialog(false);return}const m=modal(t('Quản lý email','Manage mailboxes'),'<div class="flex"><div class="searchbox">'+icon('search')+'<input id="box-search" placeholder="'+t('Tìm địa chỉ','Search addresses')+'"></div><button class="btn" id="export-txt">TXT</button><button class="btn" id="export-csv">CSV</button></div><div id="box-list" style="max-height:340px;overflow:auto;margin:10px 0"></div><div class="flex between"><label class="flex"><input id="select-all-boxes" type="checkbox"> '+t('Chọn tất cả','Select all')+'</label><button class="btn danger" id="release-boxes" disabled>'+icon('trash')+t('Xóa đã chọn','Delete selected')+'</button></div><button class="btn full" id="release-all" style="margin-top:9px">'+t('Xóa tất cả địa chỉ của tôi','Delete all my addresses')+'</button>');
 const marked=new Set();let filtered=S.mine;
 const render=()=>{filtered=S.mine.filter(x=>x.address.includes($('#box-search').value.toLowerCase()));$('#box-list').innerHTML=filtered.map(x=>'<div class="domain-card"><input type="checkbox" data-box="'+esc(x.id)+'" '+(marked.has(x.id)?'checked':'')+'><div class="grow"><strong>'+esc(x.address)+'</strong><div class="small muted">'+visibilityLabel(x.visibility)+'</div></div><button class="btn" data-open-box="'+esc(x.id)+'">'+t('Mở','Open')+'</button></div>').join('')||'<p class="muted">'+t('Chưa có địa chỉ.','No mailboxes.')+'</p>';$$('[data-box]').forEach(b=>b.onchange=()=>{b.checked?marked.add(b.dataset.box):marked.delete(b.dataset.box);$('#release-boxes').disabled=!marked.size});$$('[data-open-box]').forEach(b=>b.onclick=()=>{const box=S.mine.find(x=>x.id===b.dataset.openBox);m.close();if(box)activate(box,true)});};render();$('#box-search').oninput=render;$('#select-all-boxes').onchange=e=>{for(const x of filtered)e.target.checked?marked.add(x.id):marked.delete(x.id);render();$('#release-boxes').disabled=!marked.size};$('#release-boxes').onclick=()=>release([...marked]);$('#release-all').onclick=()=>release([],true);$('#export-txt').onclick=()=>download('mailboxes.txt',S.mine.map(x=>x.address).join('\n'));$('#export-csv').onclick=()=>download('mailboxes.csv','email,visibility\n'+S.mine.map(x=>x.address+','+x.visibility).join('\n'),'text/csv');
}
function command(){const m=modal(t('Tìm nhanh','Quick switch'),'<div class="searchbox">'+icon('search')+'<input id="cmd-search" placeholder="'+t('Nhập email hoặc chức năng','Search email or page')+'"></div><div id="cmd-results" style="max-height:340px;overflow:auto;margin-top:10px"></div>');const items=[...recentAddresses().filter(x=>!S.mine.some(m=>m.address===x.address)).map(x=>({label:x.address,path:urlAddress(x.address)})),...S.mine.map(x=>({label:x.address,path:urlAddress(x.address)})),...navGroups().flatMap(([,a])=>a.map(x=>({label:x[2],path:x[1]})))];function draw(){const q=$('#cmd-search').value.toLowerCase();$('#cmd-results').innerHTML=items.filter(x=>x.label.toLowerCase().includes(q)).slice(0,20).map(x=>'<button class="navitem" data-command="'+esc(x.path)+'">'+icon('search','sm')+esc(x.label)+'</button>').join('');$$('[data-command]').forEach(b=>b.onclick=()=>{m.close();navigate(b.dataset.command)})}$('#cmd-search').oninput=draw;draw();$('#cmd-search').focus()}
document.addEventListener('click',e=>{const b=e.target.closest('[data-nav]');if(b){e.preventDefault();navigate(b.dataset.nav)}if(!e.target.closest('.sidebar,#mobile-toggle')){$('.sidebar.open')?.classList.remove('open');$('#mobile-toggle')?.setAttribute('aria-expanded','false')}if(!e.target.closest('.dropdown'))$$('details.dropdown[open]').forEach(x=>x.removeAttribute('open'))});
document.addEventListener('keydown',e=>{
 if(e.target?.matches?.('input,textarea,select,[contenteditable="true"]')||$('#modal')?.open)return;
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();command();return}
 if(!e.altKey||e.ctrlKey||e.metaKey||!isMailbox())return;
 const key=e.key.toLowerCase();
 if(key==='n'){e.preventDefault();quickCreate()}
 if(key==='r'){e.preventDefault();refresh(true)}
 if(key==='c'&&S.active){e.preventDefault();copy(S.active.address)}
});
window.addEventListener('popstate',()=>navigate(location.pathname,true));
const ctx={state:S,navigate,activate,authDialog,createDialog,loadMine,loadDomains,manageBoxes,footer,language,changeLang,applyTheme,toast};
async function init(){try{let [me,c]=await Promise.all([api('/me'),api('/settings')]);S.user=me.user;S.config=c.config;applyTheme(S.config);document.documentElement.lang=lang();await loadDomains();await loadMine();await navigate(location.pathname,true)}catch(e){app.innerHTML='<div class="boot"><p>'+esc(e.message)+'</p><button class="btn" id="retry">'+t('Thử lại','Retry')+'</button></div>';$('#retry').onclick=()=>location.reload()}}
initMusic();init();setInterval(()=>{if(!document.hidden&&isMailbox()&&S.active)refresh()},15000);setInterval(countdown,1000);setInterval(async()=>{try{const d=await api('/settings');if(JSON.stringify(d.config)!==JSON.stringify(S.config)){S.config=d.config;applyTheme(S.config);if(isMailbox()&&!S.busy&&!document.documentElement.classList.contains('reading-email'))renderInbox()}}catch{}},60000);
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
