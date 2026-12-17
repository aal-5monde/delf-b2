/* أداة توليد التسجيلات الصوتية — تعمل في متصفح المدير فقط.
   تولّد الأصوات عبر خدمة الأصوات، تضيف خلفية، تشفّر، وترفع على جيت هاب. كل تسجيل يُولَّد مرة واحدة. */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const AR = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const API = 'https://api.elevenlabs.io/v1';
const AMB = {
  radio: 'quiet professional radio studio room tone, very soft air conditioning hum, no music, no voices',
  school: 'distant school corridor ambience, faint children chatter far away, quiet classroom room tone',
  street: 'city street ambience, distant traffic, occasional footsteps, light wind',
  phone: 'quiet room tone of a voicemail recording, slight telephone line hiss',
  cafe: 'calm cafe ambience, cups and spoons clinking softly, low murmur of people'
};

function collect(C) {
  const out = [];
  const add = (id, sec, title) => out.push({ id, title, lines: sec.lines, who: sec.who || {}, ambience: sec.ambience });
  (C.diagnostic.sections || []).forEach((s, i) => s.kind === 'audio' && add(`diag-${i}`, s, 'اختبار تحديد المستوى'));
  Object.keys(C.weeks).sort((a, b) => a - b).forEach(w => {
    const W = C.weeks[w];
    ['l1', 'l2'].forEach(k => W[k] && add(`w${w}-${k}-0`, W[k], `الأسبوع ${AR(w)} · ${W[k].titleAr}`));
    if (W.cp) W.cp.sections.forEach((s, i) => s.kind === 'audio' && add(`w${w}-cp-${i}`, s, `الأسبوع ${AR(w)} · اختبار الانتقال`));
  });
  return out;
}
async function hashOf(item) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify({ v: 1, l: item.lines, a: item.ambience || '' })));
  return DCrypto.b64(d).slice(0, 16);
}
function genderOf(item, sp, order) {
  if (item.who[sp]) return item.who[sp];
  if (order === 0) return ['J', 'A'].includes(sp) ? 'F' : 'M';
  return 'M';
}
function ambienceOf(item) {
  if (item.ambience) return item.ambience;
  const sps = new Set(item.lines.map(l => l.sp));
  if (item.id.startsWith('diag')) return 'phone';
  return sps.has('J') ? 'radio' : 'radio';
}

