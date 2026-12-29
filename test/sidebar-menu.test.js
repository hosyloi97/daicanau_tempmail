import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderSidebarAccordion,bindSidebarAccordion} from '../public/sidebar-menu.js';
const groups=[
 ['Hộp thư',[['inbox','/','Hộp thư đến'],['star','/favorites','Yêu thích']],'mail','inbox'],
 ['Tên miền',[['globe','/domains','Danh sách domain']],'domains','globe'],
 ['Công cụ',[['code','/api-docs','API Docs']],'tools','code'],
 ['Hỗ trợ',[['help','/faq','FAQ']],'support','help'],
 ['Hệ thống',[['settings','/settings','Cài đặt']],'system','settings']
];
test('default sidebar renders all headings collapsed, with current page marked',()=>{
 const html=renderSidebarAccordion(groups,'',p=>p==='/');
 assert.equal((html.match(/<details\b/g)||[]).length,5);
 assert.doesNotMatch(html,/<details[^>]*\bopen(?:[\s>])/);
 assert.match(html,/class="navgroup nav-accordion has-current" data-nav-group="mail"/);
 assert.match(html,/data-nav="\/" aria-current="page"/);
 assert.match(html,/data-nav="\/api-docs"/);
});
test('re-rendering preserves only the opened group without changing routes or translated text',()=>{
 const html=renderSidebarAccordion(groups,'tools',p=>p==='/api-docs');
 assert.equal((html.match(/<details[^>]*\bopen(?:[\s>])/g)||[]).length,1);
 assert.match(html,/data-nav-group="tools" open>/);
 assert.match(html,/data-nav="\/api-docs" aria-current="page"/);
 assert.match(renderSidebarAccordion([['Developer',groups[2][1],'tools','code']],'tools',()=>false),/data-nav-group="tools" open>/);
});
test('accordion clicks close previous group, toggle current group, and store selected key',()=>{
 const fakeGroup=key=>{
  const summary={handler:null,addEventListener(type,fn){assert.equal(type,'click');this.handler=fn}};
  return {dataset:{navGroup:key},open:false,querySelector(s){assert.equal(s,'summary');return summary},click(){let prevented=false;summary.handler({preventDefault(){prevented=true}});assert.equal(prevented,true)}};
 };
 const a=fakeGroup('mail'),b=fakeGroup('domains'),c=fakeGroup('tools'),keys=[];
 bindSidebarAccordion({querySelectorAll(s){assert.equal(s,'details[data-nav-group]');return [a,b,c]}},x=>keys.push(x));
 a.click();assert.deepEqual([a.open,b.open,c.open],[true,false,false]);
 b.click();assert.deepEqual([a.open,b.open,c.open],[false,true,false]);
 b.click();assert.deepEqual([a.open,b.open,c.open],[false,false,false]);
 c.click();assert.deepEqual([a.open,b.open,c.open],[false,false,true]);
 assert.deepEqual(keys,['mail','domains','','tools']);
});
