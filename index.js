// Invented examples for storage tests. Matching a real name is coincidental.
export const samples = Object.freeze([
  ['vi','Đỗ Hà An','Vietnamese tone marks and Đ'],
  ['id','Cahaya','Single name'],
  ['ga','Nóra O’Dálaigh','Curly apostrophe'],
  ['quote',"Rin D'Anjou",'Straight apostrophe'],
  ['zh','林安','No separating space'],
  ['ja','森 ひかり','Mixed scripts'],
  ['ar','نور الهادي','Right-to-left text'],
  ['hi','काव्या मेहरा','Devanagari vowel signs'],
  ['nl','Isa van der Zee','Lowercase particles'],
  ['tr','İpek Işık','Dotted and dotless I'],
  ['hyphen','Ana-María Sol','Hyphenated given name'],
  ['nfd','Rene\u0301 Vela','Combining acute accent'],
  ['astral','𠮷野 咲','A character outside the BMP'],
  ['nbsp','Anne\u00A0Le Pen','Nonbreaking space'],
  ['short','李','One character'],
  ['long','Elena María del Carmen Villaverde de la Vega','Long multi-part name']
].map(([id,value,detail])=>Object.freeze({id,value,detail})))

export function codePoints(value) {
  return Array.from(value, c => 'U+' + c.codePointAt(0).toString(16).toUpperCase().padStart(4,'0'))
}
function checkMode(mode) {
  if (!['nfc','exact'].includes(mode)) throw new RangeError('Choose nfc or exact comparison.')
}

export function compareName(input, output, mode='nfc') {
  checkMode(mode)
  if (typeof input !== 'string' || !input) throw new TypeError('Use a nonempty name string.')
  if (typeof output !== 'string') throw new TypeError('The saved name must be a string.')
  const same = input === output
  const equivalent = input.normalize('NFC') === output.normalize('NFC')
  const folded = value => value.normalize('NFD').replace(/\p{M}/gu,'')
  const squeeze = value => value.trim().replace(/\s+/gu,' ')
  const a = input.normalize(), b = output.normalize()
  const prefix = a.startsWith(b)
  const reason = same ? 'unchanged' : equivalent ? 'normalization' :
    !b ? 'empty' : b.includes('\uFFFD') && !a.includes('\uFFFD') ? 'replacement character' :
    squeeze(a) === squeeze(b) ? 'spacing' :
    a.toLowerCase() === b.toLowerCase() ? 'letter case' :
    folded(a) === folded(b) ? 'diacritics or marks' :
    a.replace(/[’‘]/g,"'") === b.replace(/[’‘]/g,"'") ? 'apostrophe style' :
    a.replace(/\p{P}/gu,'') === b.replace(/\p{P}/gu,'') ? 'punctuation' :
    // At a split, the last saved code unit starts a two-unit character in the input.
    prefix && a.codePointAt(b.length - 1) > 0xFFFF ? 'split surrogate pair' :
    prefix ? 'shortened' : 'different text'
  const original = codePoints(input), saved = codePoints(output)
  let index = 0
  while (index < original.length && original[index] === saved[index]) index++
  return {
    ok: mode === 'nfc' ? equivalent : same, reason,
    firstDifference: same ? null : {index,expected:original[index] ?? null,actual:saved[index] ?? null}
  }
}

export async function testNames(roundTrip, {mode='nfc', cases=samples}={}) {
  checkMode(mode)
  if (typeof roundTrip!=='function') throw new TypeError('Pass a function that saves and reads a name.')
  if (!Array.isArray(cases) || !cases.length) throw Error('Supply at least one test case.')
  const ids = new Set()
  for (const item of cases) {
    if (typeof item?.id!=='string' || !item.id.trim() || ids.has(item.id) ||
        typeof item.value!=='string' || !item.value) throw Error('Each case needs a unique id and nonempty value.')
    ids.add(item.id)
  }
  const results=[]
  for (const {id,value} of cases) {
    let output
    try { output = await roundTrip(value,id) }
    catch {
      results.push({id,ok:false,reason:'callback threw',firstDifference:null})
      continue
    }
    if (typeof output !== 'string') results.push({id,ok:false,reason:'no string returned',firstDifference:null})
    else results.push({id,...compareName(value,output,mode)})
  }
  return results
}

export async function assertNames(roundTrip, options) {
  const results = await testNames(roundTrip, options)
  const failures = results.filter(r=>!r.ok)
  if (failures.length) {
    const error = new Error(failures.map(r=>r.id+' ('+r.reason+')').join(', '))
    error.failures = failures
    throw error
  }
  return results
}
