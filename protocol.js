// CP88/CP73 SysEx: alleen wat de verbindingstest nodig heeft.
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
  return { address, data, checksumOk: (sum & 0x7F) === 0 };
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
