import { readSound, summarize, isComplete, toSyx, fromSyx } from './protocol.js';
import { demoPorts } from './demo.js';

const $ = id => document.getElementById(id);
const VERSION = '0.2', STORE = 'cp88-werkkopie';
let midi = null, demo = null, goodOutput = null, busy = false, cancel = false;
let sounds = {}, page = 1, selected = null;

const log = text => { $('log').textContent += `${new Date().toLocaleTimeString('nl-NL')}  ${text}\n`; };
const status = (text, kind = '') => { $('status').textContent = text; $('status').className = kind; };
const looksLikeCp = p => /CP\s?(88|73)/i.test(p.name || '');
const ports = map => Array.from(map.values()).filter(p => p.state !== 'disconnected');
const inputs = () => demo ? demo.inputs : midi ? ports(midi.inputs) : [];
const outputs = () => demo ? demo.outputs : midi ? ports(midi.outputs) : [];

// Werkkopie bewaren op dit apparaat. Demoklanken worden nooit bewaard.
function persist() {
  if (demo) return;
  try { localStorage.setItem(STORE, btoa(Array.from(toSyx(sounds), b => String.fromCharCode(b)).join(''))); }
  catch (e) { log(`Werkkopie niet bewaard: ${e.message}`); status('Let op: de werkkopie is niet bewaard. Sla een backup op.', 'bad'); }
}
function restore() {
  try {
    const text = localStorage.getItem(STORE);
    return text ? fromSyx(Uint8Array.from(atob(text), c => c.charCodeAt(0))) : {};
  } catch (e) { log(`Werkkopie niet geladen: ${e.message}`); return {}; }
}

function render() {
  const available = outputs().length > 0;
  $('page').value = page;
  $('prev').disabled = page === 1;
  $('next').disabled = page === 40;
  $('grid').replaceChildren(...Array.from({ length: 8 }, (_, i) => {
    const key = `${page}:${i + 1}`, info = sounds[key] && summarize(sounds[key]);
    const tile = document.createElement('button');
    tile.className = `tile${info ? '' : ' empty'}${selected === key ? ' selected' : ''}`;
    const number = Object.assign(document.createElement('small'), { textContent: i + 1 });
    const name = Object.assign(document.createElement('strong'), { textContent: info ? info.name || '(geen naam)' : 'niet uitgelezen' });
    const badges = document.createElement('span');
    badges.textContent = info ? info.sections.filter(s => s.on).map(s => s.label).join(' · ') : '';
    tile.append(number, name, badges);
    tile.onclick = () => { selected = key; render(); };
    return tile;
  }));
  const info = selected && sounds[selected] && summarize(sounds[selected]);
  $('detail').hidden = !selected;
  if (selected) {
    const [p, s] = selected.split(':');
    $('slot').textContent = `Pagina ${p}, plek ${s}`;
    $('name').textContent = info ? info.name || '(geen naam)' : 'Niet uitgelezen';
    $('sections').replaceChildren(...(info?.sections || []).map(x => Object.assign(document.createElement('li'),
      { className: x.on ? 'on' : '', textContent: `${x.label}: ${x.on ? 'aan' : 'uit'}, volume ${x.volume}` })));
  }
  const total = Object.keys(sounds).length;
  $('count').textContent = `${total} van 320 klanken in de app`;
  for (const id of ['readOne', 'readPage', 'readRange', 'readAll']) $(id).disabled = busy || !available;
  $('readOne').disabled ||= !selected;
  for (const id of ['open', 'connect', 'demo']) $(id).disabled = busy;
  $('save').disabled = busy || !total;
  $('progress').hidden = !busy;
  $('demoBanner').hidden = !demo;
}

// Leest één klank; probeert de bekende uitgang eerst, daarna de andere CP-poorten.
async function fetchSound(p, s) {
  const outs = outputs();
  const preferred = outs.find(o => o.id === goodOutput) || outs.find(o => o.id === $('output').value);
  const candidates = [preferred, ...outs.filter(o => o !== preferred && looksLikeCp(o))].filter(Boolean);
  let error = new Error('Geen MIDI-uitgang');
  for (let attempt = 0; attempt < 2; attempt++) {
    for (const output of candidates) {
      try {
        const reply = await readSound(inputs(), output, p, s);
        if (!isComplete(reply.blocks)) throw new Error(`onvolledig antwoord (${reply.blocks.length} berichten, ${reply.badChecksums} checksumfouten)`);
        if (goodOutput !== output.id) log(`CP antwoordt via "${output.name}" → "${reply.input.name}"`);
        goodOutput = output.id;
        return reply.blocks;
      } catch (e) { error = e; log(`${p}:${s} via "${output.name}": ${e.message}`); }
    }
  }
  throw error;
}

async function read(keys) {
  busy = true; cancel = false;
  $('bar').max = keys.length; $('bar').value = 0;
  status('Bezig met uitlezen…');
  render();
  let done = 0, failed = [], inRow = 0, lock = null;
  try { lock = await navigator.wakeLock?.request('screen'); } catch { /* niet kritisch */ }
  const started = Date.now();
  for (const key of keys) {
    if (cancel || inRow >= 3) break;
    const [p, s] = key.split(':').map(Number);
    try { sounds[key] = await fetchSound(p, s); done++; inRow = 0; }
    catch { failed.push(key); inRow++; if (!done) break; }
    $('bar').value = done + failed.length;
    const left = Math.round((Date.now() - started) / (done + failed.length) * (keys.length - done - failed.length) / 1000);
    $('progressText').textContent = `${done + failed.length} van ${keys.length}, nog ongeveer ${left} s`;
    if (s === 8 || keys.length < 8) { persist(); render(); }
  }
  lock?.release();
  busy = false;
  persist();
  render();
  log(`Uitgelezen: ${done} van ${keys.length}, mislukt: ${failed.join(' ') || 'geen'}, ${Math.round((Date.now() - started) / 1000)} s`);
  if (!done && failed.length) status('De CP88 antwoordt niet. Kopieer het logboek en stuur het mij.', 'bad');
  else if (failed.length) status(`${done} klanken uitgelezen, ${failed.length} mislukt. Zie het logboek.`, 'bad');
  else if (cancel) status(`Gestopt na ${done} klanken.`);
  else status(`${done} ${done === 1 ? 'klank' : 'klanken'} uitgelezen.`, 'good');
}

