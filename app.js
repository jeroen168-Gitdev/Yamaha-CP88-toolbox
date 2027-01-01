import { readSound, summarize, MESSAGES_PER_SOUND } from './protocol.js';

const $ = id => document.getElementById(id);
const VERSION = '0.1';
let midi = null;

const log = text => { $('log').textContent += `${new Date().toLocaleTimeString('nl-NL')}  ${text}\n`; };
const status = (text, kind = '') => { $('status').textContent = text; $('status').className = kind; };
const looksLikeCp = p => /CP\s?(88|73)/i.test(p.name || '');
const ports = map => Array.from(map.values()).filter(p => p.state !== 'disconnected');

function refresh() {
  const ins = ports(midi.inputs), outs = ports(midi.outputs);
  const previous = $('output').value;
  outs.sort((a, b) => looksLikeCp(b) - looksLikeCp(a));
  $('output').replaceChildren(...outs.map(o => new Option(o.name, o.id)));
  if (outs.some(o => o.id === previous)) $('output').value = previous;
  log(`Ingangen: ${ins.map(p => p.name).join(' | ') || 'geen'}`);
  log(`Uitgangen: ${outs.map(p => p.name).join(' | ') || 'geen'}`);
  $('read').disabled = !outs.length;
  if (!outs.length) status('Geen MIDI-apparaat gevonden. Controleer de kabel en zet de CP88 aan.', 'bad');
  else if (outs.some(looksLikeCp)) status('CP gevonden. Lees nu een klank uit.', 'good');
  else status('MIDI-apparaat gevonden, maar de naam lijkt niet op een CP88.');
}

async function connect() {
  if (!navigator.requestMIDIAccess) {
    status('Deze browser kent geen Web MIDI. Gebruik Chrome of Edge, via https of localhost.', 'bad');
    return;
  }
  try {
    midi = await navigator.requestMIDIAccess({ sysex: true });
  } catch (err) {
    status('Geen toestemming voor MIDI. Sta dit toe bij de site-instellingen van Chrome.', 'bad');
    log(`Fout: ${err.name} ${err.message}`);
    return;
  }
  let pending;
  midi.onstatechange = () => { clearTimeout(pending); pending = setTimeout(refresh, 300); };
  $('test').hidden = false;
  refresh();
}

async function read() {
  const page = Number($('page').value), set = Number($('set').value);
  const outs = ports(midi.outputs);
  const chosen = outs.find(o => o.id === $('output').value);
  if (!chosen) return;
  // Eerst de gekozen uitgang, daarna eventuele andere CP-poorten.
  const candidates = [chosen, ...outs.filter(o => o !== chosen && looksLikeCp(o))];
  $('read').disabled = true;
  $('result').hidden = true;
  status('Bezig met uitlezen…');
  for (const output of candidates) {
    try {
      const t0 = performance.now();
      const reply = await readSound(ports(midi.inputs), output, page, set);
      const ms = Math.round(performance.now() - t0);
      const info = summarize(reply.blocks);
      log(`${page}:${set} via "${output.name}" → "${reply.input.name}": ${reply.blocks.length} berichten, ${reply.badChecksums} checksumfouten, ${ms} ms`);
      const ok = info && reply.blocks.length === MESSAGES_PER_SOUND && !reply.badChecksums;
      if (info) {
        $('name').textContent = info.name || '(geen naam)';
        $('slot').textContent = `Pagina ${page}, plek ${set}`;
        $('sections').replaceChildren(...info.sections.map(s => {
          const li = document.createElement('li');
          li.className = s.on ? 'on' : '';
          li.textContent = `${s.label}: ${s.on ? 'aan' : 'uit'}, volume ${s.volume}`;
          return li;
        }));
        $('result').hidden = false;
      }
      status(ok ? 'Test geslaagd. Klopt de naam met wat de CP88 toont?' : 'Antwoord ontvangen, maar niet volledig in orde. Kopieer het logboek.', ok ? 'good' : 'bad');
      $('read').disabled = false;
      return;
    } catch (err) {
      log(`${page}:${set} via "${output.name}": ${err.message}`);
    }
  }
  status('De CP88 antwoordt niet. Kopieer het logboek en stuur het mij.', 'bad');
  $('read').disabled = false;
}

for (let i = 1; i <= 40; i++) $('page').add(new Option(i, i));
for (let i = 1; i <= 8; i++) $('set').add(new Option(i, i));
$('connect').onclick = connect;
$('read').onclick = read;
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText($('log').textContent); $('copy').textContent = 'Gekopieerd'; }
  catch { $('copy').textContent = 'Selecteer de tekst handmatig'; }
};
log(`Versie ${VERSION}; ${navigator.userAgent}`);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => log(`Offline niet beschikbaar: ${e.message}`));
