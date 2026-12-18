/* طريقي إلى B2 */
(() => {
'use strict';

/* ============ أدوات عامة ============ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const AR = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]).replace(/\./g, '٫');
const FR = s => `<span class="fr" lang="fr">${esc(s)}</span>`;
/* نص عربي فيه كلمات فرنسية: كل مقطع لاتيني بينعزل باتجاهه الصحيح */
const LAT = /([A-Za-zÀ-ÿŒœ\[{](?:[A-Za-zÀ-ÿŒœ'’ ….,\-\[\]{}()/]*[A-Za-zÀ-ÿŒœ…\]}])?)/;
function AF(t, fmt) { return String(t ?? '').split(LAT).map((x, i) => i % 2 ? `<bdi class="frw" lang="fr">${fmt ? fmt(x) : esc(x)}</bdi>` : esc(x)).join(''); }
const DAY = 86400000;
const IMGV = 2;
const todayStr = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const parseDay = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const MONTHS = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
const WDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const fmtDate = d => `${WDAYS[d.getDay()]} ${AR(d.getDate())} ${MONTHS[d.getMonth()]}`;
const shortDate = d => `${AR(d.getDate())} ${MONTHS[d.getMonth()]}`;
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function lsGet(k) { try { return localStorage.getItem(k); } catch { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch { } }
function lsDel(k) { try { localStorage.removeItem(k); } catch { } }
function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(t._h); t._h = setTimeout(() => t.hidden = true, ms); }
const wordCount = s => (String(s).trim().match(/[\p{L}\p{N}'’-]+/gu) || []).length;

/* ============ الجلسة والبيانات ============ */
const SESSION_KEY = 'delf_session';
let S = null, MK = null, C = null, K = null, ST = null;

async function fetchJSON(p) {
  const r = await fetch(p + '?v=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error('fetch ' + p);
  return r.json();
}
async function openSession(sess) {
  MK = await DCrypto.importMK(DCrypto.unb64(sess.mk));
  const [vault, keys, users] = await Promise.all([fetchJSON('data/vault.json'), fetchJSON('data/keys.json'), fetchJSON('data/users.json')]);
  if (!users.users.find(u => u.h === sess.h)) throw new Error('revoked');
  C = await DCrypto.decJSON(MK, vault);
  K = await DCrypto.decJSON(MK, keys);
  try { AUDIO_IDX = await fetchJSON('audio/index.json'); } catch { AUDIO_IDX = {}; }
  S = sess;
  ST = loadState();
}
function defState() {
  return { chat: [], v: 1, startDate: null, attempts: {}, passed: {}, seen: {}, drafts: {}, fb: {}, gen: {}, ai: { day: '', count: 0 }, settings: { rate: 0.95, voice: '' }, diagDone: false };
}
function loadState() {
  try { const s = JSON.parse(lsGet('delf_state_' + S.h) || 'null'); if (s && s.v) return Object.assign(defState(), s); } catch { }
  return defState();
}
let saveT = null;
function save() { clearTimeout(saveT); saveT = setTimeout(() => lsSet('delf_state_' + S.h, JSON.stringify(ST)), 200); }
function saveNow() { clearTimeout(saveT); lsSet('delf_state_' + S.h, JSON.stringify(ST)); }
window.addEventListener('pagehide', () => ST && S && saveNow());

/* ============ الدخول ============ */
function renderLogin(msg) {
  $('#topbar').hidden = true; $('#tabbar').hidden = true;
  $('#app').innerHTML = `
  <div class="login card">
    <div class="logo">طريقي إلى <bdi>B2</bdi></div>
    <p class="muted center" style="padding:0 0 8px">منصة خاصة للتحضير لامتحان ال<bdi>DELF</bdi>. الدخول بحساب فقط.</p>
    ${msg ? `<div class="banner warn">${esc(msg)}</div>` : ''}
    <form id="lf">
      <label>اسم المستخدم</label>
      <input id="lu" autocomplete="username" autocapitalize="none" dir="ltr" required>
      <label>كلمة السر</label>
      <input id="lp" type="password" autocomplete="current-password" dir="ltr" required>
      <div style="height:14px"></div>
      <button class="btn block" id="lb">دخول</button>
    </form>
    <p class="muted small center" style="padding:10px 0 0">ما عندك حساب؟ تواصل مع مسؤول المنصة.</p>
  </div>`;
  $('#lf').onsubmit = async e => {
    e.preventDefault();
    const b = $('#lb'); b.disabled = true; b.textContent = 'جاري التحقق…';
    try {
      const users = await fetchJSON('data/users.json');
      const r = await DCrypto.openEntry(users, $('#lu').value, $('#lp').value);
      if (!r) { b.disabled = false; b.textContent = 'دخول'; return toast('اسم المستخدم أو كلمة السر غلط'); }
      const sess = { h: r.h, u: $('#lu').value.trim(), name: r.payload.name, role: r.payload.role, mk: r.payload.mk };
      lsSet(SESSION_KEY, JSON.stringify(sess));
      await openSession(sess);
      start();
    } catch (err) {
      console.error(err); b.disabled = false; b.textContent = 'دخول'; toast('صار خطأ بالاتصال، جرّب كمان مرة');
    }
  };
}
function logout() { const f = $('#fab'); if (f) f.remove(); lsDel(SESSION_KEY); S = MK = C = K = ST = null; location.hash = ''; renderLogin(); }

/* ============ منطق الأسابيع والعلامات ============ */
const SKILLS = { CO: 'فهم المسموع', CE: 'فهم المقروء', PE: 'الإنتاج الكتابي', PO: 'الإنتاج الشفهي', GR: 'القواعد والمفردات' };
const TYPE_SKILL = { grammar: 'GR', vocab: 'GR', reading: 'CE', listening: 'CO', writing: 'PE', speaking: 'PO', debate: 'PO' };
const KIND_SKILL = { none: 'GR', text: 'CE', audio: 'CO' };
const TYPE_ICON = { grammar: '¶', vocab: 'Aa', reading: '📖', listening: '🎧', writing: '✍', speaking: '🎤', debate: '💬', checkpoint: '★' };
const TYPE_AR = { grammar: 'قواعد', vocab: 'مفردات', reading: 'قراءة', listening: 'استماع', writing: 'كتابة', speaking: 'عرض شفهي', debate: 'نقاش', checkpoint: 'اختبار انتقال' };
const KEY_TYPE = { g1: 'grammar', g2: 'grammar', r1: 'reading', r2: 'reading', l1: 'listening', l2: 'listening', w1: 'writing', w2: 'writing', s1: 'speaking', s2: 'debate', v: 'vocab', cp: 'checkpoint' };
const NWEEKS = () => C.plan.length;

function weekStart(k) { return new Date(parseDay(ST.startDate).getTime() + (k - 1) * 7 * DAY); }
function isUnlocked(k) { return k === 1 || !!ST.passed[k - 1]; }
function currentWeek() { let k = 1; while (k < NWEEKS() && ST.passed[k]) k++; return k; }
function dayIndex(k) {
  const diff = Math.floor((parseDay(todayStr()) - weekStart(k)) / DAY) + 1;
  return Math.max(1, Math.min(7, diff));
}
function getDef(id) {
  if (id === 'diag') return Object.assign({ type: 'diagnostic' }, C.diagnostic);
  const m = id.match(/^w(\d+)-(\w+)$/); if (!m) return null;
  const w = +m[1], key = m[2];
  return (C.weeks[w] && C.weeks[w][key]) || ST.gen[id] || null;
}
function parseId(id) { const m = id.match(/^w(\d+)-(\w+)$/); return m ? { w: +m[1], key: m[2] } : null; }
function attemptsOf(id) { return ST.attempts[id] || []; }
function bestOf(id) { const a = attemptsOf(id); return a.length ? Math.max(...a.map(x => x.p)) : null; }
function lastOf(id) { const a = attemptsOf(id); return a.length ? a[a.length - 1] : null; }
function record(id, s, m, extra = {}) {
  const prev = lastOf(id), best = bestOf(id);
  const p = m ? Math.round((s / m) * 1000) / 10 : 0;
  const a = Object.assign({ t: Date.now(), s, m, p }, extra);
  (ST.attempts[id] = ST.attempts[id] || []).push(a);
  save();
  return { a, prev, best };
}
function weekActs(w) { return C.weekTemplate.flatMap(d => d.acts.map(k => `w${w}-${k}`)); }
function weekDone(w) { const ids = weekActs(w); return { done: ids.filter(id => attemptsOf(id).length).length, total: ids.length }; }

/* تقدير علامة الدلف لكل مهارة: معدّل آخر محاولة لآخر ستة أنشطة بكل مهارة */
function skillEstimates() {
  const pts = { CO: [], CE: [], PE: [], PO: [], GR: [] };
  for (const id in ST.attempts) {
    const list = ST.attempts[id]; if (!list.length) continue;
    const last = list[list.length - 1];
    if (last.sec) last.sec.forEach((x, i) => pts[x.k] && pts[x.k].push({ t: last.t, p: x.m ? x.s / x.m * 100 : 0, id: id + '#' + i }));
    else { const d = getDef(id); const k = d && TYPE_SKILL[d.type]; if (k) pts[k].push({ t: last.t, p: last.p, id }); }
  }
  const out = {};
  for (const k in pts) {
    const arr = pts[k].sort((a, b) => b.t - a.t).slice(0, 6);
    out[k] = arr.length ? { v: arr.reduce((s, x) => s + x.p, 0) / arr.length / 100 * 25, n: arr.length } : null;
  }
  return out;
}
function historyLine(id) {
  const a = attemptsOf(id); if (!a.length) return '';
  return `<div class="hist">${a.slice(-8).map((x, i, arr) => {
    const d = i ? Math.round(x.p - arr[i - 1].p) : 0;
    return `<span>${AR(Math.round(x.p))}٪${i && d ? (d > 0 ? ` <b class="delta up">▲${AR(d)}</b>` : ` <b class="delta down">▼${AR(-d)}</b>`) : ''}</span>`;
  }).join('')}</div>`;
}
function statusPill(id) {
  const b = bestOf(id);
  if (b === null) return '<span class="pill">جديد</span>';
  const cls = b >= 75 ? 'ok' : b >= 50 ? 'warn' : 'bad';
  return `<span class="pill ${cls}">${AR(Math.round(b))}٪</span>`;
}

/* ============ الصوت: القراءة الآلية والمايكروفون ============ */
const TTS = {
  voices: [],
  init() {
    if (!('speechSynthesis' in window)) return;
    const load = () => { this.voices = speechSynthesis.getVoices().filter(v => /^fr/i.test(v.lang)); };
    load(); speechSynthesis.onvoiceschanged = load;
  },
  pick(i) {
    const vs = this.voices; if (!vs.length) return null;
    const pref = vs.find(v => v.name === ST.settings.voice) || vs.find(v => /fr[-_]FR/i.test(v.lang)) || vs[0];
    if (i % 2 === 0) return pref;
    return vs.find(v => v !== pref && /fr[-_]FR/i.test(v.lang)) || vs.find(v => v !== pref) || pref;
  },
  speak(lines, onEnd) {
    if (!('speechSynthesis' in window)) { toast('المتصفح ما بيدعم القراءة الصوتية'); return; }
    speechSynthesis.cancel();
    const sps = [...new Set(lines.map(l => l.sp || 'A'))];
    lines.forEach((l, i) => {
      const u = new SpeechSynthesisUtterance(l.t);
      const vi = sps.indexOf(l.sp || 'A');
      const v = this.pick(vi); if (v) u.voice = v;
      u.lang = (v && v.lang) || 'fr-FR';
      u.rate = ST.settings.rate || 0.95;
      const sameVoice = v && this.pick(0) === this.pick(1);
      u.pitch = vi % 2 && sameVoice ? 0.8 : 1;
      if (i === lines.length - 1 && onEnd) u.onend = onEnd;
      speechSynthesis.speak(u);
    });
  },
  stop() { if ('speechSynthesis' in window) speechSynthesis.cancel(); }
};

function micButton(btn, textarea, preview, getLang) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { btn.disabled = true; btn.textContent = 'المايكروفون غير مدعوم هون، اكتب النص'; return; }
  let rec = null, on = false;
  const ui = () => { btn.classList.toggle('on', on); btn.textContent = on ? '■ إيقاف التسجيل' : '🎤 تسجيل بالصوت'; if (!on && preview) preview.textContent = ''; };
  const startRec = () => {
    rec = new SR(); rec.lang = getLang ? getLang() : 'fr-FR'; rec.continuous = true; rec.interimResults = true;
    rec.onresult = e => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) { textarea.value = (textarea.value.trim() + ' ' + r[0].transcript.trim()).trim(); textarea.dispatchEvent(new Event('input')); }
        else interim += r[0].transcript;
      }
      if (preview) preview.textContent = interim;
    };
    rec.onerror = e => { if (e.error === 'not-allowed') { on = false; ui(); toast('لازم تسمح للمتصفح يستعمل المايكروفون'); } };
    rec.onend = () => { if (on) { try { startRec(); } catch { on = false; ui(); } } };
    try { rec.start(); } catch { }
  };
  btn.onclick = () => { if (on) { on = false; try { rec && rec.stop(); } catch { } ui(); } else { on = true; startRec(); ui(); } };
  ui();
  return () => { on = false; try { rec && rec.stop(); } catch { } };
}

function timerWidget(el, minutes, label) {
  let left = minutes * 60, h = null;
  const fmt = s => AR(String(Math.floor(s / 60)).padStart(2, '0')) + ':' + AR(String(s % 60).padStart(2, '0'));
  el.innerHTML = `<div class="row sp"><span>${esc(label)}</span><span class="timer">${fmt(left)}</span><button class="btn sm sec">تشغيل</button></div>`;
  const t = $('.timer', el), b = $('button', el);
  b.onclick = () => {
    if (h) { clearInterval(h); h = null; b.textContent = 'متابعة'; return; }
    b.textContent = 'إيقاف مؤقت';
    h = setInterval(() => { left--; t.textContent = fmt(Math.max(0, left)); if (left <= 0) { clearInterval(h); h = null; b.textContent = 'انتهى الوقت'; b.disabled = true; toast('انتهى الوقت: ' + label); } }, 1000);
  };
}

/* ============ التسجيلات الصوتية المشفّرة ============ */
const AUDIO_CACHE = {};
let AUDIO_IDX = {};
async function audioURL(id) {
  if (AUDIO_CACHE[id]) return AUDIO_CACHE[id];
  const box = await fetchJSON('audio/' + encodeURIComponent(id) + '.json');
  const bytes = await DCrypto.decBytes(MK, box);
  return (AUDIO_CACHE[id] = URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' })));
}

/* ============ الذكاء الاصطناعي ============ */
const hasAI = () => !!(K && K.apiKey);
async function ai(system, messages, maxTokens = 3000, opts = {}) {
  if (!hasAI()) throw new Error('nokey');
  const d = todayStr(); if (ST.ai.day !== d) ST.ai = { day: d, count: 0 };
  if (ST.ai.count >= (K.dailyQuota || 15)) throw new Error('quota');
  let r, data;
  try {
    const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 180000);
    r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', signal: ctl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': K.apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: K.model || 'claude-sonnet-5-5', max_tokens: maxTokens, system, messages })
    });
    clearTimeout(to);
    data = await r.json().catch(() => ({}));
  } catch (e) { logAiErr('network: ' + (e.name === 'AbortError' ? 'timeout' : e.message)); throw new Error(e.name === 'AbortError' ? 'timeout' : 'network'); }
  if (!r.ok) { const m = 'api ' + r.status + ' ' + ((data.error && (data.error.type + ': ' + data.error.message)) || ''); logAiErr(m); throw new Error(m); }
  ST.ai.count++; save();
  const text = (data.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
  if (opts.json) {
    try { return parseJSON(text); }
    catch (e) {
      logAiErr('json: stop=' + data.stop_reason + ' len=' + text.length);
      if (!opts.retried) return ai(system, messages, Math.min(maxTokens * 2, 16000), { json: true, retried: true });
      throw new Error('badjson');
    }
  }
  return text;
}
function logAiErr(m) { ST.aiErr = { t: Date.now(), m: String(m).slice(0, 300) }; save(); console.error('[ai]', m); }
function parseJSON(t) { const a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a < 0 || b < a) throw new Error('nojson'); return JSON.parse(t.slice(a, b + 1)); }
function aiErr(e) {
  const m = String(e.message || e);
  if (m === 'quota') return `وصلت للحد اليومي (${AR(K.dailyQuota || 15)} طلب). بكرة بيرجع، أو مسؤول المنصة بيقدر يكبّره.`;
  if (m === 'nokey') return 'التصحيح الذكي غير مفعّل حالياً.';
  if (m.startsWith('api 401')) return 'مفتاح الذكاء الاصطناعي غير صالح. خبّر مسؤول المنصة.';
  if (m.startsWith('api 400') && /credit|billing/i.test(m)) return 'رصيد حساب الذكاء الاصطناعي خلص. خبّر مسؤول المنصة.';
  if (m.startsWith('api 429') || m.startsWith('api 529') || m.startsWith('api 5')) return 'خدمة الذكاء الاصطناعي مشغولة، جرّب بعد دقيقة.';
  if (m === 'timeout') return 'الرد طوّل كتير. جرّب كمان مرة.';
  if (m === 'network') return 'ما في اتصال بالإنترنت أو انقطع الاتصال. جرّب كمان مرة.';
  if (m === 'badjson') return 'الرد وصل ناقص. جرّب كمان مرة.';
  return 'صار خطأ بالذكاء الاصطناعي، جرّب كمان مرة. (' + m.slice(0, 60) + ')';
}
const AR_RULE = "Tous les champs dont le nom se termine par « Ar » sont rédigés en arabe simple (le dialecte syrien est bienvenu). Quand tu cites un mot ou une expression en français dans ces champs, écris-le TOUJOURS en lettres latines, tel quel, entre guillemets « » (ex. : بعد «bien que» منستعمل صيغة الشك) — ne le transcris JAMAIS en lettres arabes. Réponds UNIQUEMENT avec un objet JSON valide, sans texte avant ni après, sans bloc de code.";

const GRID_PE = [['احترام المطلوب (الموضوع، الشكل، عدد الكلمات)', 3], ['وضوح الرأي وقوة الحجج والأمثلة', 5], ['التماسك وأدوات الربط', 4], ['غنى المفردات ودقتها', 4], ['القواعد والتراكيب', 6], ['الإملاء والترقيم', 3]];
const GRID_PO = [['احترام المطلوب', 3], ['تقديم الإشكالية والخطة', 3], ['الحجج والأمثلة', 5], ['الطلاقة والتفاعل', 4], ['غنى المفردات', 4], ['القواعد', 4], ['الوضوح والنطق', 2]];

function evalSystem(kind) {
  const grid = kind === 'PE' ? GRID_PE : GRID_PO;
  const base = kind === 'PE'
    ? "Tu es examinateur certifié du DELF B2 tout public. Tu corriges la production écrite d'une apprenante arabophone (syrienne). Sois exigeant comme un vrai correcteur, mais bienveillant."
    : "Tu es examinateur certifié du DELF B2 tout public. Tu évalues une production orale d'une apprenante arabophone (syrienne), fournie sous forme de transcription automatique par reconnaissance vocale : ignore la ponctuation et les erreurs probables de transcription, n'évalue pas l'orthographe. La prononciation ne peut pas être entendue : note le critère de clarté d'après la cohérence du discours et signale-le dans le commentaire.";
  return `${base}
Barème sur 25, avec EXACTEMENT ces critères (garde les noms arabes tels quels, dans cet ordre) : ${grid.map(g => `« ${g[0]} » sur ${g[1]}`).join(' ; ')}.
Format : {"score":nombre,"criteria":[{"nameAr":texte,"score":nombre,"max":nombre}],"commentAr":texte,"errors":[{"original":"extrait français","correction":"extrait français corrigé","explicationAr":texte}],"corrected":"texte français entier corrigé","conseilsAr":[texte,texte,texte]}
score = somme des critères (demi-points autorisés). errors : les 6 à 14 erreurs les plus utiles pour progresser. corrected : version corrigée et légèrement améliorée qui garde la voix de l'apprenante.
${AR_RULE}`;
}

/* ============ الواجهة العامة ============ */
function setTab(t) { $$('#tabbar a').forEach(a => a.classList.toggle('on', a.dataset.tab === t)); }
function start() {
  $('#topbar').hidden = false; $('#tabbar').hidden = false;
  $('#who').textContent = S.name;
  if (!$('#fab')) { const f = document.createElement('a'); f.id = 'fab'; f.className = 'fab'; f.innerHTML = '💬<span>اسأل المعلّم</span>'; document.body.appendChild(f); }
  TTS.init();
  window.onhashchange = route;
  route();
}
function route() {
  TTS.stop();
  if (window._cleanup) { try { window._cleanup(); } catch { } window._cleanup = null; }
  window.scrollTo(0, 0);
  if (!ST.startDate) return welcome();
  const h = location.hash || '#/';
  const fab = $('#fab');
  if (fab) { const am = h.match(/^#\/a\/([\w-]+)$/); fab.href = am ? '#/ask/' + am[1] : '#/ask'; fab.hidden = h.startsWith('#/ask'); }
  let m;
  if (h === '#/' || h === '#') { setTab('home'); return home(); }
  if (h === '#/plan') { setTab('plan'); return plan(); }
  if ((m = h.match(/^#\/week\/(\d+)$/))) { setTab('plan'); return weekView(+m[1]); }
  if ((m = h.match(/^#\/a\/([\w-]+)$/))) { setTab('plan'); return activity(m[1]); }
  if (h === '#/progress') { setTab('progress'); return progress(); }
  if (h === '#/tools') { setTab('tools'); return tools(); }
  if (h === '#/settings') { setTab('settings'); return settings(); }
  if ((m = h.match(/^#\/ask(?:\/([\w-]+))?$/))) { setTab('tools'); return askView(m[1]); }
  location.hash = '#/';
}
const view = html => { $('#app').innerHTML = html; };

/* ---------- الترحيب ---------- */
function welcome() {
  setTab('home');
  view(`
  <h1>أهلاً ${esc(S.name)} 👋</h1>
  <div class="card">
    <p>هالمنصة رح تمشي معك من مستوى ب١ لمستوى ب٢ خلال <b>${AR(NWEEKS())} أسبوع</b>، بمعدّل ساعتين تقريباً باليوم.</p>
    <p>كل أسبوع فيه ستة أيام تمارين: قواعد، قراءة، استماع، كتابة، وحكي. واليوم السابع فيه <b>اختبار انتقال</b>. لازم تجيب فيه ٦٠٪ على الأقل حتى يفتح الأسبوع اللي بعده.</p>
    <p>كل تمرين فيك تعيده قدّ ما بدك، والمنصة بتحفظ كل علاماتك وبتوريك قدّيش عم تتحسّن.</p>
    <label>تاريخ بداية الخطة</label>
    <input type="date" id="sd" value="${todayStr()}" dir="ltr">
    <div style="height:14px"></div>
    <button class="btn block" id="go">يلّا نبلّش</button>
  </div>`);
  $('#go').onclick = () => { ST.startDate = $('#sd').value || todayStr(); saveNow(); location.hash = '#/a/diag'; route(); };
}

/* ---------- الرئيسية ---------- */
function banners() {
  const out = [];
  const cw = currentWeek();
  for (let k = 2; k <= cw; k++) {
    if (!ST.seen['u' + k]) { out.push(`<div class="banner ok">🎉 تم الانتقال إلى الأسبوع ${AR(k)}! نجاح باختبار الانتقال بعلامة ${AR(Math.round(bestOf(`w${k - 1}-cp`) || 0))}٪.</div>`); ST.seen['u' + k] = 1; save(); }
  }
  const nextStart = cw < NWEEKS() ? weekStart(cw + 1) : null;
  const today = parseDay(todayStr());
  if (nextStart && today >= nextStart) out.push(`<div class="banner warn">حسب الخطة، الأسبوع ${AR(cw + 1)} كان لازم يبلّش ${fmtDate(nextStart)}. الأسبوع ما بيفتح قبل النجاح باختبار انتقال الأسبوع ${AR(cw)}.</div>`);
  else if (dayIndex(cw) === 7 && !ST.passed[cw]) out.push(`<div class="banner info">اليوم موعد <b>اختبار الانتقال</b> للأسبوع ${AR(cw)}. <a href="#/a/w${cw}-cp">ابدأ الاختبار</a></div>`);
  return out.join('');
}
function actRow(id, today) {
  const d = getDef(id); const p = parseId(id);
  const type = d ? d.type : KEY_TYPE[p.key];
  const title = d ? d.titleAr : (TYPE_AR[type] + ' · يولَّد عند الفتح');
  return `<a class="act" href="#/a/${id}"><span class="ico">${TYPE_ICON[type] || '•'}</span><span class="t">${esc(title)}<small>${TYPE_AR[type]}${attemptsOf(id).length ? ' · ' + AR(attemptsOf(id).length) + ' محاولة' : ''}</small></span>${statusPill(id)}</a>`;
}
function home() {
  const cw = currentWeek(), di = dayIndex(cw), pl = C.plan[cw - 1];
  const tpl = C.weekTemplate.find(d => d.day === di);
  const wd = weekDone(cw);
  const est = skillEstimates();
  const tot = ['CO', 'CE', 'PE', 'PO'].reduce((s, k) => s + (est[k] ? est[k].v : 0), 0);
  const nextStart = cw < NWEEKS() ? weekStart(cw + 1) : null;
  const daysLeft = nextStart ? Math.round((nextStart - parseDay(todayStr())) / DAY) : null;
  view(`
  <h1>أهلاً ${esc(S.name)}</h1>
  ${banners()}
  ${!ST.diagDone ? `<div class="card"><h3>ابدأ باختبار تحديد المستوى</h3><p class="muted">ربع ساعة تقريباً، حتى نعرف نقطة البداية.</p><a class="btn" href="#/a/diag">بدء الاختبار</a></div>` : ''}
  <div class="card">
    <div class="row sp"><span class="pill">الأسبوع ${AR(cw)} من ${AR(NWEEKS())}</span><span class="muted small">اليوم ${AR(di)} من ٧</span></div>
    <h2 style="margin-top:8px">${esc(pl.themeAr)}</h2>
    <div class="row sp small muted"><span>أنشطة الأسبوع المنجزة</span><span>${AR(wd.done)} / ${AR(wd.total)}</span></div>
    <div class="bar"><i style="width:${wd.done / wd.total * 100}%"></i></div>
    <div class="day today">مهام اليوم</div>
    ${tpl.acts.map(k => actRow(`w${cw}-${k}`)).join('')}
    <div style="height:8px"></div>
    <a class="btn sec block" href="#/week/${cw}">كل أنشطة الأسبوع</a>
  </div>
  <div class="card tight">
    <div class="row sp"><b>الانتقال القادم</b>${nextStart ? `<span class="muted small">${fmtDate(nextStart)}</span>` : ''}</div>
    <p class="small muted" style="margin:6px 0 0">${nextStart
      ? (ST.passed[cw] ? 'تم النجاح باختبار هالأسبوع ✔' : (daysLeft > 0 ? `باقي ${AR(daysLeft)} يوم على بداية الأسبوع ${AR(cw + 1)} حسب الخطة. اختبار الانتقال باليوم السابع.` : `الأسبوع ${AR(cw + 1)} بانتظار النجاح باختبار الانتقال.`))
      : 'هاد آخر أسبوع. بعده الامتحان الحقيقي!'}</p>
  </div>
  <a class="card tight" href="#/progress" style="display:block;color:inherit">
    <div class="row sp"><b>تقدير علامة الدلف</b><span class="big" style="font-size:1.4rem">${AR(Math.round(tot))} / ١٠٠</span></div>
    <p class="small muted" style="margin:4px 0 0">تقدير تقريبي من آخر نتائجك. للنجاح بدك ٥٠ وما تنزل أي مهارة عن ٥ من ٢٥.</p>
  </a>`);
}

/* ---------- الخطة ---------- */
function plan() {
  const cw = currentWeek();
  view(`<h1>خطة ${AR(NWEEKS())} أسبوع</h1>
  <p class="muted small">كل أسبوع بينفتح بعد النجاح باختبار الانتقال للأسبوع اللي قبله (٦٠٪ أو أكتر). التواريخ هي المواعيد المخططة.</p>
  ${C.plan.map(p => {
    const un = isUnlocked(p.w), done = !!ST.passed[p.w];
    const s = weekStart(p.w), e = new Date(s.getTime() + 6 * DAY);
    const pill = done ? '<span class="pill ok">مكتمل</span>' : un ? '<span class="pill">جاري</span>' : '<span class="pill lock">🔒 مقفل</span>';
    const inner = `<div class="row sp"><b>الأسبوع ${AR(p.w)} · ${esc(p.themeAr)}</b>${pill}</div>
      <div class="small muted">${shortDate(s)} ← ${shortDate(e)}</div>
      <div class="small">${p.grammarAr.map(x => AF(x)).join(' · ')}</div>
      ${done ? `<div class="small muted">علامة اختبار الانتقال: ${AR(Math.round(bestOf(`w${p.w}-cp`)))}٪</div>` : ''}`;
    return un ? `<a class="card tight" style="display:block;color:inherit${p.w === cw ? ';border-color:var(--pri)' : ''}" href="#/week/${p.w}">${inner}</a>` : `<div class="card tight" style="opacity:.65">${inner}</div>`;
  }).join('')}`);
}

/* ---------- الأسبوع ---------- */
function weekView(w) {
  if (!isUnlocked(w)) { toast('هالأسبوع لسا مقفل'); location.hash = '#/plan'; return; }
  const p = C.plan[w - 1], cw = currentWeek(), di = w === cw ? dayIndex(w) : 0;
  const hasContent = !!C.weeks[w];
  view(`
  <a href="#/plan" class="small">→ الخطة</a>
  <h1>الأسبوع ${AR(w)}: ${esc(p.themeAr)}</h1>
  <p class="small">${FR(p.themeFr)}</p>
  <div class="card tight small"><b>قواعد الأسبوع:</b> ${p.grammarAr.map(x => AF(x)).join(' · ')}<br><span class="muted">${shortDate(weekStart(w))} ← ${shortDate(new Date(weekStart(w).getTime() + 6 * DAY))}</span></div>
  ${!hasContent && !hasAI() ? `<div class="banner warn">محتوى هالأسبوع رح ينضاف قريباً.</div>` : ''}
  ${!hasContent && hasAI() ? `<div class="banner info">تمارين هالأسبوع بتنولّد بالذكاء الاصطناعي أول مرة بتفتح فيها كل نشاط، وبعدها بتنحفظ لإعادتها.</div>` : ''}
  <div class="card">
  ${C.weekTemplate.map(d => `<div class="day ${d.day === di ? 'today' : ''}">اليوم ${AR(d.day)}${d.day === di ? ' · اليوم' : ''}${d.day === 7 ? ' · اختبار الانتقال' : ''}</div>${d.acts.map(k => actRow(`w${w}-${k}`)).join('')}`).join('')}
  </div>`);
}

/* ---------- النشاط ---------- */
function activity(id) {
  const p = parseId(id);
  if (p && !isUnlocked(p.w)) { toast('هالأسبوع لسا مقفل'); location.hash = '#/plan'; return; }
  const d = getDef(id);
  if (!d) return generateView(id);
  const back = p ? `<a href="#/week/${p.w}" class="small">→ الأسبوع ${AR(p.w)}</a>` : `<a href="#/" class="small">→ الرئيسية</a>`;
  const head = `${back}<h1>${esc(d.titleAr)}</h1>${d.titleFr ? `<p class="small">${FR(d.titleFr)}</p>` : ''}`;
  switch (d.type) {
    case 'diagnostic': return quizActivity(id, d, head, d.sections);
    case 'checkpoint': return quizActivity(id, d, head, d.sections);
    case 'grammar': return quizActivity(id, d, head, [{ kind: 'none', questions: d.questions }], lessonHTML(d, id));
    case 'reading': return quizActivity(id, d, head, [{ kind: 'text', title: d.titleFr, content: d.content, questions: d.questions, fixedOrder: d.fixedOrder, noteAr: d.noteAr }]);
    case 'listening': return quizActivity(id, d, head, [{ kind: 'audio', title: d.titleFr, lines: d.lines, questions: d.questions }]);
    case 'vocab': return vocabActivity(id, d, head);
    case 'writing': return writingActivity(id, d, head);
    case 'speaking': return speakingActivity(id, d, head);
    case 'debate': return debateActivity(id, d, head);
  }
  view(head + '<p>نوع غير معروف</p>');
}

function lessonHTML(d, id) {
  return `<details class="card lesson" ${attemptsOf(id).length ? '' : 'open'}><summary><b>الدرس</b> <span class="muted small">(اضغط للفتح أو الإغلاق)</span></summary>
  ${d.lesson.map(s => `<h3>${AF(s.h)}</h3>${s.img ? `<figure class="ill"><img src="img/${encodeURIComponent(s.img)}.svg?v=${IMGV}" alt="" loading="lazy"></figure>` : ''}${s.p ? `<p>${AF(s.p)}</p>` : ''}${s.legend ? LEGEND : ''}${s.conj ? `<div class="conjs">${s.conj.map(conjHTML).join('')}</div>` : ''}${s.ex ? `<div class="ex">${s.ex.map(x => `<div class="fr" lang="fr">${mark(x)}</div>`).join('')}</div>` : ''}`).join('')}
  </details>
  ${askBtn(id)}`;
}
/* [x] = نهاية بتتغيّر (أحمر) · {x} = جذر شاذ أو متغيّر (برتقالي) */
function mark(t) { return esc(t).replace(/\[([^\]]+)\]/g, '<b class="end">$1</b>').replace(/\{([^}]+)\}/g, '<b class="stem">$1</b>'); }
const LEGEND = '<p class="small legend"><b class="end">الأحمر</b>: الزيادة اللي بتتغيّر حسب الضمير · <b class="stem">البرتقالي</b>: جذر شاذ أو بيتغيّر</p>';
function conjHTML(c) {
  return `<div class="conj"><div class="conj-h"><span class="fr">${esc(c.v)}</span>${c.ar ? `<span class="muted small">${esc(c.ar)}</span>` : ''}</div>
    ${c.rows.map(r => `<div class="fr" lang="fr">${mark(r)}</div>`).join('')}</div>`;
}
function askBtn(id) {
  return `<a class="btn ghost block" href="#/ask/${id}" style="margin:6px 0 12px">💬 عندك سؤال عن هالدرس؟ اسأل المعلّم</a>`;
}

/* ---------- محرّك الأسئلة ---------- */
function quizActivity(id, d, head, sections, pre = '') {
  const isCP = d.type === 'checkpoint', isDiag = d.type === 'diagnostic';
  let answers = {}, model = [];
  const build = () => {
    answers = {};
    model = sections.map((sec, si) => ({
      sec, qs: sec.questions.map((q, qi) => {
        const order = (sec.fixedOrder || q.fixed) ? q.o.map((_, i) => i) : shuffle(q.o.map((_, i) => i));
        return { q, order, key: si + '_' + qi };
      })
    }));
    const total = model.reduce((s, m) => s + m.qs.length, 0);
    view(`${head}
    ${isCP ? `<div class="banner info">لازم ${AR(d.passPct || 60)}٪ على الأقل لفتح الأسبوع التالي. فيك تعيده قدّ ما بدك.</div>` : ''}
    <div id="res"></div>
    ${pre}
    ${model.map((m, si) => `<div class="card">
      ${m.sec.titleAr ? `<h2 style="margin-top:0">${esc(m.sec.titleAr)}</h2>` : ''}
      ${m.sec.noteAr ? `<p class="small muted">${AF(m.sec.noteAr)}</p>` : ''}
      ${m.sec.kind === 'text' ? `${m.sec.title ? `<h3 class="fr">${esc(m.sec.title)}</h3>` : ''}<div class="doc fr">${esc(m.sec.content)}</div>` : ''}
      ${m.sec.kind === 'audio' ? `<div class="player" data-si="${si}"><button class="btn sec play">▶ استماع</button><button class="btn ghost sm stop">■ إيقاف</button><span class="small muted cnt">ما تم الاستماع بعد</span></div>
        <p class="small muted">بالامتحان الحقيقي بتسمع كل تسجيل مرتين. حاول تجاوب من أول مرتين.</p>
        <details class="tr" hidden><summary class="small">نص التسجيل</summary><div class="doc fr">${m.sec.lines.map(l => esc(l.t)).join('\n')}</div></details>` : ''}
      ${m.qs.map((x, qi) => `<div class="q" data-k="${x.key}">
        <div class="qt"><span class="muted">${AR(qi + 1)}.</span> ${FR(x.q.q)}</div>
        ${x.order.map(oi => `<button class="opt" data-o="${oi}"${x.q.oar ? ' style="direction:rtl;text-align:right;font-family:var(--ar)"' : ''}>${esc(x.q.o[oi])}</button>`).join('')}
        <div class="expl" hidden></div></div>`).join('')}
    </div>`).join('')}
    <button class="btn block" id="sub" disabled>تصحيح (${AR(0)} / ${AR(total)})</button>`);
    $$('.player').forEach(pl => {
      const sec = model[+pl.dataset.si].sec; let n = 0, au = null;
      const aid = AUDIO_IDX[id + '-' + pl.dataset.si] ? id + '-' + pl.dataset.si : null;
      const count = () => { n++; $('.cnt', pl).textContent = 'مرات الاستماع: ' + AR(n); };
      $('.play', pl).onclick = async () => {
        if (aid) {
          const b = $('.play', pl);
          try {
            if (!au) { b.disabled = true; b.textContent = 'عم يحمّل…'; au = new Audio(await audioURL(aid)); au.onended = () => { $('.play', pl).textContent = '▶ استماع'; }; b.disabled = false; }
            au.currentTime = 0; await au.play(); count(); b.textContent = '▶ من الأول';
            return;
          } catch (e) { console.error(e); b.disabled = false; b.textContent = '▶ استماع'; toast('ما زبط التسجيل، رح يقرأ المتصفح النص'); }
        }
        count(); TTS.speak(sec.lines);
      };
      $('.stop', pl).onclick = () => { TTS.stop(); if (au) au.pause(); };
      const prev = window._cleanup; window._cleanup = () => { if (au) au.pause(); prev && prev(); };
    });
    $$('.q').forEach(qe => {
      $$('.opt', qe).forEach(b => b.onclick = () => {
        if (b.disabled) return;
        $$('.opt', qe).forEach(x => x.classList.remove('sel')); b.classList.add('sel');
        answers[qe.dataset.k] = +b.dataset.o;
        const n = Object.keys(answers).length;
        const sub = $('#sub'); sub.disabled = n < total; sub.textContent = `تصحيح (${AR(n)} / ${AR(total)})`;
      });
    });
    $('#sub').onclick = submit;
  };
  const submit = () => {
    TTS.stop();
    let s = 0, m = 0; const sec = [];
    model.forEach((md, si) => {
      let ss = 0;
      md.qs.forEach(x => {
        const qe = $(`.q[data-k="${x.key}"]`); const chosen = answers[x.key]; const ok = chosen === x.q.a;
        if (ok) ss++;
        $$('.opt', qe).forEach(b => { b.disabled = true; const o = +b.dataset.o; if (o === x.q.a) b.classList.add('right'); else if (o === chosen) b.classList.add('wrong'); });
        const ex = $('.expl', qe);
        ex.innerHTML = (ok ? '<b style="color:var(--ok)">✔ صح</b>' : `<b style="color:var(--bad)">✘ غلط</b> · الجواب: ${FR(x.q.o[x.q.a])}`) + (x.q.e ? `<br>${AF(x.q.e)}` : '');
        ex.hidden = false;
      });
      s += ss; m += md.qs.length;
      sec.push({ k: KIND_SKILL[md.sec.kind] || 'GR', s: ss, m: md.qs.length });
    });
    $$('details.tr').forEach(x => x.hidden = false);
    const extra = (isCP || isDiag) ? { sec } : {};
    const { a, prev, best } = record(id, s, m, extra);
    let msg = '';
    if (isCP) {
      const w = parseId(id).w;
      if (a.p >= (d.passPct || 60)) {
        const first = !ST.passed[w];
        ST.passed[w] = ST.passed[w] || Date.now(); save();
        msg = w < NWEEKS() ? `<div class="banner ok">${first ? '🎉 ' : ''}نجاح! ${first ? `انفتح الأسبوع ${AR(w + 1)}.` : ''}</div>${first ? `<a class="btn block" href="#/week/${w + 1}">إلى الأسبوع ${AR(w + 1)}</a>` : ''}` : `<div class="banner ok">🎉 خلصت الخطة كلها!</div>`;
      } else msg = `<div class="banner warn">لازم ${AR(d.passPct || 60)}٪ حتى ينفتح الأسبوع التالي. راجع الأخطاء تحت وأعد المحاولة.</div>`;
    }
    if (isDiag) {
      ST.diagDone = true; save();
      const lvl = a.p >= 80 ? 'ب١ متقدّم، قريب من ب٢ 👌' : a.p >= 55 ? 'ب١ متوسط' : 'ب١ بحاجة تقوية';
      msg = `<div class="banner info">المستوى التقريبي: <b>${lvl}</b><br>${sec.map(x => `${SKILLS[x.k]}: ${AR(x.s)} / ${AR(x.m)}`).join(' · ')}</div><a class="btn block" href="#/">إلى خطة اليوم</a>`;
    }
    const delta = prev ? Math.round(a.p - prev.p) : null;
    $('#res').innerHTML = `<div class="card result">
      <div class="muted">النتيجة</div>
      <div class="big">${AR(s)} / ${AR(m)}</div>
      <div><b>${AR(Math.round(a.p))}٪</b>${delta !== null ? ` · <span class="delta ${delta >= 0 ? 'up' : 'down'}">${delta >= 0 ? '▲' : '▼'} ${AR(Math.abs(delta))} عن المرة الماضية</span>` : ''}${best !== null && a.p > best ? ' · 🏆 أعلى علامة' : ''}</div>
      ${historyLine(id)}
      ${msg}
      <div class="row" style="justify-content:center;margin-top:10px"><button class="btn sec" id="again">إعادة المحاولة</button></div>
    </div>`;
    $('#again').onclick = () => build();
    $('#sub').hidden = true;
    $('#res').scrollIntoView({ behavior: 'smooth' });
  };
  build();
}

/* ---------- المفردات ---------- */
function vocabActivity(id, d, head) {
  const words = d.words;
  let i = 0, flip = false;
  view(`${head}
  <div class="card">
    <h2 style="margin-top:0">بطاقات</h2>
    <div class="card flash" id="fc"></div>
    <div class="row sp"><button class="btn sec sm" id="pv">السابقة</button><span class="muted small" id="fi"></span><button class="btn sec sm" id="nx">التالية</button></div>
    <p class="small muted">اضغط على البطاقة لتشوف المعنى. وزر الصوت بيلفظ الكلمة.</p>
    <button class="btn ghost sm" id="say">🔊 لفظ</button>
  </div>
  <div class="card"><h2 style="margin-top:0">قائمة الكلمات</h2>${words.map(w => `<div class="row sp" style="border-bottom:1px solid var(--line);padding:6px 0">${FR(w[0])}<span>${esc(w[1])}</span></div>`).join('')}</div>
  ${historyLine(id) ? `<div class="card tight"><b>محاولاتك</b>${historyLine(id)}</div>` : ''}
  <button class="btn block" id="qz">اختبار المفردات</button>`);
  const show = () => { $('#fc').innerHTML = flip ? `<span>${esc(words[i][1])}</span>` : FR(words[i][0]); $('#fi').textContent = AR(i + 1) + ' / ' + AR(words.length); };
  $('#fc').onclick = () => { flip = !flip; show(); };
  $('#pv').onclick = () => { i = (i - 1 + words.length) % words.length; flip = false; show(); };
  $('#nx').onclick = () => { i = (i + 1) % words.length; flip = false; show(); };
  $('#say').onclick = () => TTS.speak([{ t: words[i][0] }]);
  show();
  $('#qz').onclick = () => {
    const qs = shuffle(words).map((w, k) => {
      const others = shuffle(words.filter(x => x !== w)).slice(0, 3);
      if (k % 2 === 0) return { q: w[0], o: [w[1], ...others.map(x => x[1])], a: 0, oar: true };
      return { q: '« ' + w[1] + ' »', o: [w[0], ...others.map(x => x[0])], a: 0 };
    });
    quizActivity(id, d, head, [{ kind: 'none', titleAr: 'اختار الجواب الصحيح', questions: qs }]);
  };
}

/* ---------- تقييم ذاتي ---------- */
function selfGrid(grid, onDone) {
  const el = document.createElement('div'); el.className = 'card';
  el.innerHTML = `<h2 style="margin-top:0">تقييم ذاتي</h2><p class="small muted">قارن شغلك بالنموذج وبالنصائح، وأعطي نفسك علامة بصراحة.</p>
  ${grid.map((g, i) => `<label>${esc(g[0])} <span class="muted">(من ${AR(g[1])})</span></label><select data-i="${i}">${Array.from({ length: g[1] * 2 + 1 }, (_, k) => `<option value="${k / 2}">${AR(k / 2)}</option>`).join('')}</select>`).join('')}
  <div style="height:12px"></div><button class="btn block">حفظ العلامة</button>`;
  $('button', el).onclick = () => {
    const scores = $$('select', el).map(s => +s.value);
    onDone(scores.reduce((a, b) => a + b, 0), grid.map((g, i) => ({ nameAr: g[0], score: scores[i], max: g[1] })));
  };
  return el;
}
function feedbackHTML(fb, id) {
  return `<div class="card">
    <div class="result"><div class="muted">علامة التصحيح</div><div class="big">${AR(fb.score)} / ٢٥</div>${historyLine(id)}</div>
    ${(fb.criteria || []).map(c => `<div class="skill"><div class="row sp small"><span>${AF(c.nameAr)}</span><span>${AR(c.score)} / ${AR(c.max)}</span></div><div class="bar ${c.score / c.max >= .6 ? 'ok' : 'bad'}"><i style="width:${c.score / c.max * 100}%"></i></div></div>`).join('')}
    ${fb.commentAr ? `<h3>ملاحظة عامة</h3><p>${AF(fb.commentAr)}</p>` : ''}
    ${fb.errors && fb.errors.length ? `<h3>أهم الأخطاء</h3>${fb.errors.map(e => `<div class="err"><div class="fr"><span class="o">${esc(e.original)}</span> → <span class="c">${esc(e.correction)}</span></div>${e.explicationAr ? `<div class="small muted">${AF(e.explicationAr)}</div>` : ''}</div>`).join('')}` : ''}
    ${fb.conseilsAr && fb.conseilsAr.length ? `<h3>نصائح للمرة الجاية</h3><ul>${fb.conseilsAr.map(c => `<li>${AF(c)}</li>`).join('')}</ul>` : ''}
    ${fb.corrected ? `<details><summary><b>النص بعد التصحيح</b></summary><div class="doc fr">${esc(fb.corrected)}</div></details>` : ''}
  </div>`;
}

/* ---------- الكتابة ---------- */
function writingActivity(id, d, head) {
  view(`${head}
  <div class="card"><h3 style="margin-top:0">الموضوع</h3><div class="doc fr">${esc(d.prompt)}</div>
    ${d.tipsAr ? `<h3>نصائح</h3><ul>${d.tipsAr.map(t => `<li>${AF(t)}</li>`).join('')}</ul>` : ''}
    <div id="tm"></div></div>
  <div class="card">
    <textarea id="tx" class="fr" lang="fr" spellcheck="false" placeholder="Écrivez votre texte ici…">${esc(ST.drafts[id] || '')}</textarea>
    <div class="row sp small"><span id="wc"></span><span class="muted">المسودة بتنحفظ تلقائياً</span></div>
    <div style="height:10px"></div>
    <div class="row">
      ${hasAI() ? '<button class="btn grow" id="aib">تصحيح بالذكاء الاصطناعي</button>' : ''}
      <button class="btn sec grow" id="slf">تقييم ذاتي</button>
      ${d.model ? '<button class="btn ghost grow" id="mdl">عرض النموذج</button>' : ''}
    </div>
  </div>
  <div id="mdlbox"></div><div id="out">${ST.fb[id] ? feedbackHTML(ST.fb[id], id) : (historyLine(id) ? `<div class="card tight"><b>محاولاتك</b>${historyLine(id)}</div>` : '')}</div>`);
  timerWidget($('#tm'), 60, 'وقت الامتحان: ساعة');
  const tx = $('#tx'), wc = $('#wc');
  const upd = () => { const n = wordCount(tx.value); wc.innerHTML = `عدد الكلمات: <b style="color:${n >= (d.minWords || 250) ? 'var(--ok)' : 'var(--warn)'}">${AR(n)}</b> / ${AR(d.minWords || 250)}`; ST.drafts[id] = tx.value; save(); };
  tx.oninput = upd; upd();
  if ($('#mdl')) $('#mdl').onclick = () => { const b = $('#mdlbox'); b.innerHTML = b.innerHTML ? '' : `<div class="card"><h3 style="margin-top:0">نموذج إجابة</h3><p class="small muted">النموذج للمقارنة بعد ما تكتب، مو للحفظ.</p><div class="doc fr">${esc(d.model)}</div></div>`; };
  $('#slf').onclick = () => {
    if (wordCount(tx.value) < 30) return toast('اكتب النص أول');
    const out = $('#out'); out.innerHTML = ''; out.appendChild(selfGrid(GRID_PE, (score, criteria) => {
      record(id, score, 25, { mode: 'self' }); ST.fb[id] = { score, criteria, commentAr: 'تقييم ذاتي' }; save();
      out.innerHTML = feedbackHTML(ST.fb[id], id); toast('انحفظت العلامة');
    }));
    out.scrollIntoView({ behavior: 'smooth' });
  };
  if ($('#aib')) $('#aib').onclick = async () => {
    const n = wordCount(tx.value); if (n < 60) return toast('النص قصير كتير للتصحيح');
    const b = $('#aib'); b.disabled = true; b.textContent = 'عم يصحّح… (نص دقيقة تقريباً)';
    try {
      const t = await ai(evalSystem('PE'), [{ role: 'user', content: `Consigne :\n${d.prompt}\n\nNombre de mots : ${n}\n\nProduction de l'apprenante :\n${tx.value}` }], 8000, { json: true });
      const fb = t; fb.score = Math.max(0, Math.min(25, +fb.score || 0));
      record(id, fb.score, 25, { mode: 'ai' }); ST.fb[id] = fb; save();
      $('#out').innerHTML = feedbackHTML(fb, id); $('#out').scrollIntoView({ behavior: 'smooth' });
    } catch (e) { console.error(e); toast(aiErr(e), 4000); }
    b.disabled = false; b.textContent = 'تصحيح بالذكاء الاصطناعي';
  };
}

/* ---------- العرض الشفهي ---------- */
function speakingActivity(id, d, head) {
  view(`${head}
  <div class="card"><h3 style="margin-top:0">الوثيقة</h3><div class="doc fr">${esc(d.doc)}</div><p class="fr" style="font-weight:500">${esc(d.task)}</p>
    <div id="t1"></div><div id="t2" style="margin-top:6px"></div></div>
  <div class="card"><h3 style="margin-top:0">١. العرض الشخصي</h3>
    <p class="small muted">اضغط على التسجيل واحكي عرضك بالفرنسي. كلامك بيتحوّل لنص، وفيك تعدّله إذا الجهاز ما فهم كلمة.</p>
    <button class="btn mic block" id="mic"></button><div class="small muted fr" id="pv" style="min-height:1.4em"></div>
    <textarea id="tx" class="fr" lang="fr" placeholder="Votre exposé…">${esc(ST.drafts[id] || '')}</textarea>
    <div class="small muted" id="wc"></div></div>
  <div class="card"><h3 style="margin-top:0">٢. أسئلة الفاحص</h3><p class="small muted">اسمع السؤال وجاوب بصوتك.</p>
    ${(d.questionsExaminer || []).map((q, i) => `<div class="q"><div class="row"><button class="btn ghost sm" data-say="${i}">🔊</button><span class="fr grow">${esc(q)}</span></div>
      <button class="btn sec sm mic" data-mic="${i}" style="margin-top:6px"></button><textarea class="fr ans" data-a="${i}" style="min-height:70px;margin-top:6px">${esc((ST.drafts[id + '_q'] || [])[i] || '')}</textarea></div>`).join('')}
  </div>
  <div class="row">${hasAI() ? '<button class="btn grow" id="aib">تقييم بالذكاء الاصطناعي</button>' : ''}<button class="btn sec grow" id="slf">تقييم ذاتي</button></div>
  <div id="out">${ST.fb[id] ? feedbackHTML(ST.fb[id], id) : (historyLine(id) ? `<div class="card tight"><b>محاولاتك</b>${historyLine(id)}</div>` : '')}</div>`);
  timerWidget($('#t1'), d.prepMin || 30, 'وقت التحضير');
  timerWidget($('#t2'), d.talkMin || 7, 'وقت العرض');
  const tx = $('#tx');
  const stops = [micButton($('#mic'), tx, $('#pv'))];
  tx.oninput = () => { ST.drafts[id] = tx.value; $('#wc').textContent = 'عدد الكلمات: ' + AR(wordCount(tx.value)); save(); }; tx.oninput();
  $$('[data-say]').forEach(b => b.onclick = () => TTS.speak([{ t: d.questionsExaminer[+b.dataset.say] }]));
  $$('[data-mic]').forEach(b => { const ta = $(`[data-a="${b.dataset.mic}"]`); stops.push(micButton(b, ta)); });
  $$('.ans').forEach(ta => ta.oninput = () => { ST.drafts[id + '_q'] = $$('.ans').map(x => x.value); save(); });
  window._cleanup = () => stops.forEach(f => f && f());
  $('#slf').onclick = () => {
    const out = $('#out'); out.innerHTML = ''; out.appendChild(selfGrid(GRID_PO, (score, criteria) => {
      record(id, score, 25, { mode: 'self' }); ST.fb[id] = { score, criteria, commentAr: 'تقييم ذاتي' }; save(); out.innerHTML = feedbackHTML(ST.fb[id], id);
    }));
    out.scrollIntoView({ behavior: 'smooth' });
  };
  if ($('#aib')) $('#aib').onclick = async () => {
    if (wordCount(tx.value) < 40) return toast('العرض قصير كتير، احكي أكتر');
    const b = $('#aib'); b.disabled = true; b.textContent = 'عم يقيّم…';
    const qa = (d.questionsExaminer || []).map((q, i) => `Examinateur : ${q}\nApprenante : ${($$('.ans')[i] || {}).value || '(pas de réponse)'}`).join('\n\n');
    try {
      const t = await ai(evalSystem('PO'), [{ role: 'user', content: `Épreuve : monologue suivi puis questions de l'examinateur.\nDocument déclencheur :\n${d.doc}\nConsigne : ${d.task}\n\nTranscription du monologue :\n${tx.value}\n\nÉchange avec l'examinateur :\n${qa}` }], 8000, { json: true });
      const fb = t; fb.score = Math.max(0, Math.min(25, +fb.score || 0));
      record(id, fb.score, 25, { mode: 'ai' }); ST.fb[id] = fb; save();
      $('#out').innerHTML = feedbackHTML(fb, id); $('#out').scrollIntoView({ behavior: 'smooth' });
    } catch (e) { console.error(e); toast(aiErr(e), 4000); }
    b.disabled = false; b.textContent = 'تقييم بالذكاء الاصطناعي';
  };
}

/* ---------- النقاش ---------- */
function debateActivity(id, d, head) {
  const live = hasAI();
  let chat = [{ role: 'assistant', content: `Bonjour. Notre sujet aujourd'hui : « ${d.topic} » Quelle est votre position ? Je vous écoute.` }];
  const stops = [];
  view(`${head}
  <div class="card"><div class="doc fr" style="font-weight:500">${esc(d.topic)}</div><p class="small">${AF(d.stanceAr || '')}</p><div id="tm"></div></div>
  ${live ? `<div class="card"><h3 style="margin-top:0">نقاش مباشر مع الفاحص</h3>
      <p class="small muted">الفاحص بيحكي بصوت وبيعارض رأيك. جاوب بالصوت أو بالكتابة، وبعد ٣ أو ٤ ردود اضغط «إنهاء وتقييم».</p>
      <div class="chat" id="chat"></div>
      <button class="btn sec mic block" id="mic"></button><div class="small muted fr" id="pv" style="min-height:1.4em"></div>
      <textarea id="tx" class="fr" style="min-height:90px" placeholder="Votre réponse…"></textarea>
      <div class="row" style="margin-top:8px"><button class="btn grow" id="send">إرسال</button><button class="btn ghost grow" id="end">إنهاء وتقييم</button></div></div>`
    : `<div class="card"><h3 style="margin-top:0">تدريب على الاعتراضات</h3><p class="small muted">اسمع كل اعتراض من الفاحص وردّ عليه بصوتك.</p>
      ${d.objections.map((q, i) => `<div class="q"><div class="row"><button class="btn ghost sm" data-say="${i}">🔊</button><span class="fr grow">${esc(q)}</span></div>
      <button class="btn sec sm mic" data-mic="${i}" style="margin-top:6px"></button><textarea class="fr ans" data-a="${i}" style="min-height:70px;margin-top:6px"></textarea></div>`).join('')}
      <button class="btn block" id="slf">تقييم ذاتي</button></div>`}
  <div id="out">${ST.fb[id] ? feedbackHTML(ST.fb[id], id) : (historyLine(id) ? `<div class="card tight"><b>محاولاتك</b>${historyLine(id)}</div>` : '')}</div>`);
  timerWidget($('#tm'), 12, 'مدة النقاش بالامتحان');
  window._cleanup = () => stops.forEach(f => f && f());
  if (!live) {
    $$('[data-say]').forEach(b => b.onclick = () => TTS.speak([{ t: d.objections[+b.dataset.say] }]));
    $$('[data-mic]').forEach(b => stops.push(micButton(b, $(`[data-a="${b.dataset.mic}"]`))));
    $('#slf').onclick = () => {
      const out = $('#out'); out.innerHTML = ''; out.appendChild(selfGrid(GRID_PO, (score, criteria) => {
        record(id, score, 25, { mode: 'self' }); ST.fb[id] = { score, criteria, commentAr: 'تقييم ذاتي' }; save(); out.innerHTML = feedbackHTML(ST.fb[id], id);
      }));
    };
    return;
  }
  const draw = () => { $('#chat').innerHTML = chat.map(m => `<div class="msg ${m.role === 'user' ? 'me' : 'ai'} fr">${esc(m.content)}</div>`).join(''); };
  draw(); TTS.speak([{ t: chat[0].content }]);
  stops.push(micButton($('#mic'), $('#tx'), $('#pv')));
  const sys = `Tu joues l'examinateur de l'épreuve orale du DELF B2 (partie débat). Sujet : « ${d.topic} ». L'apprenante défend son point de vue ; tu prends systématiquement la position contraire pour la pousser à argumenter et à nuancer. Réponds en français naturel de niveau B2, en 2 à 4 phrases maximum, avec une seule objection ou question à la fois. Ne corrige pas ses fautes pendant le débat. Si elle répond en arabe, demande-lui gentiment de reformuler en français.`;
  $('#send').onclick = async () => {
    const v = $('#tx').value.trim(); if (!v) return;
    chat.push({ role: 'user', content: v }); $('#tx').value = ''; draw();
    const b = $('#send'); b.disabled = true; b.textContent = '…';
    try {
      const t = await ai(sys, [{ role: 'user', content: '(Début du débat : pose ta première question.)' }, ...chat], 800);
      chat.push({ role: 'assistant', content: t.trim() }); draw(); TTS.speak([{ t: t.trim() }]);
    } catch (e) { chat.pop(); draw(); $('#tx').value = v; toast(aiErr(e), 4000); }
    b.disabled = false; b.textContent = 'إرسال';
  };
  $('#end').onclick = async () => {
    const mine = chat.filter(m => m.role === 'user');
    if (mine.length < 2) return toast('احكي على الأقل ردّين قبل التقييم');
    const b = $('#end'); b.disabled = true; b.textContent = 'عم يقيّم…';
    try {
      const transcript = chat.map(m => (m.role === 'user' ? 'Apprenante : ' : 'Examinateur : ') + m.content).join('\n');
      const t = await ai(evalSystem('PO'), [{ role: 'user', content: `Épreuve : débat avec l'examinateur.\nSujet : ${d.topic}\n\nTranscription :\n${transcript}` }], 8000, { json: true });
      const fb = t; fb.score = Math.max(0, Math.min(25, +fb.score || 0));
      record(id, fb.score, 25, { mode: 'ai' }); ST.fb[id] = fb; save();
      $('#out').innerHTML = feedbackHTML(fb, id); $('#out').scrollIntoView({ behavior: 'smooth' });
    } catch (e) { toast(aiErr(e), 4000); }
    b.disabled = false; b.textContent = 'إنهاء وتقييم';
  };
}

/* ---------- توليد محتوى الأسابيع غير الجاهزة ---------- */
const GEN_SCHEMA = {
  grammar: (g) => `{"type":"grammar","titleAr":"…","titleFr":"${g}","lesson":[{"h":"titre Ar","p":"explication Ar","legend":true,"conj":[{"v":"infinitif","ar":"sens Ar","rows":["6 lignes, une par personne : je, tu, il / elle / on, nous, vous, ils / elles — terminaison qui change entre [crochets], radical irrégulier ou qui change entre {accolades}, ex. « que nous {pren}[ions] »"]}],"ex":["exemple français"]}],"questions":[{"q":"phrase française avec ___","o":["bonne réponse","distracteur","distracteur","distracteur"],"a":0,"e":"explication courte Ar"}]} — 5 à 6 blocs de leçon ; dès que le point de grammaire touche un temps ou un mode, donne des tableaux complets (les six personnes) pour au moins 3 verbes réguliers et les irréguliers fréquents ; « conj » et « legend » sont facultatifs pour les blocs sans conjugaison ; exactement 10 questions.`,
  reading: () => `{"type":"reading","titleAr":"…","titleFr":"titre de l'article","content":"article de presse français de 300 à 380 mots, en paragraphes séparés par \\n\\n","questions":[{"q":"question française","o":["bonne réponse","…","…","…"],"a":0}]} — exactement 6 questions, dont une sur le ton ou l'intention de l'auteur et une « Quelle information n'est PAS mentionnée ? ».`,
  reading2: () => `Format DELF « attribuer un point de vue » : deux personnes (prénoms français) donnent leur opinion sur une question liée au thème. {"type":"reading","titleAr":"نص قراءة: مين بيفكّر هيك؟","titleFr":"la question débattue","noteAr":"حدّدي صاحب كل رأي.","fixedOrder":true,"content":"Prénom1, fonction :\\n« opinion de 90 à 120 mots »\\n\\nPrénom2, fonction :\\n« opinion de 90 à 120 mots »","questions":[{"q":"affirmation française","o":["Prénom1","Prénom2","Les deux","Aucun des deux"],"a":index}]} — exactement 6 affirmations, en utilisant chacune des 4 réponses au moins une fois.`,
  listening: () => `{"type":"listening","titleAr":"…","titleFr":"…","lines":[{"sp":"J","t":"réplique française"},{"sp":"I","t":"…"}]} — interview radio ou reportage de 260 à 330 mots au total, découpé en répliques (sp = J pour le journaliste, I pour l'invité, ou A pour une seule voix), plus "questions" : exactement 6 questions comme pour la lecture.`,
  writing: () => `{"type":"writing","titleAr":"…","titleFr":"…","prompt":"consigne DELF B2 en français (lettre formelle, article ou contribution à un forum), 250 mots minimum","tipsAr":["…","…","…"],"minWords":250,"model":"copie modèle française de 260 à 290 mots, niveau B2 solide"}`,
  speaking: () => `{"type":"speaking","titleAr":"…","titleFr":"…","doc":"document déclencheur français de 60 à 90 mots qui présente un débat","task":"Dégagez le problème soulevé par ce document, puis présentez votre opinion de manière argumentée (5 à 7 minutes).","prepMin":30,"talkMin":7,"questionsExaminer":["4 questions françaises de l'examinateur"]}`,
  debate: () => `{"type":"debate","titleAr":"…","titleFr":"…","topic":"question de débat en français","stanceAr":"دافعي عن رأيك. الفاحص رح ياخد الموقف المعاكس.","objections":["4 objections françaises de l'examinateur"]}`,
  vocab: () => `{"type":"vocab","titleAr":"…","titleFr":"…","words":[["mot ou expression français avec article","traduction Ar"]]} — exactement 16 entrées utiles pour le DELF B2.`,
  checkpoint: (g, w) => `{"type":"checkpoint","titleAr":"اختبار الانتقال للأسبوع ${w + 1}","passPct":60,"sections":[{"kind":"none","titleAr":"القواعد","questions":[8 questions de grammaire sur les points de la semaine, avec "e"]},{"kind":"text","titleAr":"فهم المقروء","title":"titre","content":"texte français de 150 à 190 mots","questions":[6 questions]},{"kind":"audio","titleAr":"فهم المسموع","title":"titre","lines":[{"sp":"A","t":"…"}],"questions":[6 questions]}]} — chaque question : {"q":"…","o":["bonne réponse","…","…","…"],"a":0}`
};
async function generate(id) {
  const { w, key } = parseId(id); const p = C.plan[w - 1];
  const type = KEY_TYPE[key];
  const g = key === 'g2' ? (p.grammarFr[1] || p.grammarFr[0]) : p.grammarFr[0];
  const schemaKey = key === 'r2' ? 'reading2' : type;
  const sys = `Tu es concepteur expert de matériel de préparation au DELF B2 tout public, pour une apprenante arabophone syrienne de niveau B1 qui vise le B2. Semaine ${w} sur 12. Thème : « ${p.themeFr} ». Points de grammaire de la semaine : ${p.grammarFr.join(' ; ')}. ${w >= 11 ? "Cette semaine est un examen blanc : difficulté et longueur au niveau réel de l'examen." : ''}
Produis un contenu original, authentique (style presse ou radio française), précis, sans erreur de langue. Dans les QCM, une seule réponse est correcte et les distracteurs sont plausibles ; mets toujours la bonne réponse en premier ("a":0), l'application mélange l'ordre.
Les leçons et explications arabes sont claires, en dialecte syrien simple ; les mots français cités y restent en lettres latines entre « », jamais transcrits en arabe ; les phrases d'exemple vont dans "ex".
${AR_RULE}`;
  const usr = `Génère l'activité suivante, au format :\n${GEN_SCHEMA[schemaKey](g, w)}${type === 'grammar' ? `\nPoint de grammaire de cette leçon : ${g}.` : ''}`;
  const t = await ai(sys, [{ role: 'user', content: usr }], type === 'checkpoint' ? 12000 : 9000, { json: true });
  const d = t;
  d.type = type;
  const allQ = d.sections ? d.sections.flatMap(s => s.questions || []) : (d.questions || []);
  if (['grammar', 'reading', 'listening', 'checkpoint'].includes(type) && (!allQ.length || allQ.some(q => !Array.isArray(q.o) || q.o.length < 2 || !(q.a >= 0 && q.a < q.o.length)))) throw new Error('bad_gen');
  if (type === 'vocab' && !(Array.isArray(d.words) && d.words.length >= 6)) throw new Error('bad_gen');
  if (type === 'checkpoint') d.passPct = 60;
  ST.gen[id] = d; saveNow();
  return d;
}
function generateView(id) {
  const p = parseId(id); if (!p) { location.hash = '#/'; return; }
  const type = KEY_TYPE[p.key];
  view(`<a href="#/week/${p.w}" class="small">→ الأسبوع ${AR(p.w)}</a><h1>${TYPE_AR[type]}</h1>
    <div class="card">${hasAI() ? `<p>هالنشاط لسا ما انولّد. بياخد بين نص دقيقة ودقيقة.</p><button class="btn block" id="gen">توليد النشاط</button>` : '<p>محتوى هالأسبوع رح ينضاف قريباً.</p>'}</div>`);
  if ($('#gen')) $('#gen').onclick = async () => {
    const b = $('#gen'); b.disabled = true; b.textContent = 'عم يحضّر التمرين…';
    try { await generate(id); activity(id); }
    catch (e) { console.error(e); toast(e.message === 'bad_gen' ? 'طلع التمرين ناقص، جرّب كمان مرة' : aiErr(e), 4000); b.disabled = false; b.textContent = 'توليد النشاط'; }
  };
}


/* ---------- المعلّم: محادثة مع الذكاء الاصطناعي ---------- */
function tutorSystem(ctxId) {
  const cw = currentWeek(), p = C.plan[cw - 1];
  let ctx = '';
  const d = ctxId && getDef(ctxId);
  if (d) {
    ctx = `\nL'apprenante pose sa question depuis l'activité « ${d.titleFr || ''} » (${d.type}).`;
    if (d.lesson) ctx += `\nContenu de la leçon : ${d.lesson.map(x => x.h + ' — ' + (x.p || '') + ' ' + (x.ex || []).join(' / ')).join(' | ').slice(0, 3000)}`;
    if (d.content) ctx += `\nTexte de l'activité : ${d.content.slice(0, 2500)}`;
    if (d.lines) ctx += `\nTranscription : ${d.lines.map(l => l.t).join(' ').slice(0, 2500)}`;
    if (d.prompt) ctx += `\nConsigne : ${d.prompt}`;
    if (d.questions) ctx += `\nQuestions : ${d.questions.map(q => q.q + ' [réponse : ' + q.o[q.a] + ']').join(' | ').slice(0, 2500)}`;
  }
  return `Tu es un professeur de français bienveillant, patient et expert du DELF B2. Ton élève est une apprenante arabophone syrienne qui passe du niveau B1 au niveau B2. Elle est en semaine ${cw} sur 12 de son programme (thème : ${p.themeFr} ; grammaire : ${p.grammarFr.join(', ')}).${ctx}

Règles de réponse :
- Explique en arabe simple (dialecte syrien bienvenu), de façon claire et courte, avec des exemples.
- Dans une phrase arabe, un mot ou une courte expression française s'écrit TOUJOURS en lettres latines entre « » (ex. : بعد «bien que» منستعمل صيغة الشك) ; ne transcris JAMAIS le français en lettres arabes. Les phrases d'exemple complètes en français vont chacune sur leur propre ligne.
- Pour toute conjugaison, donne les six personnes, une par ligne (je, tu, il / elle / on, nous, vous, ils / elles). C'est OBLIGATOIRE : dans chaque forme conjuguée, mets la terminaison ou l'ajout qui change selon la personne entre crochets [ ], et un radical irrégulier ou qui change entre accolades { } ; l'application les affiche en rouge et en orange. Modèle à suivre exactement :
que je {soi}[s]
que tu {soi}[s]
qu'il / qu'elle {soi}[t]
que nous {soy}[ons]
que vous {soy}[ez]
qu'ils / qu'elles {soi}[ent]
Autres exemples : « nous parl[ions] », « elle est parti[e] », « j'[aurais] aimé ».
- Si elle écrit en français, corrige gentiment ses erreurs.
- Si elle demande des exercices, propose 3 à 5 questions numérotées, attends ses réponses, puis corrige en expliquant.
- Pas de tableaux Markdown ni de titres ; des listes simples avec « - » sont permises. Tu peux mettre un mot important entre **astérisques**.`;
}
function chatLineHTML(line) {
  const t = mark(line).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  const latin = (line.match(/[A-Za-zÀ-ÿ]/g) || []).length, arab = (line.match(/[؀-ۿ]/g) || []).length;
  if (latin > arab) return `<div class="fr" lang="fr">${t || '&nbsp;'}</div>`;
  return `<div dir="rtl">${AF(line.replace(/\*\*/g, ''), mark) || '&nbsp;'}</div>`;
}
function askView(ctxId) {
  ST.chat = ST.chat || [];
  const d = ctxId && getDef(ctxId);
  const back = ctxId ? `<a href="#/a/${ctxId}" class="small">→ رجوع للنشاط</a>` : `<a href="#/tools" class="small">→ أدوات</a>`;
  view(`${back}
  <div class="row sp"><h1>اسأل المعلّم</h1>${ST.chat.length ? '<button class="btn ghost sm" id="clr">محادثة جديدة</button>' : ''}</div>
  ${d ? `<div class="banner info small">السؤال عن: <b>${esc(d.titleAr)}</b></div>` : ''}
  ${!hasAI() ? '<div class="banner warn">المعلّم الذكي غير مفعّل حالياً. لازم مسؤول المنصة يضيف مفتاح الذكاء الاصطناعي.</div>' : ''}
  <div class="chat" id="chat"></div>
  ${!ST.chat.length ? `<div class="card tight small muted">أمثلة أسئلة:
    <div class="row" style="margin-top:8px">${['شو الفرق بين «bien que» و«même si»؟', 'صرّفلي فعل «être» بصيغة الشك', 'أعطيني ٥ تمارين على الشرطي', 'متى بستعمل الماضي الناقص؟'].map(x => `<button class="btn sec sm sug">${AF(x)}</button>`).join('')}</div></div>` : ''}
  <div class="card tight askbox">
    <textarea id="tx" dir="auto" style="min-height:80px" placeholder="اكتب سؤالك بالعربي أو بالفرنسي…"></textarea>
    <div class="small muted" id="pv" dir="auto" style="min-height:1.2em"></div>
    <div class="row small" style="margin-bottom:6px"><span class="muted">لغة التسجيل الصوتي:</span><button class="btn ghost sm ml" data-l="ar">عربي</button><button class="btn ghost sm ml" data-l="fr">Français</button></div>
    <div class="row"><button class="btn grow" id="send" ${hasAI() ? '' : 'disabled'}>إرسال</button><button class="btn sec mic" id="mic"></button></div>
  </div>`);
  const draw = () => {
    $('#chat').innerHTML = ST.chat.map((m, i) => `<div class="msg ${m.role === 'user' ? 'me' : 'ai'}">${m.content.split('\n').map(chatLineHTML).join('')}${m.role === 'assistant' && /[A-Za-zÀ-ÿ]{3}/.test(m.content) ? `<button class="btn ghost sm say" data-i="${i}" style="margin-top:6px">🔊 اسمع الفرنسي</button>` : ''}</div>`).join('');
    $$('.say').forEach(b => b.onclick = () => {
      const lines = ST.chat[+b.dataset.i].content.split('\n').map(l => l.replace(/[\[\]{}*]/g, '').replace(/^[-–•\d.\s]+/, '').trim()).filter(l => { const la = (l.match(/[A-Za-zÀ-ÿ]/g) || []).length, ar = (l.match(/[؀-ۿ]/g) || []).length; return la > 2 && la > ar; });
      if (lines.length) TTS.speak(lines.map(t => ({ t })));
    });
  };
  draw();
  const tx = $('#tx');
  const isSafari = /^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent);
  const AR_LANG = isSafari ? 'ar-SA' : 'ar-SY';
  let micLang = ST.settings.askLang || AR_LANG;
  if (micLang.startsWith('ar')) micLang = AR_LANG;
  const langUI = () => $$('.ml').forEach(b => b.classList.toggle('sel', b.dataset.l.slice(0, 2) === micLang.slice(0, 2)));
  $$('.ml').forEach(b => b.onclick = () => { micLang = b.dataset.l === 'ar' ? AR_LANG : 'fr-FR'; ST.settings.askLang = micLang; save(); langUI(); toast(micLang.startsWith('ar') ? 'التسجيل الصوتي صار بالعربي' : 'التسجيل الصوتي صار بالفرنسي'); });
  langUI();
  const stopMic = micButton($('#mic'), tx, $('#pv'), () => micLang);
  window._cleanup = () => stopMic && stopMic();
  $$('.sug').forEach(b => b.onclick = () => { tx.value = b.textContent; send(); });
  if ($('#clr')) $('#clr').onclick = () => { ST.chat = []; save(); askView(ctxId); };
  async function send() {
    const v = tx.value.trim(); if (!v || !hasAI()) return;
    ST.chat.push({ role: 'user', content: v }); tx.value = ''; draw();
    $$('.sug').forEach(b => b.closest('.card') && b.closest('.card').remove());
    const b = $('#send'); b.disabled = true; b.textContent = 'عم يكتب…';
    const wait = document.createElement('div'); wait.className = 'msg ai muted'; wait.textContent = '…'; $('#chat').appendChild(wait);
    wait.scrollIntoView({ behavior: 'smooth', block: 'end' });
    try {
      let msgs = ST.chat.slice(-20).map(m => ({ role: m.role, content: m.content }));
      while (msgs.length && msgs[0].role !== 'user') msgs.shift();
      const t = await ai(tutorSystem(ctxId), msgs, 3000);
      ST.chat.push({ role: 'assistant', content: t.trim() });
      ST.chat = ST.chat.slice(-60); save();
    } catch (e) { ST.chat.pop(); tx.value = v; toast(aiErr(e), 4000); }
    draw(); b.disabled = false; b.textContent = 'إرسال';
    const last = $('#chat').lastElementChild; if (last) last.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  $('#send').onclick = send;
  tx.onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send(); };
}

/* ---------- التقدّم ---------- */
function chartSVG() {
  const colors = { CO: '#2d6aa3', CE: '#1e8a5a', PE: '#c2412d', PO: '#b7791f', GR: '#7a5ab8' };
  const series = { CO: [], CE: [], PE: [], PO: [], GR: [] };
  const all = [];
  for (const id in ST.attempts) for (const a of ST.attempts[id]) {
    if (a.sec) a.sec.forEach(x => all.push({ t: a.t, k: x.k, p: x.m ? x.s / x.m * 100 : 0 }));
    else { const d = getDef(id); const k = d && TYPE_SKILL[d.type]; if (k) all.push({ t: a.t, k, p: a.p }); }
  }
  all.sort((a, b) => a.t - b.t).forEach(x => series[x.k].push(x.p));
  const W = 320, H = 160, pad = 24;
  let paths = '';
  for (const k in series) {
    const s = series[k].slice(-15); if (!s.length) continue;
    const pts = s.map((p, i) => [pad + (s.length === 1 ? (W - 2 * pad) / 2 : i * (W - 2 * pad) / (s.length - 1)), H - pad - p / 100 * (H - 2 * pad)]);
    paths += `<polyline fill="none" stroke="${colors[k]}" stroke-width="2.2" points="${pts.map(p => p.join(',')).join(' ')}"/>` + pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="2.6" fill="${colors[k]}"/>`).join('');
  }
  if (!paths) return '<p class="muted small">لسا ما في محاولات كافية لرسم المنحنى.</p>';
  const grid = [0, 50, 100].map(v => `<line x1="${pad}" x2="${W - pad}" y1="${H - pad - v / 100 * (H - 2 * pad)}" y2="${H - pad - v / 100 * (H - 2 * pad)}" stroke="currentColor" stroke-opacity=".12"/><text x="${W - 4}" y="${H - pad - v / 100 * (H - 2 * pad) + 4}" font-size="9" fill="currentColor" opacity=".55" text-anchor="end">${AR(v)}٪</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:520px;display:block;margin:auto;direction:ltr">${grid}${paths}</svg>
  <div class="row small" style="justify-content:center">${Object.keys(colors).filter(k => series[k].length).map(k => `<span><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${colors[k]}"></span> ${SKILLS[k]}</span>`).join('')}</div>`;
}
function progress() {
  const est = skillEstimates();
  const four = ['CO', 'CE', 'PE', 'PO'];
  const tot = four.reduce((s, k) => s + (est[k] ? est[k].v : 0), 0);
  const allMeasured = four.every(k => est[k]);
  const pass = allMeasured && tot >= 50 && four.every(k => est[k].v >= 5);
  const cps = C.plan.map(p => ({ w: p.w, a: attemptsOf(`w${p.w}-cp`) })).filter(x => x.a.length);
  view(`<h1>تقدّمي</h1>
  <div class="card result"><div class="muted">تقدير علامة الدلف</div><div class="big">${AR(Math.round(tot))} / ١٠٠</div>
    <div>${!allMeasured ? '<span class="pill">لازم محاولات بالمهارات الأربع لتقدير كامل</span>' : pass ? '<span class="pill ok">ضمن منطقة النجاح ✔</span>' : '<span class="pill bad">لسا تحت حدّ النجاح</span>'}</div></div>
  <div class="card">${four.concat('GR').map(k => {
    const e = est[k]; const v = e ? e.v : 0;
    return `<div class="skill"><div class="row sp"><span>${SKILLS[k]}</span><b>${e ? AR(Math.round(v * 10) / 10) + ' / ٢٥' : '—'}</b></div><div class="bar ${v >= 12.5 ? 'ok' : v >= 5 ? '' : 'bad'}"><i style="width:${v / 25 * 100}%"></i></div></div>`;
  }).join('')}<p class="small muted">التقدير معدّل آخر نتيجة بآخر ستة أنشطة بكل مهارة. القواعد مو جزء من علامة الامتحان، بس بتأثر على كل المهارات.</p></div>
  <div class="card"><h2 style="margin-top:0">منحنى التطور</h2>${chartSVG()}</div>
  <div class="card"><h2 style="margin-top:0">اختبارات الانتقال</h2>
    ${cps.length ? `<table class="tbl"><tr><th>الأسبوع</th><th>المحاولات</th><th>الأفضل</th><th></th></tr>${cps.map(x => `<tr><td>${AR(x.w)}</td><td>${x.a.map(a => AR(Math.round(a.p)) + '٪').join('، ')}</td><td><b>${AR(Math.round(Math.max(...x.a.map(a => a.p))))}٪</b></td><td>${ST.passed[x.w] ? '<span class="pill ok">نجاح</span>' : '<span class="pill warn">لسا</span>'}</td></tr>`).join('')}</table>` : '<p class="muted small">لسا ما في اختبارات.</p>'}
  </div>
  <div class="card"><h2 style="margin-top:0">كل الأنشطة</h2>
    ${Object.keys(ST.attempts).filter(id => ST.attempts[id].length).sort().map(id => { const d = getDef(id); return d ? `<a class="act" href="#/a/${id}"><span class="ico">${TYPE_ICON[d.type] || '•'}</span><span class="t">${esc(d.titleAr)}${historyLine(id)}</span>${statusPill(id)}</a>` : ''; }).join('') || '<p class="muted small">لسا ما في أنشطة.</p>'}
  </div>`);
}

/* ---------- أدوات ---------- */
function tools() {
  const tb = C.toolbox;
  view(`<h1>أدوات ونصائح</h1>
  <a class="card tight" href="#/ask" style="display:block;color:inherit"><div class="row sp"><b>💬 اسأل المعلّم</b><span class="muted small">أي سؤال عن القواعد أو تمارين إضافية</span></div></a>
  <div class="card"><h2 style="margin-top:0">شكل الامتحان</h2>
    <ul><li>أربع مسابقات، كل وحدة من ٢٥: فهم المسموع، فهم المقروء، الإنتاج الكتابي، الإنتاج الشفهي.</li>
    <li>للنجاح: ٥٠ من ١٠٠ على الأقل، وما تنزل أي مسابقة عن ٥ من ٢٥.</li>
    <li>الفهم المسموع والمقروء كله أسئلة اختيار من متعدد.</li>
    <li>الكتابة: ساعة، ونص فيه رأي وحجج بـ٢٥٠ كلمة على الأقل.</li>
    <li>الشفهي: ٣٠ دقيقة تحضير، وبعدها عرض ونقاش مع الفاحص لمدة ٢٠ دقيقة تقريباً.</li>
    <li>الامتحان بينقدّم حضورياً بمركز امتحانات معتمد.</li></ul></div>
  <div class="card"><h2 style="margin-top:0">الكتابة</h2><ul>${tb.writingAr.map(t => `<li>${AF(t)}</li>`).join('')}</ul><h3>عبارات مفيدة</h3><div class="ex lesson">${tb.writingFr.map(t => `<div class="doc fr" style="margin:6px 0;padding:8px 12px">${esc(t)}</div>`).join('')}</div></div>
  <div class="card"><h2 style="margin-top:0">الشفهي</h2><ul>${tb.speakingAr.map(t => `<li>${AF(t)}</li>`).join('')}</ul><h3>عبارات مفيدة</h3>${tb.speakingFr.map(t => `<div class="doc fr" style="margin:6px 0;padding:8px 12px">${esc(t)}</div>`).join('')}</div>
  <div class="card"><h2 style="margin-top:0">مصادر مجانية للاستماع والتدريب</h2>
    <a class="act" href="https://www.france-education-international.fr/diplome/delf-tout-public/niveau-b2/exemples-sujets" target="_blank" rel="noopener"><span class="ico">★</span><span class="t">نماذج امتحانات رسمية مع التسجيلات<small>موقع الجهة المنظّمة للامتحان</small></span></a>
    <a class="act" href="https://apprendre.tv5monde.com/fr" target="_blank" rel="noopener"><span class="ico">📺</span><span class="t">تمارين فيديو حسب المستوى<small>تي في ٥ موند</small></span></a>
    <a class="act" href="https://francaisfacile.rfi.fr/fr/" target="_blank" rel="noopener"><span class="ico">📻</span><span class="t">أخبار بفرنسية سهلة مع النص<small>إذاعة فرنسا الدولية</small></span></a>
  </div>`);
}

/* ---------- الإعدادات ---------- */
function settings() {
  const vs = TTS.voices;
  view(`<h1>الإعدادات</h1>
  <div class="card"><div class="row sp"><span>الحساب</span><b>${esc(S.name)}</b></div>
    ${S.role === 'admin' ? '<a class="btn sec block" style="margin-top:10px" href="admin.html">لوحة الإدارة</a>' : ''}</div>
  <div class="card"><h3 style="margin-top:0">الصوت</h3>
    <label>صوت القراءة الفرنسي</label>
    <select id="vo">${vs.length ? vs.map(v => `<option ${v.name === ST.settings.voice ? 'selected' : ''} value="${esc(v.name)}">${esc(v.name)}</option>`).join('') : '<option>ما في أصوات فرنسية بهالجهاز</option>'}</select>
    <label>سرعة القراءة: <b id="rv">${AR(ST.settings.rate)}</b></label>
    <input type="range" id="rt" min="0.6" max="1.2" step="0.05" value="${ST.settings.rate}">
    <button class="btn ghost sm" id="tt" style="margin-top:8px">🔊 تجربة</button>
    <p class="small muted">إذا ما في صوت فرنسي، نزّل الصوت الفرنسي من إعدادات الجهاز (قسم القراءة الصوتية أو تحويل النص إلى كلام).</p></div>
  <div class="card"><h3 style="margin-top:0">الخطة</h3>
    <label>تاريخ البداية</label><input type="date" id="sd" value="${ST.startDate}" dir="ltr">
    <button class="btn sec sm" id="sds" style="margin-top:8px">حفظ التاريخ</button></div>
  <div class="card"><h3 style="margin-top:0">التصحيح الذكي</h3>
    <p class="small">${hasAI() ? `مفعّل. استعملت اليوم ${AR(ST.ai.day === todayStr() ? ST.ai.count : 0)} من ${AR(K.dailyQuota || 15)} طلب.` : 'غير مفعّل حالياً. التقييم الذاتي متاح دايماً.'}</p>
    ${ST.aiErr ? `<p class="small muted">آخر خطأ: ${shortDate(new Date(ST.aiErr.t))} ${AR(new Date(ST.aiErr.t).toTimeString().slice(0, 5))}</p><div class="doc fr small">${esc(ST.aiErr.m)}</div>` : ''}</div>
  <div class="card"><h3 style="margin-top:0">نسخة احتياطية</h3>
    <p class="small muted">التقدّم محفوظ على هالجهاز. خود نسخة من وقت للتاني، أو لتنقل التقدّم لجهاز تاني.</p>
    <div class="row"><button class="btn sec grow" id="ex">تنزيل نسخة</button><label class="btn ghost grow" style="margin:0">استرجاع نسخة<input type="file" id="im" accept=".json,application/json" hidden></label></div></div>
  <button class="btn danger block" id="lo">تسجيل الخروج</button>`);
  if (vs.length) $('#vo').onchange = e => { ST.settings.voice = e.target.value; save(); };
  $('#rt').oninput = e => { ST.settings.rate = +e.target.value; $('#rv').textContent = AR(ST.settings.rate); save(); };
  $('#tt').onclick = () => TTS.speak([{ t: "Bonjour ! Je vais vous accompagner jusqu'au niveau B2." }]);
  $('#sds').onclick = () => { ST.startDate = $('#sd').value || ST.startDate; saveNow(); toast('انحفظ التاريخ'); };
  $('#ex').onclick = () => {
    saveNow();
    const blob = new Blob([JSON.stringify({ app: 'delf-b2', h: S.h, at: Date.now(), state: ST })], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `delf-b2-${todayStr()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  $('#im').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const o = JSON.parse(await f.text()); if (o.app !== 'delf-b2' || !o.state) throw 0; if (!confirm('رح تنستبدل البيانات الحالية بالنسخة. متابعة؟')) return; ST = Object.assign(defState(), o.state); saveNow(); toast('تم الاسترجاع'); location.hash = '#/'; route(); }
    catch { toast('الملف غير صالح'); }
  };
  $('#lo').onclick = () => { saveNow(); logout(); };
}

/* ============ التشغيل ============ */
(async function boot() {
  let sess = null; try { sess = JSON.parse(lsGet(SESSION_KEY) || 'null'); } catch { }
  if (!sess) return renderLogin();
  try { await openSession(sess); start(); }
  catch (e) { console.error(e); lsDel(SESSION_KEY); renderLogin(e.message === 'revoked' ? 'الحساب غير فعّال. تواصل مع مسؤول المنصة.' : 'سجّل الدخول من جديد'); }
})();
})();
