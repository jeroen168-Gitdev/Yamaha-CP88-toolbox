// Nagebootste CP88 met verzonnen klanken, zodat de schermen zonder piano te proberen zijn.
const NAMES = ['Grand Intro', 'Ballad EP', 'Funky Clavi', 'Warm Rhodes', 'Piano + Strings', 'Rock Organ', 'Wurli Drive', 'Synth Pad',
  'Upright Soft', 'Suitcase Trem', 'Brass Stabs', 'CP80 Chorus', 'Choir Layer', 'Split Bass', 'DX Bells', 'Encore Piano'];

function message(address, data) {
  const count = data.length + 4;
  const sum = [0x08, ...address, ...data].reduce((a, b) => a + b, 0);
  return Uint8Array.from([0xF0, 0x43, 0x00, 0x7F, 0x1C, count >> 7, count & 0x7F, 0x08, ...address, ...data, (128 - (sum % 128)) % 128, 0xF7]);
}

function sound(pp, n) {
  const seed = pp * 8 + n;
  const empty = size => new Array(size).fill(0);
  const common = empty(48);
  NAMES[(seed * 5) % NAMES.length].padEnd(15).split('').forEach((c, i) => { common[i] = c.charCodeAt(0); });
  const blocks = [[[0x0E, pp, n], []], [[0x00, 0x7F, 0x00], empty(4)], [[0x20, 0x40, 0x00], empty(20)],
    [[0x46, 0x00, 0x00], common], [[0x46, 0x01, 0x00], empty(16)]];
  for (let z = 0; z < 4; z++) blocks.push([[0x4A, z, 0], empty(16)]);
  for (let p = 0; p < 3; p++) {
    const d = empty(24);
    d[7] = (seed + p) % 3 === 0 || p === seed % 3 ? 1 : 0;
    d[10] = 70 + ((seed * 13 + p * 17) % 58);
    blocks.push([[0x50, p, 0], d], [[0x50, 0x10 + p, 0], empty(28)], [[0x50, 0x20 + p, 0], empty(16)]);
  }
  blocks.push([[0x0F, pp, n], []]);
  return blocks.map(([a, d]) => message(a, d));
}

export function demoPorts(delay = 60) {
  const input = { id: 'demo-in', name: 'Demo CP88', onmidimessage: null };
  const output = {
    id: 'demo-out', name: 'Demo CP88',
    send: request => setTimeout(() => sound(request[7], request[8]).forEach(data => input.onmidimessage?.({ data })), delay),
  };
  return { inputs: [input], outputs: [output] };
}
