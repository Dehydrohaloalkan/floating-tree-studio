// Run with node test-units.mjs
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {measureTree,setTreeGap} from './dimensions.js';
import {runInNewContext} from 'node:vm';

for(const [locale,expected] of [['en-US',true],['en-GB',false],['es-US',true],['ru-RU',false]]){
  const context={navigator:{language:locale},URL,location:{href:'https://example.test/en/'},
    document:{documentElement:{lang:'en'},addEventListener(){}}};
  runInNewContext(readFileSync(new URL('./preferences.js',import.meta.url),'utf8'),context);
  globalThis.podves=context.podves;
  const {us,configure,readLength,fmt,total,tr}=await import('./units.js?'+locale);
  assert.equal(us,expected);
  const input={dataset:{}};
  const read=value=>readLength({...input,valueAsNumber:Number(value)});
  configure(input,20,200,43);
  assert.equal(read(input.value),43);
  assert.equal(read(input.min),20);
  assert.equal(read(input.max),200);
  assert.equal(fmt(70),us?'27.56':'70');
  assert.equal(total(35.804),us?'117.47':'35.804');
  assert.equal(tr('Контроль · 100 мм'),us?'Test · 4 in':'Test · 100 mm');
  if(us){
    assert.equal(read(12),30.48);
    const items=[{drop:30,height:7},{drop:90,height:10}];
    setTreeGap(items,read(12));
    assert.equal(measureTree(items).gap,30.48);
    assert.equal(measureTree(items).height,70);
  }
}
