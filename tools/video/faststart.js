// Переупаковка MP4 без перекодирования: moov в начало файла (faststart) и, с флагом --mute, удаление звуковых дорожек.
// Кадры не меняются ни на бит. Запуск: node tools/video/faststart.js --mute site/video/*.mp4
// Исходник сохраняется рядом как .orig.mp4 только с флагом --keep.
const fs = require('fs');

const CONTAINERS = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'edts', 'dinf', 'udta']);

// разбор дерева боксов: {type, start, size, hdr, kids?}
function parse(buf, start, end) {
  const out = [];
  for (let o = start; o + 8 <= end;) {
    let size = buf.readUInt32BE(o), hdr = 8;
    const type = buf.toString('latin1', o + 4, o + 8);
    if (size == 1) { size = Number(buf.readBigUInt64BE(o + 8)); hdr = 16; }
    else if (size == 0) size = end - o;
    if (size < hdr || o + size > end) throw new Error('битый бокс ' + type + ' @' + o);
    const box = {type, start: o, size, hdr};
    if (CONTAINERS.has(type)) box.kids = parse(buf, o + hdr, o + size);
    out.push(box);
    o += size;
  }
  return out;
}
const find = (boxes, path) => {
  let b = null, cur = boxes;
  for (const t of path.split('/')) { b = cur && cur.find(x => x.type == t); if (!b) return null; cur = b.kids; }
  return b;
};
const body = (buf, b) => buf.subarray(b.start + b.hdr, b.start + b.size);

// таблицы дорожки -> список чанков {off, len}
function chunks(buf, stbl) {
  const get = t => stbl.kids.find(x => x.type == t);
  const stsz = body(buf, get('stsz')), stsc = body(buf, get('stsc'));
  const co = get('stco') || get('co64'), cob = body(buf, co), big = co.type == 'co64';
  const fixed = stsz.readUInt32BE(4), nS = stsz.readUInt32BE(8);
  const sz = i => fixed || stsz.readUInt32BE(12 + i * 4);
  const nC = cob.readUInt32BE(4), off = i => big ? Number(cob.readBigUInt64BE(8 + i * 8)) : cob.readUInt32BE(8 + i * 4);
  const ents = []; for (let i = 0, n = stsc.readUInt32BE(4); i < n; i++) ents.push([stsc.readUInt32BE(8 + i * 12), stsc.readUInt32BE(12 + i * 12)]);
  const res = []; let s = 0;
  for (let c = 0; c < nC; c++) {
    let per = 0; for (const [first, n] of ents) if (first - 1 <= c) per = n;
    let len = 0; for (let k = 0; k < per && s < nS; k++, s++) len += sz(s);
    res.push({off: off(c), len});
  }
  return {list: res, co};
}

// сериализация бокса с заменой детей/содержимого
function build(buf, box, over) {
  if (over.has(box)) return over.get(box);
  if (!box.kids) return buf.subarray(box.start, box.start + box.size);
  const parts = box.kids.filter(k => !over.has(k) || over.get(k)).map(k => build(buf, k, over));
  const len = 8 + parts.reduce((a, p) => a + p.length, 0), h = Buffer.alloc(8);
  h.writeUInt32BE(len); h.write(box.type, 4, 'latin1');
  return Buffer.concat([h, ...parts]);
}

function remux(file, mute) {
  const buf = fs.readFileSync(file), top = parse(buf, 0, buf.length);
  const moov = top.find(b => b.type == 'moov'), mdat = top.find(b => b.type == 'mdat');
  const traks = moov.kids.filter(k => k.type == 'trak');
  const handler = t => { const h = body(buf, find(t.kids, 'mdia/hdlr')); return h.toString('latin1', 8, 12); };
  const keep = traks.filter(t => !mute || handler(t) == 'vide');
  if (!keep.some(t => handler(t) == 'vide')) throw new Error('нет видеодорожки');
  const over = new Map();
  traks.filter(t => !keep.includes(t)).forEach(t => over.set(t, null));

  // новый mdat: только чанки оставшихся дорожек, в исходном порядке
  const all = [];
  keep.forEach(t => { const c = chunks(buf, find(t.kids, 'mdia/minf/stbl')); c.list.forEach((x, i) => all.push({...x, t: c, i})); });
  all.sort((a, b) => a.off - b.off);
  let pos = 0; all.forEach(x => { x.noff = pos; pos += x.len; });

  // размер moov не зависит от значений смещений, поэтому сначала собираем с нулями, потом вписываем реальные
  const writeCo = base => keep.forEach(t => {
    const c = chunks(buf, find(t.kids, 'mdia/minf/stbl')), n = c.list.length;
    const nb = Buffer.alloc(16 + n * 4); nb.writeUInt32BE(16 + n * 4); nb.write('stco', 4, 'latin1'); nb.writeUInt32BE(n, 12);
    all.filter(x => x.t.co == c.co).forEach(x => nb.writeUInt32BE(base + x.noff, 16 + x.i * 4));
    over.set(c.co, nb);
  });
  const head = top.filter(b => b.type == 'ftyp').map(b => build(buf, b, over));
  writeCo(0);
  const moovLen = build(buf, moov, over).length, hl = head.reduce((a, b) => a + b.length, 0);
  const base = hl + moovLen + 8;
  if (base + pos > 0xffffffff) throw new Error('файл больше 4 ГБ');
  writeCo(base);
  const newMoov = build(buf, moov, over);
  const mh = Buffer.alloc(8); mh.writeUInt32BE(8 + pos); mh.write('mdat', 4, 'latin1');
  const data = Buffer.concat(all.map(x => buf.subarray(x.off, x.off + x.len)));
  return Buffer.concat([...head, newMoov, mh, data]);
}

const args = process.argv.slice(2), mute = args.includes('--mute'), keepOrig = args.includes('--keep');
for (const f of args.filter(a => !a.startsWith('--'))) {
  const before = fs.statSync(f).size, out = remux(f, mute);
  if (keepOrig) fs.copyFileSync(f, f.replace(/\.mp4$/, '.orig.mp4'));
  fs.writeFileSync(f, out);
  console.log(f, Math.round(before / 1024) + ' KB ->', Math.round(out.length / 1024) + ' KB');
}
