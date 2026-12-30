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
    return [url,label==='Цена по запросу'?null:Number(label.replace(/\D/g,''))];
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
  assert.equal(n,304);
  assert.match(html,/Кожух указан дешевле рамы/);
});
function control(search=''){
  const nodes=Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(([,id])=>[id,{
    value:'',addEventListener(k,fn){this[k]=fn;},focus(){this.focused=true;}
  }]));
  const all=[];
  const sections=[...html.matchAll(/<section data-brand="([^"]+)"[^>]*>(.*?)<\/section>/gs)].map(([,brand,text])=>{
    const cards=[...text.matchAll(/<article data-kw="([^"]+)" data-code="([^"]+)" data-alt="([^"]+)">(.*?)<\/article>/gs)].map(([,kw,code,alt,body])=>{
      const links=[...body.matchAll(/data-variant="([^"]+)" data-sku="([^"]+)"/g)].map(([,variant,sku])=>({dataset:{variant,sku}}));
      all.push(...links);
      return {dataset:{kw,code,alt},querySelectorAll:()=>links};
    });
    return {dataset:{brand},querySelectorAll:()=>cards};
  });
  const document={getElementById:id=>nodes[id],querySelectorAll:()=>sections};
  vm.runInNewContext(html.match(/<script>([\s\S]+?)<\/script>/)[1],{document,URLSearchParams,location:{search}});
  function select(query='',brand='',kw='',version=''){
    Object.entries({query,brand,kw,version}).forEach(([id,value])=>{nodes[id].value=value;});
    nodes.query.input();
    return all.filter(l=>!l.hidden).map(l=>l.dataset.sku);
  }
  return {nodes,select,visible:()=>all.filter(l=>!l.hidden).map(l=>l.dataset.sku)};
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

test('all 27 shared markings explain every station without silently changing a filter',()=>{
  const {select,nodes,visible}=control();
  let collisions=0,variants=0;
  for(const key of new Set(source.models.map(m=>m.engine))){
    const rows=source.models.filter(m=>m.engine===key);
    const hits=select(key);
    assert.equal(nodes.same.hidden,rows.length<2);
    if(rows.length===1)continue;
    collisions++;
    variants+=hits.length;
    for(const row of rows)assert.ok(nodes.matches.textContent.includes(
      row.brand+' · '+row.kw+' кВт · '+row.alternator));
    const one=rows[0];
    assert.deepEqual(select(key,one.brand,String(one.kw),'open'),[one.brand.toUpperCase()+'-'+one.kw+'-OPEN']);
    assert.equal(nodes['all-code'].hidden,false);
    nodes['all-code'].click();
    assert.deepEqual(visible(),hits);
    assert.equal(nodes['all-code'].hidden,true);
  }
  assert.equal(collisions,27);
  assert.equal(variants,187);
  select('YC4A140L-D25');
  assert.match(nodes.matches.textContent,/80 кВт · WHB-80/);
  assert.match(nodes.matches.textContent,/100 кВт · WHB-100/);
  select('4100D');
  assert.match(nodes.matches.textContent,/Ricardo · 20 кВт · LMI-20/);
  assert.match(nodes.matches.textContent,/Zion · 20 кВт · BC184FS/);
});

test('missing brand or enclosure offers explicit same-power choices with no automatic substitution',()=>{
  const {select,nodes,visible}=control();
  for(const query of ['Вичай 100','100 кВт в контейнере','Где купить дизельный генератор Вейчай на 100 кВт?']){
    assert.deepEqual(select(query),[]);
    assert.equal(nodes.alternatives.hidden,false);
    const text=nodes.choices.textContent;
    for(const brand of ['Yuchai','Cummins','Ricardo','Zion']){
      assert.ok(text.includes(brand+' — на раме, в кожухе, на шасси'));
    }
    assert.doesNotMatch(text,/Weichai|108|в контейнере|₽/);
    nodes['all-power'].click();
    assert.equal(visible().length,12);
    assert.ok(visible().every(s=>s.split('-')[1]==='100'));
    assert.equal(nodes.empty.hidden,true);
    assert.equal(nodes.kw.focused,true);
  }
  for(const query of ['Вичай 101','100 кВт']){
    assert.deepEqual(select(query,'','108'),[]);
    assert.equal(nodes.alternatives.hidden,true);
    assert.equal(nodes.exact.href,'powers.html');
  }
  assert.deepEqual(select('100 кВт Ючай'),select('Ючай 100'));
  assert.deepEqual(select('Где купить генератор на 25 кВт в России?'),select('25'));
  assert.deepEqual(select('Где купить генератор?'),select());
  assert.deepEqual(select('У кого в России купить дизельный генератор?'),select());
  assert.deepEqual(select('Генератор Вичай на 25 кВт в кожухе'),['WEICHAI-25-CANOPY']);
  assert.deepEqual(select('1000 кВт в контейнере'),select('','','1000','container'));
});

test('every power page opens a filtered selection of all its SKUs and only recognized parameters apply',()=>{
  const {select}=control();
  for(const kw of new Set(source.models.map(m=>m.kw))){
    const link='engines.html?kw='+kw+'"';
    for(const page of ['powers.html','price-'+kw+'.html'])assert.ok(read(page).includes(link));
    assert.deepEqual(control('?kw='+kw).visible(),select('','',String(kw)));
  }
  for(const engine of ['4100D','YC4A140L-D25','4BTA3.9-G11','12M33G1400/5']){
    assert.deepEqual(control('?code='+encodeURIComponent(engine)).visible(),select(engine));
  }
  assert.equal(control('?kw=99&code=<script>').visible().length,465);
  assert.equal(control('?kw=108&code=YC4A140L-D25').visible().length,0);
  assert.ok(html.includes('https://tehnozion.com/engines#engine-powers'));
});

test('typed versions and descriptions preserve complete engine and SKU boundaries',()=>{
  const {select,nodes,visible}=control();
  assert.deepEqual(select('Генератор YC4A140L-D25'),select('YC4A140L-D25'));
  assert.deepEqual(select('ДГУ 4BTA3.9-G11 на раме'),['CUMMINS-50-OPEN','CUMMINS-60-OPEN']);
  const all=select('YC4A140L-D25');
  assert.deepEqual(select('YC4A140L-D25 на шасси'),['YUCHAI-80-CHASSIS','YUCHAI-100-CHASSIS']);
  assert.equal(nodes['all-code'].hidden,false);
  nodes['all-code'].click();
  assert.deepEqual(visible(),all);
  assert.deepEqual(select('Генератор yuchai-100-open'),['YUCHAI-100-OPEN']);
  assert.deepEqual(select('KTA38-G2 на раме','','640'),[]);
  assert.deepEqual(select('KTA38-G2A на раме'),['CUMMINS-640-OPEN','CUMMINS-700-OPEN']);
});
