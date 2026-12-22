import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {testNames,assertNames,samples,compareName,codePoints} from '../index.js'
test('all samples survive JSON',async()=>{
  const results=await assertNames(s=>JSON.parse(JSON.stringify(s)))
  assert.equal(results.length,samples.length)
})
test('equivalent encodings are accepted unless exact',()=>{
  assert.equal(compareName('e\u0301','é').ok,true)
  assert.equal(compareName('e\u0301','é','exact').ok,false)
})
test('a supplementary character occupies one position',()=>{
  assert.deepEqual(codePoints('𠮷'),['U+20BB7'])
  assert.equal(compareName('𠮷安','𠮷').firstDifference.index,1)
})
test('a slice through 𠮷 leaves only the first UTF-16 code unit',()=>{
  const name='𠮷野 咲'
  assert.deepEqual(compareName(name,name.slice(0,1)),{
    ok:false,reason:'split surrogate pair',
    firstDifference:{index:0,expected:'U+20BB7',actual:'U+D842'}
  })
})
test('a slice after 𠮷 keeps the character intact',()=>{
  const name='𠮷野 咲'
  const saved=name.slice(0,2)
  assert.equal(compareName('𠮷',saved).ok,true)
  assert.deepEqual(compareName(name,saved),{
    ok:false,reason:'shortened',
    firstDifference:{index:1,expected:'U+91CE',actual:null}
  })
})
for(const [a,b,reason] of [['Đỗ','Đo','diacritics or marks'],['O’Neal',"O'Neal",'apostrophe style'],
  ['李','','empty'],['An Hà','An','shortened'],['A-B','AB','punctuation'],
  ['A b','A B','letter case'],['A\u00a0B','A B','spacing'],['李','�','replacement character']]){
  test(reason,()=>assert.equal(compareName(a,b).reason,reason))
}
test('reject duplicate ids before running any callback',async()=>{
  let calls=0
  await assert.rejects(testNames(()=>calls++,{cases:[samples[0],samples[0]]}),/unique/)
  assert.equal(calls,0)
})
test('collect failures without echoing exception text',async()=>{
  const r=await testNames((s,id)=>{if(id==='vi') throw Error('PRIVATE'); return id==='id'?null:s})
  assert.equal(r.filter(x=>!x.ok).length,2)
  assert.ok(!JSON.stringify(r).includes('PRIVATE'))
})
test('async assertion identifies failed case',async()=>{
  await assert.rejects(assertNames(async s=>s.replace('Đ','D')),/vi/)
})
test('minimum-length example explains the rejection and runs the control',()=>{
  const output=execFileSync(process.execPath,['examples/minimum-length.js'],{
    cwd:new URL('..',import.meta.url),encoding:'utf8'
  })
  assert.deepEqual(output.trim().split(/\r?\n/),[
    'short (李): rejected: this form requires at least two characters',
    'zh (林安): unchanged'
  ])
})
test('reject empty suite',async()=>{
  await assert.rejects(assertNames(s=>s,{cases:[]}),/at least one/)
})
