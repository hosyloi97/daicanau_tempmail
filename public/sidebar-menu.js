import {esc,icon} from './util.js?v=3.1';

// Stable group keys are independent of translated labels and current URLs.
export function renderSidebarAccordion(groups,opened,isCurrent){
 return groups.map(([name,items,key,glyph])=>{
  const current=items.some(([,path])=>isCurrent(path));
  const links=items.map(([i,path,label])=>{
   const active=isCurrent(path);
   return '<button type="button" class="navitem'+(active?' active':'')+'" data-nav="'+esc(path)+'"'+(active?' aria-current="page"':'')+'>'+icon(i)+'<span>'+esc(label)+'</span></button>';
  }).join('');
  return '<details class="navgroup nav-accordion'+(current?' has-current':'')+'" data-nav-group="'+esc(key)+'"'+(key===opened?' open':'')+'><summary class="nav-accordion-heading">'+icon(glyph)+'<span>'+esc(name)+'</span>'+icon('chevron','nav-accordion-arrow sm')+'</summary><div class="nav-accordion-items">'+links+'</div></details>';
 }).join('');
}

// Native details/summary keeps keyboard and accessibility behavior. Intercept
// its click to enforce a single open group in every supported browser.
export function bindSidebarAccordion(root,onChange){
 const groups=[...root.querySelectorAll('details[data-nav-group]')];
 for(const group of groups){
  const summary=group.querySelector('summary');
  summary.addEventListener('click',event=>{
   event.preventDefault();
   const next=group.open?'':group.dataset.navGroup;
   for(const item of groups)item.open=item.dataset.navGroup===next;
   onChange(next);
  });
 }
}