async function el(path, key, body, json = true) {
  const r = await fetch(API + path, {
    method: body ? 'POST' : 'GET',
    headers: Object.assign({ 'xi-api-key': key }, body ? { 'content-type': 'application/json' } : {}),
    body: body ? JSON.stringify(body) : undefined
  });
  if (!r.ok) { const t = await r.text(); throw new Error(`voix ${r.status}: ${t.slice(0, 200)}`); }
  return json ? r.json() : r.arrayBuffer();
}
let lameReady = null;
function loadLame() {
  return lameReady || (lameReady = new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js'; s.onload = ok; s.onerror = ko; document.head.appendChild(s); }));
}
function toMp3(buf) {
  const data = buf.getChannelData(0), enc = new lamejs.Mp3Encoder(1, buf.sampleRate, 96), out = [];
  const pcm = new Int16Array(data.length);
  for (let i = 0; i < data.length; i++) { const v = Math.max(-1, Math.min(1, data[i])); pcm[i] = v < 0 ? v * 0x8000 : v * 0x7fff; }
  for (let i = 0; i < pcm.length; i += 1152) { const b = enc.encodeBuffer(pcm.subarray(i, i + 1152)); if (b.length) out.push(b); }
  const e = enc.flush(); if (e.length) out.push(e);
  const total = out.reduce((s, b) => s + b.length, 0), res = new Uint8Array(total); let o = 0;
  for (const b of out) { res.set(b, o); o += b.length; }
  return res;
}
async function mix(speechBufs, ambBuf, gaps) {
  const SR = 44100, lead = 1.2, tail = 1.4;
  let dur = lead + tail; speechBufs.forEach((b, i) => dur += b.duration + (i ? gaps[i] : 0));
  const ctx = new OfflineAudioContext(1, Math.ceil(dur * SR), SR);
  let t = lead;
  speechBufs.forEach((b, i) => { if (i) t += gaps[i]; const s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(t); t += b.duration; });
  if (ambBuf) {
    const g = ctx.createGain(); g.connect(ctx.destination);
    g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(0.16, 0.8); g.gain.setValueAtTime(0.16, lead - 0.2);
    g.gain.linearRampToValueAtTime(0.07, lead + 0.3); g.gain.setValueAtTime(0.07, dur - tail); g.gain.linearRampToValueAtTime(0.12, dur - tail + 0.4); g.gain.linearRampToValueAtTime(0, dur);
    for (let at = 0; at < dur; at += ambBuf.duration - 0.05) { const s = ctx.createBufferSource(); s.buffer = ambBuf; s.connect(g); s.start(at); }
  }
  return ctx.startRendering();
}
const SHA = {};
async function gh(o, r, b, tkn, path, contentB64, msg, retry = 0) {
  const api = `https://api.github.com/repos/${encodeURIComponent(o)}/${encodeURIComponent(r)}/contents/${path}`;
  const hdr = { Authorization: 'Bearer ' + tkn, Accept: 'application/vnd.github+json' };
  let sha = SHA[path];
  if (!sha || retry) {
    const cur = await fetch(api + '?ref=' + encodeURIComponent(b) + '&t=' + Date.now(), { headers: hdr, cache: 'no-store' });
    sha = cur.ok ? (await cur.json()).sha : undefined;
  }
  const put = await fetch(api, { method: 'PUT', headers: hdr, cache: 'no-store', body: JSON.stringify({ message: msg, content: contentB64, sha, branch: b }) });
  if (put.status === 409 && retry < 3) { delete SHA[path]; await new Promise(x => setTimeout(x, 1500)); return gh(o, r, b, tkn, path, contentB64, msg, retry + 1); }
  if (!put.ok) throw new Error('github ' + put.status + ' ' + (await put.text()).slice(0, 150));
  const j = await put.json(); if (j.content && j.content.sha) SHA[path] = j.content.sha;
}
async function ghList(o, r, b, tkn, dir) {
  const res = await fetch(`https://api.github.com/repos/${encodeURIComponent(o)}/${encodeURIComponent(r)}/contents/${dir}?ref=${encodeURIComponent(b)}&t=${Date.now()}`, { headers: { Authorization: 'Bearer ' + tkn, Accept: 'application/vnd.github+json' }, cache: 'no-store' });
  if (!res.ok) return [];
  return (await res.json()).map(f => f.name);
}
const utf8b64 = s => { const b = new TextEncoder().encode(s); return DCrypto.b64(b); };

async function mount(box, ctx) {
  box.innerHTML = '<p class="small muted">جاري تحضير قائمة التسجيلات…</p>';
  const C = await DCrypto.decJSON(ctx.MK, await (await fetch('data/vault.json?v=' + Date.now(), { cache: 'no-store' })).json());
  let manifest = {};
  try { manifest = await (await fetch('audio/index.json?v=' + Date.now(), { cache: 'no-store' })).json(); } catch { }
  const items = collect(C);
  for (const it of items) { it.h = await hashOf(it); it.done = manifest[it.id] && manifest[it.id].h === it.h; it.chars = it.lines.reduce((s, l) => s + l.t.length, 0); }
  const todo = items.filter(i => !i.done);
  const chars = todo.reduce((s, i) => s + i.chars, 0);
  box.innerHTML = `
    <p class="small">التسجيلات: ${AR(items.length)} · جاهز: ${AR(items.length - todo.length)} · باقي: <b>${AR(todo.length)}</b> (تقريباً ${AR(chars)} حرف${todo.length ? ` + ${AR(todo.length)} خلفية` : ''})</p>
    <label>مفتاح خدمة الأصوات (ما بينحفظ)</label>
    <input id="abk" type="text" dir="ltr" autocomplete="off" spellcheck="false" data-lpignore="true" style="-webkit-text-security:disc">
    <div style="height:8px"></div><button class="btn sec block" id="abv">تحميل الأصوات</button>
    <div id="abvoices"></div>
    <div id="ablog" class="doc small" style="max-height:260px;overflow:auto;margin-top:10px;display:none"></div>`;
  const log = m => { const l = $('#ablog'); l.style.display = 'block'; l.textContent += m + '\n'; l.scrollTop = l.scrollHeight; };
  $('#abv').onclick = async () => {
    const key = $('#abk').value.trim(); if (!key) return alertBox('اكتب المفتاح أول');
    let voices;
    try { voices = (await el('/voices', key)).voices || []; } catch (e) { log('✘ ' + e.message); return; }
    const isFr = v => { const L = v.labels || {}; return /fr|french/i.test((L.language || '') + ' ' + (L.accent || '') + ' ' + (v.description || '') + ' ' + v.name) || (v.verified_languages || []).some(x => /^fr/i.test(x.language || '')); };
    const g = v => /female|woman/i.test((v.labels || {}).gender || '') ? 'F' : /male|man/i.test((v.labels || {}).gender || '') ? 'M' : '?';
    const sorted = voices.slice().sort((a, b) => isFr(b) - isFr(a));
    const opt = (want, skip) => sorted.filter(v => g(v) === want || g(v) === '?').map((v, i) => `<option value="${esc(v.voice_id)}" ${i === skip ? 'selected' : ''}>${esc(v.name)}${isFr(v) ? ' · FR' : ''}</option>`).join('');
    $('#abvoices').innerHTML = `
      <div class="grid2"><div><label>صوت نسائي ١</label><select id="vF1">${opt('F', 0)}</select></div><div><label>صوت نسائي ٢</label><select id="vF2">${opt('F', 1)}</select></div>
      <div><label>صوت رجالي ١</label><select id="vM1">${opt('M', 0)}</select></div><div><label>صوت رجالي ٢</label><select id="vM2">${opt('M', 1)}</select></div></div>
      <p class="small muted">الأصوات المعلّمة بـ FR فرنسية أصلية. فيك تسمع أي صوت بلوحة الخدمة قبل ما تختار.</p>
      <label><input type="checkbox" id="abamb" checked style="width:auto"> إضافة خلفية حسب النص</label>
      <button class="btn block" id="abgo" ${todo.length ? '' : 'disabled'}>توليد ${AR(todo.length)} تسجيل ورفعها</button>`;
    $('#abgo').onclick = async () => {
      const gh0 = ctx.gh(); if (!gh0.o || !gh0.r || !gh0.t) return alertBox('عبّي بيانات جيت هاب ورمز الوصول بقسم الحفظ تحت');
      const V = { F: [$('#vF1').value, $('#vF2').value], M: [$('#vM1').value, $('#vM2').value] };
      const withAmb = $('#abamb').checked;
      $('#abgo').disabled = true;
      // استرجاع التسجيلات اللي انرفعت بس ما انسجّلت بالفهرس (بدون إعادة توليد)
      try {
        const names = await ghList(gh0.o, gh0.r, gh0.b, gh0.t, 'audio');
        let rec = 0;
        for (const it of todo) if (names.includes(it.id + '.json') && !(manifest[it.id] && manifest[it.id].h === it.h)) { manifest[it.id] = { h: it.h, at: Date.now() }; it.done = true; rec++; }
        if (rec) { await gh(gh0.o, gh0.r, gh0.b, gh0.t, 'audio/index.json', utf8b64(JSON.stringify(manifest, null, 1)), 'audio: index (récupération)'); log(`↺ انسجّل ${AR(rec)} تسجيل كان مرفوع من قبل، بدون إعادة توليد`); }
      } catch (e) { log('✘ استرجاع: ' + e.message); }
      await loadLame();
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      const ambCache = {};
      for (const it of todo) {
        if (it.done) continue;
        try {
          log(`▶ ${it.id} — ${it.title}`);
          const sps = [...new Set(it.lines.map(l => l.sp))], used = { F: 0, M: 0 }, voiceOf = {};
          sps.forEach((sp, i) => { const gd = genderOf(it, sp, i); voiceOf[sp] = V[gd][Math.min(used[gd]++, 1)]; });
          const bufs = [], gaps = [];
          for (let i = 0; i < it.lines.length; i++) {
            const l = it.lines[i];
            const mp3 = await el(`/text-to-speech/${voiceOf[l.sp]}?output_format=mp3_44100_128`, $('#abk').value.trim(), {
              text: l.t, model_id: 'eleven_multilingual_v2',
              previous_text: i ? it.lines[i - 1].t.slice(-300) : undefined, next_text: it.lines[i + 1] ? it.lines[i + 1].t.slice(0, 300) : undefined,
              voice_settings: { stability: 0.5, similarity_boost: 0.8, style: 0.15, use_speaker_boost: true }
            }, false);
            bufs.push(await ac.decodeAudioData(mp3)); gaps.push(i && it.lines[i - 1].sp !== l.sp ? 0.75 : 0.45);
            log(`   · جملة ${AR(i + 1)}/${AR(it.lines.length)}`);
          }
          let amb = null;
          if (withAmb) {
            const a = ambienceOf(it);
            if (!ambCache[a]) { ambCache[a] = await ac.decodeAudioData(await el('/sound-generation', $('#abk').value.trim(), { text: AMB[a] || AMB.radio, duration_seconds: 20, prompt_influence: 0.5 }, false)); log('   · خلفية: ' + a); }
            amb = ambCache[a];
          }
          const rendered = await mix(bufs, amb, gaps);
          const mp3 = toMp3(rendered);
          const box2 = await DCrypto.encBytes(ctx.MK, mp3);
          const g2 = ctx.gh();
          await gh(g2.o, g2.r, g2.b, g2.t, `audio/${it.id}.json`, utf8b64(JSON.stringify(box2)), 'audio: ' + it.id);
          manifest[it.id] = { h: it.h, at: Date.now(), s: Math.round(rendered.duration) };
          await gh(g2.o, g2.r, g2.b, g2.t, 'audio/index.json', utf8b64(JSON.stringify(manifest, null, 1)), 'audio: index');
          log(`✔ ${it.id} (${AR(Math.round(rendered.duration))} ثانية)`);
        } catch (e) { console.error(e); log('✘ ' + it.id + ' : ' + e.message); if (/voix 401|github 401|quota|credits/i.test(e.message)) break; }
      }
      log('— انتهى —');
    };
  };
  function alertBox(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; setTimeout(() => t.hidden = true, 3500); }
}
window.AudioBuilder = { mount };
})();
