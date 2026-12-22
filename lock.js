/* 백업 파일 암호화: PBKDF2-SHA256 + AES-256-GCM. 비밀번호는 저장하지 않음 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Lock = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const ITER = 600000, KIND = 'backup-enc';
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  const un = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function key(pw, salt, iterations) {
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function seal(text, pw) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const d = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(pw, salt, ITER), new TextEncoder().encode(text));
    return { kind: KIND, v: 1, iter: ITER, salt: b64(salt), iv: b64(iv), data: b64(new Uint8Array(d)) };
  }
  async function open(o, pw) { // 비밀번호가 틀리거나 파일이 바뀌었으면 오류
    if (!(Number.isInteger(o.iter) && o.iter > 0 && o.iter <= 5e6)) throw new Error('BAD');
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un(o.iv) }, await key(pw, un(o.salt), o.iter), un(o.data)));
  }
  return { seal, open, KIND };
});
