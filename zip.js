/* 비밀번호 zip 열기 (일반 ZipCrypto 방식). 비밀번호는 저장하지 않음 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Zip = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const T = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const step = (c, b) => (T[(c ^ b) & 255] ^ (c >>> 8)) >>> 0;
  function crc(u) { let c = 0xFFFFFFFF; for (const b of u) c = step(c, b); return (c ^ 0xFFFFFFFF) >>> 0; }
  function decrypt(data, pw) {
    let a = 0x12345678, b = 0x23456789, c = 0x34567890;
    const up = x => { a = step(a, x); b = (Math.imul((b + (a & 255)) >>> 0, 134775813) + 1) >>> 0; c = step(c, b >>> 24); };
    for (const x of new TextEncoder().encode(pw)) up(x);
    const out = new Uint8Array(data.length);
    for (let i = 0; i < data.length; i++) { const t = (c | 2) & 0xFFFF; const x = data[i] ^ ((Math.imul(t, t ^ 1) >>> 8) & 255); out[i] = x; up(x); }
    return out;
  }
  const fail = code => Object.assign(new Error(code), { code });
  function list(buf) {
    const v = new DataView(buf), u = new Uint8Array(buf); let e = buf.byteLength - 22;
    while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw fail('BAD');
    const out = []; let p = v.getUint32(e + 16, true);
    for (let i = 0; i < v.getUint16(e + 10, true); i++) {
      if (v.getUint32(p, true) !== 0x02014b50) throw fail('BAD');
      const n = v.getUint16(p + 28, true), nm = u.subarray(p + 46, p + 46 + n), flag = v.getUint16(p + 8, true);
      let name; try { name = new TextDecoder('utf-8', { fatal: true }).decode(nm); } catch { name = new TextDecoder('euc-kr').decode(nm); }
      out.push({ name, flag, method: v.getUint16(p + 10, true), time: v.getUint16(p + 12, true), crc: v.getUint32(p + 16, true), csize: v.getUint32(p + 20, true), size: v.getUint32(p + 24, true), at: v.getUint32(p + 42, true) });
      p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return out;
  }
  async function read(buf, f, pw) {
    if (f.method === 99) throw fail('AES');
    if (f.size > 50e6) throw fail('BIG');
    const v = new DataView(buf), s = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true);
    let d = new Uint8Array(buf, s, f.csize);
    if (f.flag & 1) { if (!pw) throw fail('NEED_PW'); d = decrypt(d, pw).subarray(12); }
    try {
      if (f.method === 8) d = new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      if (crc(d) !== f.crc) throw 0;
    } catch { throw fail(f.flag & 1 ? 'WRONG_PW' : 'BAD'); }
    return d;
  }
  return { list, read, crc };
});
