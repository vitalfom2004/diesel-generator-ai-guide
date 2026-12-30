'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const {render} = require('../tools/engines.cjs');
const source = require('../tools/engine-catalog.json');
const read = f=>fs.readFileSync(path.join(__dirname,'..','docs',f),'utf8');
const html = read('engines.html');
test('the offline finder exposes every variant, source, price label and the sales number in static HTML',()=>{
  assert.equal(html,render());
  for(const entry of ['index.html','powers.html','sitemap.xml']) assert.ok(read(entry).includes('engines.html'));
  const ld=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
  assert.equal(ld.publisher.telephone,'+79282089402');
  assert.equal(ld.citation,'https://tehnozion.com/catalog-price.csv');
  assert.equal(ld.dateModified,source.checked);
  for(const item of ld.mainEntity.itemListElement)assert.ok(html.includes('href="'+item.url+'#engine-comparison"'));
  assert.equal(ld.mainEntity.itemListElement.length,6);
  assert.equal((html.match(/href="tel:\+79282089402">\+7 \(928\) 208-94-02</g)||[]).length,3);
  assert.equal(source.models.length,152);
  assert.equal(new Set(source.models.map(m=>m.kw)).size,45);
  const links=[...html.matchAll(/data-sku="([^"]+)" href="([^"]+)"><span>[^<]+<\/span><b>([^<]+)<\/b>/g)];
  assert.equal(links.length,465);
  assert.equal(new Set(links.map(r=>r[1])).size,465);
  assert.equal(new Set(links.map(r=>r[2])).size,465);
  assert.equal(links.filter(r=>r[3]==='Цена по запросу').length,169);
  const prices=new Map(links.map(([,sku,url,label])=>{
    assert.equal(url,'https://tehnozion.com/catalog/'+sku.toLowerCase().replace(/-open$/,''));
    return [url,Number(label.replace(/\D/g,''))];
  }));
  let n=0;
  for(const g of require('../docs/powers.json').groups) for(const row of g.models) {
    const m=source.models.find(x=>x.kw===g.kw&&x.brand===row.brand);
    assert.equal(m.engine,row.engine); assert.equal(m.alternator,row.alternator);
    for(const k of ['open','canopy']){
      assert.equal(prices.get(row[k].url),row[k].rub_from);
      n++;
    }
  }
  assert.equal(n,288);
  assert.match(html,/Кожух указан дешевле рамы/);
});
function control(){
  const nodes=Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(([,id])=>[id,{
    value:'',addEventListener(k,fn){this[k]=fn;},focus(){this.focused=true;}
  }]));
  const all=[];
  const sections=[...html.matchAll(/<section data-brand="([^"]+)"[^>]*>(.*?)<\/section>/gs)].map(([,brand,text])=>{
    const cards=[...text.matchAll(/<article data-kw="([^"]+)" data-code="([^"]+)">(.*?)<\/article>/gs)].map(([,kw,code,body])=>{
      const links=[...body.matchAll(/data-variant="([^"]+)" data-sku="([^"]+)"/g)].map(([,variant,sku])=>({dataset:{variant,sku}}));
      all.push(...links);
      return {dataset:{kw,code},querySelectorAll:()=>links};
    });
    return {dataset:{brand},querySelectorAll:()=>cards};
  });
  const document={getElementById:id=>nodes[id],querySelectorAll:()=>sections};
  vm.runInNewContext(html.match(/<script>([\s\S]+?)<\/script>/)[1],{document});
  function select(query='',brand='',kw='',version=''){
    Object.entries({query,brand,kw,version}).forEach(([id,value])=>{nodes[id].value=value;});
    nodes.query.input();
    return all.filter(l=>!l.hidden).map(l=>l.dataset.sku);
  }
  return {nodes,select};
}
test('exact power, Cyrillic names, codes and empty states do not substitute other models',()=>{
  const {select,nodes}=control();
  assert.equal(select().length,465);
  assert.deepEqual(select('Ючай 100','','','open'),['YUCHAI-100-OPEN']);
  assert.deepEqual(select('КАММИНС 60 кВт','','','canopy'),['CUMMINS-60-CANOPY']);
  assert.deepEqual(select('Вичай 30'),[]);
  assert.equal(nodes.exact.href,'powers.html#kw-30');
  assert.deepEqual(select('Ючай 67'),[]);
  assert.equal(nodes.exact.href,'powers.html');
  assert.deepEqual(select('weIChai-25-open'),['WEICHAI-25-OPEN']);
  assert.deepEqual(select('YC4A140L-D25','','','open'),['YUCHAI-80-OPEN','YUCHAI-100-OPEN']);
  assert.deepEqual(select('Yuchai-100'),select('','Yuchai','100'));
  assert.deepEqual(select('100 кВт'),select('','','100'));
  assert.deepEqual(select('100','Weichai'),[]);
  assert.equal(nodes.empty.hidden,false);
  nodes.reset.click();
  assert.equal(nodes.count.textContent,'Моделей — 152 · Исполнений — 465');
  assert.equal(nodes.query.focused,true);
  assert.equal(nodes.empty.hidden,true);
});
test('all 45 nominal outputs and all 465 SKUs work independently',()=>{
  const {select}=control();
  for(const kw of new Set(source.models.map(m=>m.kw))){
    const rows=select('','',String(kw));
    assert.ok(rows.length&&rows.every(s=>s.split('-')[1]===String(kw)));
  }
  for(const sku of select()) assert.deepEqual(select(sku),[sku]);
});
test('a complete engine marking takes precedence over longer codes, even with other filters',()=>{
  const {select}=control();
  const keys=new Set(source.models.map(m=>m.engine));
  assert.equal(keys.size,117);
  for(const key of keys){
    const expected=source.models.filter(m=>m.engine===key).flatMap(m=>
      Object.keys(m.versions).map(k=>[m.brand,m.kw,k].join('-').toUpperCase()));
    assert.deepEqual(select(key.toLowerCase()).sort(),expected.sort(),key);
  }
  assert.deepEqual(select('KTA38-G2','','640'),[]);
  assert.deepEqual(select('6105AZLD','Ricardo'),[]);
  assert.deepEqual(select('KTA38-G2A','','','open'),['CUMMINS-640-OPEN','CUMMINS-700-OPEN']);
  assert.ok(select('KTA38-G','','','open').length>=3);
  assert.deepEqual(select('6105AZ','','','open').sort(),['RICARDO-100-OPEN','ZION-100-OPEN']);
});