const pageKeys = (from, to) => Array.from({ length: (to - from + 1) * 8 }, (_, i) => `${from + Math.floor(i / 8)}:${i % 8 + 1}`);

function refresh() {
  if (demo || !midi) return;
  const outs = outputs().sort((a, b) => looksLikeCp(b) - looksLikeCp(a));
  const previous = $('output').value;
  $('output').replaceChildren(...outs.map(o => new Option(o.name, o.id)));
  if (outs.some(o => o.id === previous)) $('output').value = previous;
  $('outputLabel').hidden = !outs.length;
  log(`Ingangen: ${inputs().map(p => p.name).join(' | ') || 'geen'}`);
  log(`Uitgangen: ${outs.map(p => p.name).join(' | ') || 'geen'}`);
  if (!outs.length) status('Geen MIDI-apparaat gevonden. Controleer de kabel en zet de CP88 aan.', 'bad');
  else if (outs.some(looksLikeCp)) status('CP gevonden. Je kunt uitlezen.', 'good');
  else status('MIDI-apparaat gevonden, maar de naam lijkt niet op een CP88.');
  render();
}

function leaveDemo() {
  if (!demo) return;
  demo = null; goodOutput = null; selected = null; sounds = restore();
  $('demo').textContent = 'Demomodus';
}

async function connect() {
  leaveDemo();
  render();
  if (!navigator.requestMIDIAccess) return status('Deze browser kent geen Web MIDI. Gebruik Chrome of Edge, via https of localhost.', 'bad');
  try { midi = await navigator.requestMIDIAccess({ sysex: true }); }
  catch (e) { log(`Fout: ${e.name} ${e.message}`); return status('Geen toestemming voor MIDI. Sta dit toe bij de site-instellingen van Chrome.', 'bad'); }
  let pending;
  midi.onstatechange = () => { clearTimeout(pending); pending = setTimeout(() => { if (!busy) refresh(); }, 300); };
  refresh();
}

function toggleDemo() {
  if (demo) {
    leaveDemo();
    status('Demomodus uit. Dit is weer je eigen werkkopie.');
    if (midi) refresh();
  } else {
    demo = demoPorts(); goodOutput = null; selected = null; sounds = {};
    $('demo').textContent = 'Demomodus stoppen';
    $('outputLabel').hidden = true;
    status('Demomodus: kies “Alles” om verzonnen klanken uit te lezen.');
  }
  render();
}

function save() {
  const url = URL.createObjectURL(new Blob([toSyx(sounds)], { type: 'application/octet-stream' }));
  const now = new Date(), two = n => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())} ${two(now.getHours())}${two(now.getMinutes())}`;
  Object.assign(document.createElement('a'), { href: url, download: `CP88 ${demo ? 'demo ' : ''}backup ${stamp}.syx` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  status(`Backup met ${Object.keys(sounds).length} klanken opgeslagen bij je downloads.`, 'good');
}

async function open() {
  const file = $('file').files[0];
  $('file').value = '';
  if (!file) return;
  try {
    const loaded = fromSyx(new Uint8Array(await file.arrayBuffer()));
    if (Object.keys(sounds).length && !confirm('De klanken in de app vervangen door dit bestand? De CP88 verandert niet.')) return;
    sounds = loaded; selected = null; page = Number(Object.keys(loaded)[0].split(':')[0]);
    persist();
    render();
    status(`${Object.keys(loaded).length} klanken geopend uit ${file.name}.`, 'good');
  } catch (e) { status(e.message, 'bad'); }
}

for (let i = 1; i <= 40; i++) {
  $('page').add(new Option(`Pagina ${i}`, i));
  $('from').add(new Option(i, i));
  $('to').add(new Option(i, i));
}
$('to').value = 5;
const go = p => { page = p; selected = null; render(); };
$('prev').onclick = () => go(page - 1);
$('next').onclick = () => go(page + 1);
$('page').onchange = () => go(Number($('page').value));
$('connect').onclick = connect;
$('demo').onclick = toggleDemo;
$('readOne').onclick = () => read([selected]);
$('readPage').onclick = () => read(pageKeys(page, page));
$('readRange').onclick = () => {
  const [a, b] = [Number($('from').value), Number($('to').value)].sort((x, y) => x - y);
  read(pageKeys(a, b));
};
$('readAll').onclick = () => read(pageKeys(1, 40));
$('cancel').onclick = () => { cancel = true; };
$('save').onclick = save;
$('open').onclick = () => $('file').click();
$('file').onchange = open;
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText($('log').textContent); $('copy').textContent = 'Gekopieerd'; }
  catch { $('copy').textContent = 'Selecteer de tekst handmatig'; }
};
sounds = restore();
render();
log(`Versie ${VERSION}; ${navigator.userAgent}`);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => log(`Offline niet beschikbaar: ${e.message}`));
