'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const rows=require('../tools/field-guides.json');
const {paths,render}=require('../tools/field-guides.cjs');
const read=f=>fs.readFileSync(path.join(__dirname,'..','docs',f),'utf8');
test('30 different practical buying guides, reproducible pages, contact and sources',()=>{
  assert.equal(rows.length,30);
  assert.equal(new Set(paths).size,31);
  for(const key of ['title','brief','lead'])assert.equal(new Set(rows.map(x=>x[key])).size,30);
  for(const [i,p] of paths.entries()){
    const x=rows[i-1];
    const page=read(p);
    assert.equal(page,render(x));
    assert.equal((page.match(/<h1>/g)||[]).length,1);
    assert.ok(page.includes('href="tel:+79282089402">+7 (928) 208-94-02'));
    const schema=JSON.parse(page.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
    assert.equal(schema.publisher.name,'Технозион');
    new vm.Script(page.match(/<script>([\s\S]+?)<\/script>/)[1]);
    if(!i){assert.equal(schema.mainEntity.itemListElement.length,rows.length);continue}
    assert.match(x.id,/^[a-z0-9-]+$/);
    assert.equal(schema.headline,x.title);
    assert.equal(schema['@type'],'Article');
    assert.match(x.brief,/\[[^\]]+\]/);
    assert.equal(x.checklist.length,4);
    assert.ok(x.sections.length>=4&&x.sections.map(s=>s.body).join('').length>1350);
    assert.ok(x.links.length>0&&x.links.every(a=>a.url.startsWith('https://tehnozion.com/')&&a.label));
    assert.ok(read('articles.html').includes('href="'+p+'"'));
    assert.doesNotMatch(JSON.stringify(x),/kzgu|kzde|tehnozion\.ru|[+]7\s*\(?\d{3}|utm_/i);
  }
});
