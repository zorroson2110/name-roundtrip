const $ = id => document.getElementById(id)
const pageSize = 20
let report, page = 0

function invalidate() {
  report = null
  $('report').hidden = $('error').hidden = $('no-id-match').hidden = true
  $('rows').replaceChildren()
  $('compare').disabled = panels.some(p => !p.ready)
}

function panel(side, number) {
  const section = $('panel').content.firstElementChild.cloneNode(true)
  section.id = side.toLowerCase()
  const el = part => section.querySelector('.' + part)
  const file = el('file'), sep = el('separator'), key = el('key'), name = el('name')
  const state = {file, sep, key, name, text: '', ready: false}
  let generation = 0, example = false
  section.querySelector('h2').textContent = side
  el('tag').textContent = number
  for (const [input,label] of [[file,'file'],[sep,'separator'],[key,'ID'],[name,'name']]) {
    input.setAttribute('aria-label', side + ' ' + label)
  }
  const hint = (message, bad = false) => {
    el('hint').textContent = message
    el('hint').classList.toggle('bad', bad)
  }
  function reset() {
    state.ready = false
    for (const select of [key,name]) {
      select.replaceChildren()
      select.disabled = true
    }
    invalidate()
  }
  function inspect() {
    reset()
    if (!state.text) return
    try {
      const headers = csvHeaders(state.text, sep.value)
      for (const [select,preferred] of [[key,'id'],[name,'name']]) {
        select.add(new Option('Choose column', ''))
        headers.forEach(header => select.add(new Option(header,header)))
        select.disabled = false
        if (headers.includes(preferred)) select.value = preferred
      }
      hint((example ? 'Sample data · ' : '') + headers.length + ' columns. Check the selections.')
      state.ready = true
      invalidate()
    } catch (error) { hint(error.message, true) }
  }
  state.load = (text = '') => {
    generation++
    file.value = ''
    sep.value = 'comma'
    state.text = text
    example = !!text
    inspect()
    if (!text) hint('Select a file to see its columns.')
  }
  file.onchange = async () => {
    const current = ++generation, chosen = file.files[0]
    if (!chosen) return state.load()
    state.text = ''
    example = false
    reset()
    hint('Reading file…')
    try {
      if (chosen.size > MAX_BYTES) throw new CSVError('Use a file up to 4 MiB.')
      const bytes = await chosen.arrayBuffer()
      if (current !== generation) return
      state.text = decodeCSV(bytes)
      if (!state.text) throw new CSVError('Choose a file with data.')
      inspect()
    } catch (error) {
      if (current === generation) hint(error instanceof CSVError ? error.message : 'Could not read the file.', true)
    }
  }
  sep.onchange = inspect
  name.onchange = key.onchange = invalidate
  $('panels').append(section)
  return state
}

const panels = [panel('Before','01'), panel('After','02')]
const [left,right] = panels

function append(parent, tag, value) {
  const element = document.createElement(tag)
  element.textContent = value
  parent.append(element)
  return element
}

function showPage() {
  const reason = $('reason').value
  const diffs = reason ? report.differences.filter(item => item.reason === reason) : report.differences
  const start = page * pageSize
  $('rows').replaceChildren()
  for (const item of diffs.slice(start, start + pageSize)) {
    const row = append($('rows'), 'tr', '')
    for (const value of [item.before, item.after, item.reason]) append(row, 'td', value ?? '—')
  }
  $('page').textContent = (start+1) + '–' + Math.min(start+pageSize,diffs.length) + ' of ' + diffs.length
  $('prev').disabled = page === 0
  $('next').disabled = start + pageSize >= diffs.length
  $('detail').hidden = report.ok
  document.querySelector('.pages').hidden = diffs.length <= pageSize
}

function compare() {
  invalidate()
  try {
    report = compareCSV(left.text, right.text, {
      id:left.key.value, name:left.name.value, delimiter:left.sep.value,
      afterId:right.key.value, afterName:right.name.value, afterDelimiter:right.sep.value,
      mode:$('mode').value
    })
  } catch (error) {
    $('error').textContent = error instanceof CSVError ? error.message : 'Could not compare these files.'
    $('error').hidden = false
    return
  }
  const total = report.differences.length
  $('summary').textContent = report.ok ? 'All names match' :
    total + (total === 1 ? ' record to check' : ' records to check')
  $('stats').replaceChildren()
  for (const [key,value] of Object.entries(report.counts)) {
    const stat = append($('stats'), 'div', '')
    append(stat,'span',key.toUpperCase())
    append(stat,'b',value)
    if (key !== 'matched' && value) stat.className = 'alert'
  }
  const {matched, changed, missing, added} = report.counts
  $('no-id-match').hidden = !(matched === 0 && changed === 0 && missing > 0 && added > 0)
  $('reason').replaceChildren(new Option('All changes',''))
  for (const reason of new Set(report.differences.map(item => item.reason))) {
    $('reason').add(new Option(reason,reason))
  }
  page = 0
  showPage()
  $('report').hidden = false
  $('report').scrollIntoView({block:'nearest'})
}

$('reason').onchange = () => { page = 0; showPage() }
$('prev').onclick = () => { page--; showPage() }
$('next').onclick = () => { page++; showPage() }
$('compare').onclick = compare
$('mode').onchange = invalidate
$('clear').onclick = () => {
  panels.forEach(p => p.load())
  $('mode').value = 'nfc'
}
$('sample').onclick = () => {
  $('mode').value = 'nfc'
  left.load('id,name\n01,Đỗ Hà An\n02,李\n03,Rene\u0301 Vela\n04,Isa van der Zee\n05,"Sol, Ana"')
  right.load('id,name\n03,René Vela\n01,Đo Ha An\n05,"Sol, Ana"\n04,Isa\n06,Cahaya')
  compare()
}
$('save').onclick = () => {
  if (!report) return
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([JSON.stringify(report,null,2)+'\n'], {type:'application/json'}))
  link.download = 'name-roundtrip-report.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 2500)
}
$('clear').onclick()
