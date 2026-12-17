/* لوحة الإدارة: الحسابات، مفتاح الذكاء الاصطناعي، والحفظ على جيت هاب */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const AR = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
function toast(m, ms = 3000) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(t._h); t._h = setTimeout(() => t.hidden = true, ms); }
const ss = { get: k => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch { } } };
async function fetchJSON(p) { const r = await fetch(p + '?v=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw new Error(p); return r.json(); }
function genPass() { const a = 'abcdefghjkmnpqrstuvwxyzACDEFGHJKLMNPQRSTUVWXYZ23456789'; return Array.from(crypto.getRandomValues(new Uint8Array(10)), b => a[b % a.length]).join(''); }

let MKraw = null, MK = null, USERS = null, KEYS = null, ME = null, dirty = false, SECRETS = {};
const RSA_PUB = {"kty":"RSA","n":"sZFeNHUXo3_laJY47osJWqcbTGj6qVY6twQZ22BG3EFSOvVVkFNl0QM0_FR-VhbwflzZo0Xc4LDo3g34CpnJZ9sDZ4pOn4ouWZ_J7vs13anwfKyk89mSp6XJ4nVfAFK6vVbWNWHvoBBzSrHFwHBoppOogCcUc4u-4nbym0BS_0LJjHRVock9FW_GfRSkhqGXyXlc_QGqF-yXM3BEoGJXDNTmUXQLtb_hMUwNPGv6-alCl7KCpR7Mh6y8GN2SGYKB_kQQJKO9vMHHlwpmaO1Zla1bjMv7-FSLikAlBGgH8XHPVxA0XK3xNoT_w0EFYSqpaEVWK8j1fuAwk4iRgdIjLPAYf4ozhtrgQ5qGwjRg6g43TGOjCBBbsUSWOQB9KvoFAFWJ2g0aQ_BdunzxEOzisoW9-W07P4SOWMjdvWjNgBhtwXX7U1L2jYeoIxQ0xn0yc91X4FjgINpJhlk67H4IA3AnX4RLYI_2rTn0fF7n0GjGG1oByvhBJKqcXtKoggth","e":"AQAB"};
async function sealForBuilder(text) {
  const k = await crypto.subtle.importKey('jwk', RSA_PUB, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']);
  return DCrypto.b64(await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, k, new TextEncoder().encode(text)));
}

function login(msg) {
  $('#app').innerHTML = `<div class="login card"><div class="logo">لوحة الإدارة</div>
    ${msg ? `<div class="banner warn">${esc(msg)}</div>` : ''}
    <form id="f"><label>اسم المستخدم</label><input id="u" dir="ltr" autocapitalize="none" required>
    <label>كلمة السر</label><input id="p" type="password" dir="ltr" required>
    <div style="height:12px"></div><button class="btn block">دخول</button></form></div>`;
  $('#f').onsubmit = async e => {
    e.preventDefault();
    USERS = await fetchJSON('data/users.json');
    const r = await DCrypto.openEntry(USERS, $('#u').value, $('#p').value);
    if (!r) return toast('بيانات الدخول غلط');
    if (r.payload.role !== 'admin') return toast('هالحساب ما إله صلاحية إدارة');
    MKraw = r.payload.mk; MK = await DCrypto.importMK(DCrypto.unb64(MKraw));
    KEYS = await DCrypto.decJSON(MK, await fetchJSON('data/keys.json'));
    KEYS.directory = KEYS.directory || [];
    try { SECRETS = await fetchJSON('data/secrets.json'); } catch { SECRETS = {}; }
    ME = { h: r.h, name: r.payload.name, u: $('#u').value.trim() };
    $('#who').textContent = ME.name;
    render();
  };
}

function render() {
  const repoGuess = (() => { const host = location.hostname.split('.')[0]; const seg = location.pathname.split('/').filter(Boolean)[0] || ''; return location.hostname.endsWith('github.io') ? { o: host, r: seg && !seg.endsWith('.html') ? seg : host + '.github.io' } : { o: '', r: '' }; })();
  const gh = { o: ss.get('gh_o') || repoGuess.o, r: ss.get('gh_r') || repoGuess.r, b: ss.get('gh_b') || 'main', t: ss.get('gh_t') || '' };
  $('#app').innerHTML = `
  <a href="./" class="small">→ المنصة</a>
  <h1>إدارة المنصة</h1>
  ${dirty ? '<div class="banner warn">في تعديلات ما انحفظت بعد. احفظها من القسم الأخير.</div>' : ''}
  <div class="card"><h2 style="margin-top:0">المستخدمون (${AR(KEYS.directory.length)})</h2>
    <table class="tbl"><tr><th>الاسم</th><th>اسم الدخول</th><th>الدور</th><th></th></tr>
    ${KEYS.directory.map((d, i) => `<tr><td>${esc(d.name)}</td><td class="fr">${esc(d.u)}</td><td>${d.role === 'admin' ? 'مدير' : 'متدرّب'}</td>
      <td><button class="btn ghost sm" data-reset="${i}">كلمة سر جديدة</button> ${d.h !== ME.h ? `<button class="btn ghost sm" data-del="${i}" style="color:var(--bad)">حذف</button>` : ''}</td></tr>`).join('')}
    </table>
    <h3>إضافة مستخدم</h3>
    <div class="grid2"><div><label>الاسم الظاهر</label><input id="nn" placeholder="مثلاً: آلاء"></div>
    <div><label>اسم الدخول (أحرف لاتينية)</label><input id="nu" dir="ltr" autocapitalize="none"></div></div>
    <label>كلمة السر</label><div class="row"><input id="np" dir="ltr" class="grow" style="width:auto"><button class="btn ghost sm" id="gp">توليد</button></div>
    <label>الدور</label><select id="nr"><option value="student">متدرّب</option><option value="admin">مدير</option></select>
    <div style="height:10px"></div><button class="btn block" id="add">إضافة</button>
    <p class="small muted">كلمات السر ما بتنحفظ بأي مكان. انسخها وابعتها للشخص قبل ما تسكّر الصفحة.</p>
  </div>

  <div class="card"><h2 style="margin-top:0">الذكاء الاصطناعي</h2>
    <p class="small">${KEYS.apiKey && !/^sk-ant-/.test(KEYS.apiKey) ? '<span style="color:var(--bad)">⚠ المحفوظ حالياً مو مفتاح كلود صحيح، حط المفتاح من جديد.</span>' : KEYS.apiKey ? 'المفتاح مضبوط ✔ (آخر أربعة محارف: <span class="fr">' + esc(KEYS.apiKey.slice(-4)) + '</span>)' : 'ما في مفتاح. التصحيح الذكي متوقف.'}</p>
    <label>مفتاح كلود الجديد (اتركه فاضي إذا ما بدك تغيّره)</label><input id="ak" type="text" dir="ltr" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" data-lpignore="true" placeholder="sk-ant-…" style="-webkit-text-security:disc">
    <label>النموذج</label><input id="am" dir="ltr" value="${esc(KEYS.model || 'claude-sonnet-5-5')}">
    <label>الحد اليومي للتصحيحات لكل مستخدم</label><input id="aq" type="number" min="0" max="200" value="${+KEYS.dailyQuota || 15}" dir="ltr">
    <div style="height:10px"></div><div class="row"><button class="btn sec grow" id="as">تطبيق</button>${KEYS.apiKey ? '<button class="btn ghost grow" id="ad" style="color:var(--bad)">حذف المفتاح</button>' : ''}</div>
    <p class="small muted">تنبيه: المفتاح مشفّر بالمستودع، بس أي شخص عنده حساب بالمنصة بيقدر تقنياً يوصل له من متصفحه. لهيك اعمل مفتاح خاص لهالمنصة وحطّ إله سقف صرف شهري من لوحة كلود.</p>
  </div>

  <div class="card"><h2 style="margin-top:0">توليد التسجيلات</h2>
    <p class="small">بيولّد تسجيلات بأصوات حقيقية مع خلفية لكل تمارين الاستماع، وبيرفعها مشفّرة. كل تسجيل بيتولّد مرة وحدة، وما بينعاد إلا إذا تغيّر نصه.</p>
    <div id="abbox"><button class="btn sec block" id="abopen">فتح الأداة</button></div>
  </div>

  <div class="card"><h2 style="margin-top:0">كلمة سرّي</h2>
    <label>كلمة السر الجديدة</label><input id="mp" type="password" dir="ltr" autocomplete="new-password">
    <div style="height:10px"></div><button class="btn sec block" id="mps">تغيير</button></div>

  <div class="card"><h2 style="margin-top:0">حفظ التعديلات</h2>
    <p class="small">التعديلات بتصير فعّالة بعد ما ينرفع الملفّان على جيت هاب، وبعدها بدقيقة تقريباً بتتحدّث المنصة.</p>
    <div class="grid2"><div><label>صاحب المستودع</label><input id="go" dir="ltr" value="${esc(gh.o)}"></div><div><label>اسم المستودع</label><input id="gr" dir="ltr" value="${esc(gh.r)}"></div></div>
    <label>الفرع</label><input id="gb" dir="ltr" value="${esc(gh.b)}">
    <label>رمز الوصول لجيت هاب</label><input id="gt" type="password" dir="ltr" value="${esc(gh.t)}">
    <details class="small muted"><summary>كيف بعمل رمز الوصول؟</summary>
      <p>من إعدادات حسابك على جيت هاب: إعدادات المطوّر، ثم رموز الوصول الدقيقة، ثم رمز جديد. اختار هالمستودع بس، وأعطِ صلاحية قراءة وكتابة على المحتويات. الرمز بينحفظ بهالجلسة بس.</p>
      <div class="doc fr small">Settings → Developer settings → Fine-grained tokens → Generate new token → Only select repositories → Contents: Read and write</div></details>
    <div style="height:10px"></div>
    <button class="btn block" id="push">حفظ على جيت هاب</button>
    <button class="btn ghost block" id="dl" style="margin-top:8px">أو تنزيل الملفّين لرفعهم يدوياً</button>
  </div>`;

  $('#gp').onclick = () => { $('#np').value = genPass(); };
  $('#add').onclick = async () => {
    const name = $('#nn').value.trim(), u = $('#nu').value.trim(), p = $('#np').value, role = $('#nr').value;
    if (!name || !/^[a-zA-Z0-9._-]{3,32}$/.test(u)) return toast('اكتب اسم ظاهر واسم دخول من ٣ أحرف لاتينية أو أرقام على الأقل');
    if (p.length < 8) return toast('كلمة السر لازم تكون ٨ محارف أو أكتر');
    const h = await DCrypto.hashUser(u);
    if (USERS.users.some(x => x.h === h)) return toast('اسم الدخول موجود');
    USERS.users.push(await DCrypto.makeEntry(u, p, { mk: MKraw, name, role }, USERS.iter));
    KEYS.directory.push({ u, name, role, h, created: Date.now() });
    dirty = true; render();
    showCreds(name, u, p);
  };
  $$('[data-reset]').forEach(b => b.onclick = async () => {
    const d = KEYS.directory[+b.dataset.reset]; const p = genPass();
    if (!confirm(`كلمة سر جديدة لـ ${d.name}؟ القديمة رح توقف بعد الحفظ.`)) return;
    const e = await DCrypto.makeEntry(d.u, p, { mk: MKraw, name: d.name, role: d.role }, USERS.iter);
    USERS.users = USERS.users.map(x => x.h === d.h ? e : x);
    dirty = true; render(); showCreds(d.name, d.u, p);
  });
  $$('[data-del]').forEach(b => b.onclick = () => {
    const d = KEYS.directory[+b.dataset.del];
    if (!confirm(`حذف حساب ${d.name}؟`)) return;
    USERS.users = USERS.users.filter(x => x.h !== d.h);
    KEYS.directory = KEYS.directory.filter(x => x.h !== d.h);
    dirty = true; render();
  });
  $('#as').onclick = () => {
    const k = $('#ak').value.trim();
    if (k && !/^sk-ant-[A-Za-z0-9_-]{20,}$/.test(k)) return toast('هاد مو مفتاح كلود. المفتاح بيبدأ بـ sk-ant- وبتاخده من لوحة كلود للمطوّرين.', 6000);
    if (k) KEYS.apiKey = k;
    KEYS.model = $('#am').value.trim() || 'claude-sonnet-5-5';
    KEYS.dailyQuota = Math.max(0, +$('#aq').value || 0);
    dirty = true; render(); toast('تم. لا تنسى الحفظ.');
  };
  $('#abopen').onclick = async () => {
    await new Promise((ok, ko) => { const sc = document.createElement('script'); sc.src = 'js/audio-builder.js?v=' + Date.now(); sc.onload = ok; sc.onerror = ko; document.body.appendChild(sc); });
    window.AudioBuilder.mount($('#abbox'), { MK, gh: () => ({ o: $('#go').value.trim(), r: $('#gr').value.trim(), b: $('#gb').value.trim() || 'main', t: $('#gt').value.trim() }) });
  };
  if (false) $('#es').onclick = async () => {
    const k = $('#ek').value.trim(); if (!k) return toast('اكتب المفتاح أول');
    if (k.length < 20 || /\s/.test(k)) return toast('المفتاح مو صحيح');
    SECRETS.eleven = await sealForBuilder(k); SECRETS.at = Date.now();
    dirty = true; render(); toast('تم. لا تنسى الحفظ.');
  };
  if ($('#ad')) $('#ad').onclick = () => { KEYS.apiKey = ''; dirty = true; render(); };
  $('#mps').onclick = async () => {
    const p = $('#mp').value; if (p.length < 8) return toast('٨ محارف على الأقل');
    const d = KEYS.directory.find(x => x.h === ME.h) || { name: ME.name, role: 'admin' };
    const e = await DCrypto.makeEntry(ME.u, p, { mk: MKraw, name: d.name, role: 'admin' }, USERS.iter);
    USERS.users = USERS.users.map(x => x.h === ME.h ? e : x);
    dirty = true; render(); toast('تم. احفظ التعديلات حتى تصير فعّالة.');
  };
  const files = async () => [
    ['data/users.json', JSON.stringify(USERS, null, 1)],
    ['data/keys.json', JSON.stringify(await DCrypto.encJSON(MK, KEYS))],
    ...(SECRETS.eleven ? [['data/secrets.json', JSON.stringify(SECRETS)]] : [])
  ];
  $('#dl').onclick = async () => {
    for (const [path, txt] of await files()) {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.download = path.split('/').pop(); a.click();
    }
    toast('نزّل الملفّين وارفعهم على مجلد البيانات بالمستودع.', 5000);
  };
  $('#push').onclick = async () => {
    const o = $('#go').value.trim(), r = $('#gr').value.trim(), br = $('#gb').value.trim() || 'main', t = $('#gt').value.trim();
    if (!o || !r || !t) return toast('عبّي بيانات المستودع ورمز الوصول');
    ss.set('gh_o', o); ss.set('gh_r', r); ss.set('gh_b', br); ss.set('gh_t', t);
    const b = $('#push'); b.disabled = true; b.textContent = 'عم يحفظ…';
    try {
      for (const [path, txt] of await files()) {
        const api = `https://api.github.com/repos/${encodeURIComponent(o)}/${encodeURIComponent(r)}/contents/${path}`;
        const hdr = { Authorization: 'Bearer ' + t, Accept: 'application/vnd.github+json' };
        const cur = await fetch(api + '?ref=' + encodeURIComponent(br), { headers: hdr });
        const sha = cur.ok ? (await cur.json()).sha : undefined;
        const put = await fetch(api, { method: 'PUT', headers: hdr, body: JSON.stringify({ message: 'admin: mise à jour ' + path, content: btoa(txt), sha, branch: br }) });
        if (!put.ok) throw new Error(put.status + ' ' + (await put.text()).slice(0, 200));
      }
      dirty = false; render(); toast('انحفظ ✔ المنصة بتتحدّث خلال دقيقة تقريباً.', 5000);
    } catch (e) { console.error(e); toast('فشل الحفظ: تأكد من رمز الوصول وصلاحياته.', 5000); b.disabled = false; b.textContent = 'حفظ على جيت هاب'; }
  };
}
function showCreds(name, u, p) {
  const box = document.createElement('div');
  box.className = 'card';
  box.innerHTML = `<h3 style="margin-top:0">بيانات دخول ${esc(name)}</h3>
    <div class="doc fr">${esc(location.origin + location.pathname.replace(/admin\.html$/, ''))}\nUtilisateur : ${esc(u)}\nMot de passe : ${esc(p)}</div>
    <button class="btn sec sm" style="margin-top:8px">نسخ</button>
    <p class="small muted">الحساب بيشتغل بعد «حفظ على جيت هاب».</p>`;
  $('button', box).onclick = () => navigator.clipboard.writeText($('.doc', box).textContent).then(() => toast('انسخ'));
  $('#app').prepend(box); window.scrollTo(0, 0);
}
window.addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
(async function auto() {
  let sess = null; try { sess = JSON.parse(localStorage.getItem('delf_session') || 'null'); } catch { }
  if (!sess || sess.role !== 'admin') return login();
  try {
    USERS = await fetchJSON('data/users.json');
    if (!USERS.users.find(x => x.h === sess.h)) return login();
    MKraw = sess.mk; MK = await DCrypto.importMK(DCrypto.unb64(MKraw));
    KEYS = await DCrypto.decJSON(MK, await fetchJSON('data/keys.json'));
    KEYS.directory = KEYS.directory || [];
    try { SECRETS = await fetchJSON('data/secrets.json'); } catch { SECRETS = {}; }
    const d = KEYS.directory.find(x => x.h === sess.h);
    ME = { h: sess.h, name: sess.name, u: sess.u || (d && d.u) || '' };
    $('#who').textContent = ME.name;
    render();
  } catch (e) { console.error(e); login(); }
})();
})();
