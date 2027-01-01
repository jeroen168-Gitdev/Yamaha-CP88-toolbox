// CP88/CP73 SysEx: uitlezen en backupbestanden.
// Protocol overgenomen uit cp-liveset (MIT, (c) 2026 Michiel De Wilde).
const GROUP = [0x7F, 0x1C], MODEL = 0x08;
export const HEADER = 0x0E, FOOTER = 0x0F, MESSAGES_PER_SOUND = 19;

// Uitsluitend een leesverzoek (F0 43 2n ...). Deze module kan niet schrijven.
export function dumpRequest(page, set) {
  if (!(page >= 1 && page <= 40 && set >= 1 && set <= 8)) throw new Error('Pagina 1-40, plek 1-8');
  return [0xF0, 0x43, 0x20, ...GROUP, MODEL, HEADER, page - 1, set - 1, 0xF7];
}

export function parseDump(m) {
  if (m.length < 13 || m[0] !== 0xF0 || m[m.length - 1] !== 0xF7) return null;
  if (m[1] !== 0x43 || (m[2] & 0xF0) !== 0 || m[3] !== GROUP[0] || m[4] !== GROUP[1] || m[7] !== MODEL) return null;
  const size = ((m[5] << 7) | m[6]) - 4;
  if (size < 0 || m.length !== 13 + size) return null;
  const address = Array.from(m.slice(8, 11));
  const data = Array.from(m.slice(11, 11 + size));
  const sum = [MODEL, ...address, ...data, m[11 + size]].reduce((a, b) => a + b, 0);
  return { address, data, raw: Array.from(m), checksumOk: (sum & 0x7F) === 0 };
}

export function summarize(blocks) {
  const find = (a, b) => blocks.find(x => x.address[0] === a && x.address[1] === b);
  const common = find(0x46, 0x00);
  if (!common) return null;
  const name = String.fromCharCode(...common.data.slice(0, 15)).replace(/[\x00 ]+$/, '');
  const sections = ['Piano', 'E.Piano', 'Sub'].map((label, p) => {
    const d = find(0x50, p)?.data;
    return d ? { label, on: d[7] === 1, volume: d[10] } : null;
  }).filter(Boolean);
  return { name, sections };
}

// Stuurt een verzoek en verzamelt het antwoord van alle MIDI-ingangen.
export function readSound(inputs, output, page, set, { timeout = 2500 } = {}) {
  const request = dumpRequest(page, set);
  return new Promise((resolve, reject) => {
    const blocks = [];
    let source = null, timer = null;
    const done = (fn, value) => {
      clearTimeout(timer);
      inputs.forEach(i => { i.onmidimessage = null; });
      fn(value);
    };
    inputs.forEach(input => {
      input.onmidimessage = e => {
        const msg = parseDump(e.data);
        if (!msg) return;
        const [a, b, c] = msg.address;
        const isHeader = a === HEADER && b === page - 1 && c === set - 1;
        if (!source) { if (!isHeader) return; source = input; }
        if (input !== source) return;
        blocks.push(msg);
        if (a === FOOTER && b === page - 1 && c === set - 1) {
          done(resolve, { blocks, input: source, badChecksums: blocks.filter(x => !x.checksumOk).length });
        }
      };
    });
    timer = setTimeout(() => done(reject, new Error(`Geen volledig antwoord (${blocks.length} van ${MESSAGES_PER_SOUND} berichten)`)), timeout);
    try { output.send(request); } catch (err) { done(reject, err); }
  });
}

export const isComplete = blocks => blocks.length === MESSAGES_PER_SOUND && blocks.every(b => b.checksumOk)
  && new Set(blocks.map(b => b.address.join())).size === MESSAGES_PER_SOUND;

// Backup = de ruwe berichten achter elkaar (.syx), in volgorde van pagina en plek.
export function toSyx(sounds) {
  const keys = Object.keys(sounds).sort((a, b) => slotIndex(a) - slotIndex(b));
  return Uint8Array.from(keys.flatMap(k => sounds[k].flatMap(b => b.raw)));
}
const slotIndex = key => { const [p, s] = key.split(':').map(Number); return (p - 1) * 8 + s - 1; };

export function fromSyx(bytes) {
  const sounds = {};
  let start = -1, group = null;
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] === 0xF0) start = i;
    else if (bytes[i] === 0xF7 && start >= 0) {
      const msg = parseDump(bytes.subarray(start, i + 1));
      start = -1;
      if (!msg) continue;
      const [a, p, s] = msg.address;
      if (a === HEADER) group = [msg];
      else if (group) {
        group.push(msg);
        if (a === FOOTER) {
          const head = group[0].address;
          if (head[1] !== p || head[2] !== s || p > 39 || s > 7 || !isComplete(group)) throw new Error('Het bestand bevat een beschadigde klank');
          sounds[`${p + 1}:${s + 1}`] = group;
          group = null;
        }
      }
    }
  }
  if (group) throw new Error('Het bestand is afgebroken');
  if (!Object.keys(sounds).length) throw new Error('Geen CP88-klanken gevonden in dit bestand');
  return sounds;
}
