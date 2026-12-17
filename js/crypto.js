/* Chiffrement côté navigateur (WebCrypto) — aucune donnée en clair dans le dépôt. */
const DCrypto = (() => {
  const enc = new TextEncoder(), dec = new TextDecoder();
  const subtle = (globalThis.crypto || {}).subtle;
  const b64 = buf => { let s = ''; const a = new Uint8Array(buf); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const rand = n => crypto.getRandomValues(new Uint8Array(n));

  async function hashUser(u) {
    const h = await subtle.digest('SHA-256', enc.encode('delf-b2:' + String(u).trim().toLowerCase()));
    return b64(h);
  }
  async function kek(password, salt, iter) {
    const base = await subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
    return subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function importMK(raw) {
    return subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  }
  async function encJSON(key, obj) {
    const iv = rand(12);
    const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj)));
    return { iv: b64(iv), ct: b64(ct) };
  }
  async function decJSON(key, box) {
    const pt = await subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.ct));
    return JSON.parse(dec.decode(pt));
  }
  /* entrée utilisateur : payload = { mk, name, role } chiffré par le mot de passe */
  async function makeEntry(username, password, payload, iter) {
    const salt = rand(16);
    const k = await kek(password, salt, iter);
    const box = await encJSON(k, payload);
    return { h: await hashUser(username), salt: b64(salt), iv: box.iv, ct: box.ct };
  }
  async function openEntry(users, username, password) {
    const h = await hashUser(username);
    const e = users.users.find(x => x.h === h);
    if (!e) return null;
    try {
      const k = await kek(password, unb64(e.salt), users.iter);
      const payload = await decJSON(k, { iv: e.iv, ct: e.ct });
      return { h, payload };
    } catch { return null; }
  }
  async function decBytes(key, box) {
    return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.ct)));
  }
  async function encBytes(key, bytes) {
    const iv = rand(12);
    return { iv: b64(iv), ct: b64(await subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes)) };
  }
  return { decBytes, encBytes, b64, unb64, rand, hashUser, importMK, encJSON, decJSON, makeEntry, openEntry };
})();
if (typeof module !== 'undefined') module.exports = DCrypto;
