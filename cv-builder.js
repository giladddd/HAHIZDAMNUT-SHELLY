/* מחולל קורות חיים חינמי — ההזדמנות שלי. הכל רץ בדפדפן, שום מידע לא נשלח לשרת. */
(function () {
  'use strict';
  var KEY = 'hahizd_cv';
  var COLORS = ['#1A56A0', '#0F766E', '#7C3AED', '#BE123C', '#1E293B'];
  var state = null, built = false;

  function esc(t) {
    return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function $(id) { return document.getElementById(id); }

  function blank() {
    return { tpl: 'mod', color: COLORS[0], photo: '', name: '', title: '', phone: '', email: '', city: '', linkedin: '',
      summary: '', mil: [{}], exp: [{}], edu: [{}], skills: '', langs: '', recs: [], sample: false };
  }
  function sample() {
    return { tpl: 'mod', color: COLORS[0], photo: '', name: 'דניאל כהן', title: 'אנליסט נתונים (תפקיד ראשון)',
      phone: '050-1234567', email: 'daniel.cohen@email.com', city: 'תל אביב', linkedin: 'linkedin.com/in/daniel-cohen',
      summary: 'משוחרר צעיר עם ניסיון בניהול צוות תחת לחץ ובעבודה עם נתונים. לומד מהר, לוקח אחריות ומביא תוצאות. מחפש את התפקיד הראשון שלי בתחום הדאטה והאנליזה, שבו אוכל לצמוח ולהתפתח.',
      mil: [{ role: 'מפקד צוות', place: 'יחידה טכנולוגית', from: '2021', to: '2024',
        bullets: 'ניהלתי צוות של 12 חיילים ותעדפתי משימות בלחץ זמן\nבניתי תהליך עבודה חדש שקיצר משמעותית את זמני הטיפול\nהדרכתי ואימנתי חיילים חדשים עד להשתלבות מלאה' }],
      exp: [{ role: 'מנהל משמרת', place: 'מסעדה, תל אביב', from: '2024', to: 'היום',
        bullets: 'ניהול משמרת של 8 עובדים בשעות עומס\nשיפור שביעות רצון לקוחות וטיפול בפניות מורכבות' }],
      edu: [{ title: 'קורס Excel ו-SQL', place: 'קמפוס IL', year: '2025' }, { title: 'בגרות מלאה', place: 'תיכון', year: '2021' }],
      skills: 'Excel מתקדם\nSQL בסיסי\nניהול צוות\nעבודה תחת לחץ\nלמידה עצמאית מהירה',
      langs: 'עברית — שפת אם\nאנגלית — רמה גבוהה',
      recs: [{ name: 'רונית לוי', role: 'מנהלת, מסעדה בתל אביב', text: 'דניאל אחראי, יוזם ועובד מצוין תחת לחץ. ממליצה עליו בחום.' }],
      sample: true };
  }
  function load() {
    try { var s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && typeof s === 'object') return s; } catch (e) {}
    return sample();
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  /* ───────── preview ───────── */
  function lines(t) {
    return String(t || '').split('\n').map(function (x) { return x.replace(/^[\s•\-–·]+/, '').trim(); }).filter(Boolean);
  }
  function ul(t) { var l = lines(t); return l.length ? '<ul>' + l.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : ''; }
  function filled(e) { for (var k in e) { if (e[k] && String(e[k]).trim()) return true; } return false; }
  function dates(e) { var a = (e.from || '').trim(), b = (e.to || '').trim(); return a && b ? a + ' – ' + b : (a || b); }

  function expSec(title, list) {
    var items = (list || []).filter(filled);
    if (!items.length) return '';
    return '<div class="sec"><h2>' + title + '</h2>' + items.map(function (e) {
      return '<div class="en"><div class="t"><span>' + esc(e.role) + '</span><span class="d">' + esc(dates(e)) + '</span></div>' +
        (e.place ? '<div class="p">' + esc(e.place) + '</div>' : '') + ul(e.bullets) + '</div>';
    }).join('') + '</div>';
  }
  function eduSec(list) {
    var items = (list || []).filter(filled);
    if (!items.length) return '';
    return '<div class="sec"><h2>השכלה והכשרות</h2>' + items.map(function (e) {
      return '<div class="en"><div class="t"><span>' + esc(e.title) + '</span><span class="d">' + esc(e.year) + '</span></div>' +
        (e.place ? '<div class="p">' + esc(e.place) + '</div>' : '') + '</div>';
    }).join('') + '</div>';
  }
  function recSec(list) {
    var items = (list || []).filter(filled);
    if (!items.length) return '';
    return '<div class="sec"><h2>המלצות</h2>' + items.map(function (e) {
      return '<div class="rec">' + (e.text ? '<div>“' + esc(e.text) + '”</div>' : '') +
        '<div class="p"><strong>' + esc(e.name) + '</strong>' + (e.role ? ' · ' + esc(e.role) : '') + (e.phone ? ' · <span dir="ltr">' + esc(e.phone) + '</span>' : '') + '</div></div>';
    }).join('') + '</div>';
  }
  function listSec(title, t) {
    var l = lines(t);
    if (!l.length) return '';
    return '<div class="sec"><h2>' + title + '</h2>' + ul(t) + '</div>';
  }

  function cvHtml() {
    var s = state;
    var contact = [s.phone, s.email, s.city, s.linkedin].filter(function (x) { return x && x.trim(); });
    var photo = s.photo ? '<img class="ph" src="' + s.photo + '" alt="">' : '';
    var profile = s.summary && s.summary.trim() ? '<div class="sec"><h2>פרופיל</h2><div>' + esc(s.summary).replace(/\n/g, '<br>') + '</div></div>' : '';
    var core = profile + expSec('שירות צבאי', s.mil) + expSec('ניסיון תעסוקתי', s.exp) + eduSec(s.edu) + recSec(s.recs);
    var name = '<h1>' + esc(s.name || 'השם שלך') + '</h1>' + (s.title ? '<div class="role">' + esc(s.title) + '</div>' : '');

    if (s.tpl === 'cls') {
      var extra = (lines(s.skills).length || lines(s.langs).length)
        ? '<div class="two">' + listSec('כישורים', s.skills) + listSec('שפות', s.langs) + '</div>' : '';
      return '<div class="cvp cls" style="--ac:' + s.color + '"><div class="hd">' + photo +
        '<div style="flex:1">' + name + '<div class="contact">' + contact.map(function (c) { return '<span>' + esc(c) + '</span>'; }).join('') + '</div></div></div>' +
        core + extra + '</div>';
    }
    var side = photo +
      (contact.length ? '<h4>פרטי קשר</h4>' + contact.map(function (c) { return '<div class="it">' + esc(c) + '</div>'; }).join('') : '') +
      (lines(s.skills).length ? '<h4>כישורים</h4>' + lines(s.skills).map(function (c) { return '<div class="it">• ' + esc(c) + '</div>'; }).join('') : '') +
      (lines(s.langs).length ? '<h4>שפות</h4>' + lines(s.langs).map(function (c) { return '<div class="it">' + esc(c) + '</div>'; }).join('') : '');
    return '<div class="cvp mod" style="--ac:' + s.color + '"><aside>' + side + '</aside><div class="main">' + name + core + '</div></div>';
  }

  function renderPreview() {
    $('cvbScale').innerHTML = cvHtml();
    fit();
    var cv = $('cvbScale').firstChild;
    $('cvbWarn').style.display = cv && cv.offsetHeight > 1130 ? 'inline-block' : 'none';
  }
  function fit() {
    var pane = $('cvbPrev'), box = $('cvbScale'), frame = $('cvbFrame');
    if (!pane || !pane.clientWidth || !box.firstChild) return;
    var sc = Math.min(1, (pane.clientWidth - 56) / 794);
    box.style.transform = 'scale(' + sc + ')';
    frame.style.width = (794 * sc) + 'px';
    frame.style.height = (box.firstChild.offsetHeight * sc) + 'px';
  }

  /* ───────── form ───────── */
  function fld(label, path, val, ph, o) {
    o = o || {};
    var control = o.area
      ? '<textarea rows="' + (o.rows || 3) + '" data-k="' + path + '" placeholder="' + esc(ph || '') + '">' + esc(val) + '</textarea>'
      : '<input type="text" data-k="' + path + '" value="' + esc(val) + '" placeholder="' + esc(ph || '') + '"' + (o.dir ? ' dir="' + o.dir + '"' : '') + '>';
    return '<label class="cvb-f' + (o.full ? ' full' : '') + '"><span>' + label + '</span>' + control + '</label>';
  }
  function card(list, i, inner) {
    return '<div class="cvb-card"><button type="button" class="cvb-del" data-act="del" data-list="' + list + '" data-i="' + i + '" aria-label="מחק">✕</button><div class="cvb-grid">' + inner + '</div></div>';
  }
  function expForm(list) {
    return state[list].map(function (e, i) {
      var p = list + '.' + i + '.';
      return card(list, i,
        fld('תפקיד', p + 'role', e.role, list === 'mil' ? 'מפקד צוות' : 'מלצר, מוקדן, שליח...') +
        fld(list === 'mil' ? 'יחידה / חיל' : 'מקום עבודה', p + 'place', e.place, '') +
        fld('משנה', p + 'from', e.from, '2021') + fld('עד שנה', p + 'to', e.to, '2024 / היום') +
        fld('מה עשית? (שורה = נקודה)', p + 'bullets', e.bullets, 'למשל: ניהלתי צוות של 12 חיילים', { area: true, rows: 4, full: true }));
    }).join('');
  }
  function sec(title, hint, body, addList, addLabel) {
    return '<div class="cvb-sec"><h3>' + title + '</h3>' + (hint ? '<div class="cvb-hint">' + hint + '</div>' : '') + body +
      (addList ? '<button type="button" class="cvb-add" data-act="add" data-list="' + addList + '">+ ' + addLabel + '</button>' : '') + '</div>';
  }

  function renderForm() {
    var s = state, h = '';
    if (s.sample) {
      h += '<div class="cvb-banner">👀 זו דוגמה למבנה קורות חיים טוב — ערוך את הפרטים או <button type="button" data-act="reset">התחל מאפס</button></div>';
    }
    h += '<div class="cvb-tips"><strong>איך כותבים קו"ח שעובדים?</strong><br>• עמוד אחד • תרגם שפה צבאית לאזרחית ("קמ"ן" ← "אנליסט מידע") • שלח כ-PDF</div>';
    h += '<div class="cvb-sec"><h3>🎨 עיצוב</h3><div class="cvb-row">' +
      '<button type="button" class="cvb-chip' + (s.tpl === 'mod' ? ' on' : '') + '" data-act="tpl" data-v="mod">מודרני</button>' +
      '<button type="button" class="cvb-chip' + (s.tpl === 'cls' ? ' on' : '') + '" data-act="tpl" data-v="cls">קלאסי (מתאים למערכות סינון)</button></div>' +
      '<div class="cvb-row" style="margin-top:10px">' + COLORS.map(function (c) {
        return '<button type="button" class="cvb-sw' + (s.color === c ? ' on' : '') + '" data-act="color" data-v="' + c + '" style="background:' + c + '" aria-label="צבע"></button>';
      }).join('') + '</div></div>';
    h += sec('👤 פרטים אישיים', '',
      '<div class="cvb-grid">' + fld('שם מלא', 'name', s.name, 'דניאל כהן', { full: true }) +
      fld('תפקיד / יעד תעסוקתי', 'title', s.title, 'התפקיד שאתה מחפש', { full: true }) +
      fld('טלפון', 'phone', s.phone, '050-0000000', { dir: 'ltr' }) + fld('אימייל', 'email', s.email, '', { dir: 'ltr' }) +
      fld('עיר', 'city', s.city, '') + fld('LinkedIn (לא חובה)', 'linkedin', s.linkedin, '', { dir: 'ltr' }) + '</div>' +
      '<div class="cvb-row" style="margin-top:10px"><label class="cvb-chip" style="cursor:pointer">📷 ' + (s.photo ? 'החלף תמונה' : 'הוסף תמונה (לא חובה)') +
      '<input type="file" id="cvbPhoto" accept="image/*" hidden></label>' +
      (s.photo ? '<button type="button" class="cvb-chip" data-act="photoDel">הסר תמונה</button>' : '') + '</div>');
    h += sec('✍️ פרופיל קצר', '2–3 משפטים: מי אתה, מה החוזקות שלך ומה אתה מחפש.',
      fld('', 'summary', s.summary, '', { area: true, rows: 4, full: true }));
    h += sec('🎖️ שירות צבאי', 'כאן מתרגמים את הצבא לשפה שמעסיקים מבינים: אחריות, צוות, לחץ, תוצאות.', expForm('mil'), 'mil', 'הוסף תפקיד');
    h += sec('💼 ניסיון תעסוקתי', 'עבודות, התנדבויות, עסק עצמאי — הכל נחשב.', expForm('exp'), 'exp', 'הוסף עבודה');
    h += sec('🎓 השכלה והכשרות', 'קורסים, פסיכומטרי, בגרות, לימודים.', s.edu.map(function (e, i) {
      var p = 'edu.' + i + '.';
      return card('edu', i, fld('קורס / תואר', p + 'title', e.title, '', { full: true }) + fld('מוסד', p + 'place', e.place, '') + fld('שנה', p + 'year', e.year, ''));
    }).join(''), 'edu', 'הוסף הכשרה');
    h += sec('⚡ כישורים', 'כל כישור בשורה נפרדת.', fld('', 'skills', s.skills, 'Excel\nניהול צוות\n...', { area: true, rows: 4, full: true }));
    h += sec('🌍 שפות', 'כל שפה בשורה נפרדת.', fld('', 'langs', s.langs, 'עברית — שפת אם', { area: true, rows: 2, full: true }));
    h += sec('⭐ המלצות', 'משפט קצר ממפקד או ממעסיק — מבדיל אותך מכל השאר.', (s.recs || []).map(function (e, i) {
      var p = 'recs.' + i + '.';
      return card('recs', i, fld('שם הממליץ', p + 'name', e.name, '') + fld('תפקיד', p + 'role', e.role, '') + fld('טלפון של הממליץ (לא חובה)', p + 'phone', e.phone, '050-0000000', { dir: 'ltr', full: true }) + fld('ההמלצה', p + 'text', e.text, '', { area: true, rows: 3, full: true }));
    }).join(''), 'recs', 'הוסף המלצה');
    h += '<div style="height:30px"></div>';
    $('cvbForm').innerHTML = h;
  }

  function rerender() {
    var f = $('cvbForm'), top = f.scrollTop;
    renderForm(); f.scrollTop = top;
    renderPreview(); save();
  }
  function setPath(path, val) {
    var p = path.split('.'), o = state;
    for (var i = 0; i < p.length - 1; i++) o = o[p[i]];
    o[p[p.length - 1]] = val;
  }

  function onPhoto(file) {
    if (!file) return;
    var r = new FileReader();
    r.onload = function () {
      var img = new Image();
      img.onload = function () {
        var s = Math.min(img.width, img.height), c = document.createElement('canvas');
        c.width = c.height = 320;
        c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 320, 320);
        state.photo = c.toDataURL('image/jpeg', 0.88);
        rerender();
      };
      img.src = r.result;
    };
    r.readAsDataURL(file);
  }

  function pdf() {
    var root = $('cvbPrint'), old = document.title;
    root.innerHTML = cvHtml();
    document.body.classList.add('cvb-printing');
    document.title = 'קורות חיים - ' + (state.name || 'שלי');
    var done = function () { document.body.classList.remove('cvb-printing'); document.title = old; window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(function () { window.print(); }, 120);
  }

  function close() {
    $('cvb').classList.remove('open');
    document.body.style.overflow = '';
  }

  function onAct(btn) {
    var a = btn.getAttribute('data-act'), v = btn.getAttribute('data-v'), list = btn.getAttribute('data-list'), i = btn.getAttribute('data-i');
    if (a === 'tpl') { state.tpl = v; rerender(); }
    else if (a === 'color') { state.color = v; rerender(); }
    else if (a === 'add') { state[list].push({}); rerender(); }
    else if (a === 'del') { state[list].splice(+i, 1); rerender(); }
    else if (a === 'photoDel') { state.photo = ''; rerender(); }
    else if (a === 'reset') { state = blank(); rerender(); }
    else if (a === 'sample') { if (confirm('לטעון דוגמה? הפרטים שהזנת יוחלפו.')) { state = sample(); rerender(); } }
    else if (a === 'pdf') { pdf(); }
    else if (a === 'close') { close(); }
    else if (a === 'tab') { $('cvb').setAttribute('data-tab', v); fit(); }
  }

  /* ───────── shell ───────── */
  var CSS = [
    '#cvb{position:fixed;inset:0;z-index:10000;background:#E2E8F0;display:none;flex-direction:column;font-family:Heebo,Arial,sans-serif;direction:rtl;color:#0F172A}',
    '#cvb.open{display:flex}',
    '.cvb-top{display:flex;align-items:center;gap:8px;padding:10px 14px;background:#0F172A;color:#fff;flex-wrap:wrap}',
    '.cvb-top b{font-size:1rem;margin-inline-end:auto}',
    '.cvb-btn{border:none;border-radius:50px;padding:8px 16px;font-family:inherit;font-weight:700;font-size:.85rem;cursor:pointer;background:rgba(255,255,255,.14);color:#fff}',
    '.cvb-btn.pri{background:#2A7CE0}',
    '#cvbWarn{display:none;background:#FEF3C7;color:#92400E;border-radius:50px;padding:5px 12px;font-size:.75rem;font-weight:700}',
    '.cvb-tabs{display:none;background:#fff;border-bottom:1px solid #E2E8F0}',
    '.cvb-tabs button{flex:1;padding:11px;border:none;background:none;font-family:inherit;font-weight:700;font-size:.9rem;color:#64748B;cursor:pointer;border-bottom:3px solid transparent}',
    '#cvb[data-tab="edit"] .cvb-tabs [data-v="edit"],#cvb[data-tab="view"] .cvb-tabs [data-v="view"]{color:#1A56A0;border-bottom-color:#1A56A0}',
    '.cvb-body{flex:1;display:grid;grid-template-columns:minmax(340px,440px) 1fr;min-height:0}',
    '.cvb-form{overflow:auto;padding:16px;background:#fff;border-left:1px solid #E2E8F0}',
    '.cvb-prev{overflow:auto;padding:16px}',
    '#cvbFrame{margin:0 auto;position:relative;box-shadow:0 8px 30px rgba(15,23,42,.18);background:#fff}',
    '#cvbScale{position:absolute;top:0;left:0;transform-origin:0 0;width:794px}',
    '.cvb-sec{margin-bottom:18px;padding-bottom:14px;border-bottom:1px solid #EEF2F7}',
    '.cvb-sec h3{font-size:.98rem;font-weight:900;margin:0 0 4px}',
    '.cvb-hint{font-size:.76rem;color:#64748B;margin-bottom:10px;line-height:1.5}',
    '.cvb-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}',
    '.cvb-f{display:block;font-size:.74rem;font-weight:700;color:#475569}',
    '.cvb-f.full{grid-column:1/-1}',
    '.cvb-f input,.cvb-f textarea{width:100%;box-sizing:border-box;margin-top:4px;padding:9px 11px;border:1.5px solid #CBD5E1;border-radius:10px;font-family:inherit;font-size:.9rem;text-align:right;color:#0F172A;background:#fff;resize:vertical}',
    '.cvb-f input:focus,.cvb-f textarea:focus{outline:none;border-color:#1A56A0}',
    '.cvb-card{position:relative;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;padding:12px;margin-bottom:10px}',
    '.cvb-del{position:absolute;top:-8px;left:-8px;width:24px;height:24px;border-radius:50%;border:none;background:#FEE2E2;color:#DC2626;cursor:pointer;font-size:.75rem;z-index:1}',
    '.cvb-add{border:1.5px dashed #1A56A0;background:none;color:#1A56A0;border-radius:10px;padding:8px 14px;font-family:inherit;font-weight:700;font-size:.82rem;cursor:pointer;width:100%}',
    '.cvb-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}',
    '.cvb-chip{border:1.5px solid #CBD5E1;background:#fff;border-radius:50px;padding:7px 14px;font-family:inherit;font-weight:700;font-size:.8rem;color:#334155;cursor:pointer}',
    '.cvb-chip.on{background:#1A56A0;color:#fff;border-color:#1A56A0}',
    '.cvb-sw{width:28px;height:28px;border-radius:50%;border:3px solid #fff;box-shadow:0 0 0 1.5px #CBD5E1;cursor:pointer}',
    '.cvb-sw.on{box-shadow:0 0 0 2.5px #0F172A}',
    '.cvb-banner{background:#EFF6FF;border:1px solid #BFDBFE;border-radius:12px;padding:10px 12px;font-size:.82rem;margin-bottom:12px;line-height:1.6}',
    '.cvb-banner button{background:none;border:none;color:#1A56A0;font-weight:800;text-decoration:underline;cursor:pointer;font-family:inherit;font-size:inherit;padding:0}',
    '.cvb-tips{background:#F0FDF4;border:1px solid #BBF7D0;border-radius:12px;padding:10px 12px;font-size:.78rem;margin-bottom:14px;line-height:1.7}',
    '@media(max-width:860px){.cvb-body{grid-template-columns:1fr}.cvb-tabs{display:flex}#cvb[data-tab="edit"] .cvb-prev{display:none}#cvb[data-tab="view"] .cvb-form{display:none}.cvb-f input,.cvb-f textarea{font-size:16px}}',
    '.cvp{width:794px;min-height:1120px;box-sizing:border-box;background:#fff;color:#1e293b;font-family:Heebo,Arial,sans-serif;direction:rtl;font-size:13px;line-height:1.55;text-align:right}',
    '.cvp *{box-sizing:border-box}',
    '.cvp.mod{display:grid;grid-template-columns:250px 1fr;align-items:stretch;background:linear-gradient(to left,var(--ac) 250px,#fff 250px)}',
    '.cvp aside{color:#fff;padding:34px 22px}',
    '.cvp .main{padding:38px 34px 34px}',
    '.cvp .ph{width:130px;height:130px;border-radius:50%;object-fit:cover;display:block}',
    '.cvp aside .ph{margin:0 auto 22px;border:4px solid rgba(255,255,255,.35)}',
    '.cvp aside h4{font-size:12px;font-weight:800;letter-spacing:.06em;margin:20px 0 8px;padding-bottom:5px;border-bottom:1px solid rgba(255,255,255,.4)}',
    '.cvp aside .it{font-size:12.5px;margin:5px 0;word-break:break-word}',
    '.cvp h1{font-size:30px;font-weight:900;margin:0;line-height:1.15;color:#0f172a}',
    '.cvp .role{color:var(--ac);font-weight:700;font-size:15px;margin:4px 0 0}',
    '.cvp .sec{margin-top:20px}',
    '.cvp .sec h2{font-size:13px;font-weight:900;color:var(--ac);letter-spacing:.05em;margin:0 0 8px;padding-bottom:4px;border-bottom:2px solid var(--ac)}',
    '.cvp .en{margin-bottom:11px;break-inside:avoid}',
    '.cvp .en .t{display:flex;justify-content:space-between;gap:10px;font-weight:800;font-size:13.5px}',
    '.cvp .en .d{font-weight:600;color:#64748b;font-size:12px;white-space:nowrap}',
    '.cvp .p{color:#475569;font-size:12.5px}',
    '.cvp ul{margin:4px 0 0;padding:0 16px 0 0}',
    '.cvp li{margin:2px 0}',
    '.cvp .rec{background:#f8fafc;border-right:3px solid var(--ac);padding:8px 12px;margin-bottom:8px;border-radius:4px;break-inside:avoid}',
    '.cvp.cls{padding:36px 44px}',
    '.cvp.cls .hd{display:flex;align-items:center;gap:18px;border-bottom:3px solid var(--ac);padding-bottom:14px}',
    '.cvp.cls .ph{width:96px;height:96px;flex-shrink:0}',
    '.cvp.cls .contact{display:flex;flex-wrap:wrap;gap:2px 16px;color:#475569;font-size:12.5px;margin-top:6px}',
    '.cvp .two{display:grid;grid-template-columns:1fr 1fr;gap:0 28px}',
    '#cvbPrint{display:none}',
    '@media print{body.cvb-printing>*:not(#cvbPrint){display:none!important}body.cvb-printing #cvbPrint{display:block!important}',
    'html,body.cvb-printing{margin:0!important;padding:0!important;width:100%!important;min-width:0!important}#cvbPrint{width:100%}#cvbPrint .cvp{width:100%;max-width:210mm;min-height:296mm;margin:0 auto;overflow-wrap:anywhere}#cvbPrint .cvp.mod{grid-template-columns:250px minmax(0,1fr)}#cvbPrint,#cvbPrint *{-webkit-print-color-adjust:exact;print-color-adjust:exact}@page{size:A4;margin:0}}'
  ].join('\n');

  function build() {
    if (built) return;
    built = true;
    var st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);

    var wrap = document.createElement('div');
    wrap.id = 'cvb';
    wrap.setAttribute('data-tab', 'edit');
    wrap.innerHTML =
      '<div class="cvb-top"><b>📄 מחולל קורות חיים — חינם</b><span id="cvbWarn">⚠️ יותר מעמוד אחד — מומלץ לקצר</span>' +
      '<button type="button" class="cvb-btn" data-act="sample">טען דוגמה</button>' +
      '<button type="button" class="cvb-btn pri" data-act="pdf">⬇️ הורד PDF</button>' +
      '<button type="button" class="cvb-btn" data-act="close" aria-label="סגור">✕</button></div>' +
      '<div class="cvb-tabs"><button type="button" data-act="tab" data-v="edit">✏️ עריכה</button><button type="button" data-act="tab" data-v="view">👁️ תצוגה</button></div>' +
      '<div class="cvb-body"><div class="cvb-form" id="cvbForm"></div><div class="cvb-prev" id="cvbPrev"><div id="cvbFrame"><div id="cvbScale"></div></div>' +
      '<div style="text-align:center;font-size:.75rem;color:#64748B;margin-top:12px">בחלון ההדפסה בחר "שמור כ-PDF". הפרטים נשמרים רק במכשיר שלך.</div></div></div>';
    document.body.appendChild(wrap);

    var pr = document.createElement('div');
    pr.id = 'cvbPrint';
    document.body.appendChild(pr);

    wrap.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (b) onAct(b);
    });
    wrap.addEventListener('input', function (e) {
      var k = e.target.getAttribute && e.target.getAttribute('data-k');
      if (!k) return;
      setPath(k, e.target.value);
      renderPreview(); save();
    });
    wrap.addEventListener('change', function (e) {
      if (e.target.id === 'cvbPhoto') onPhoto(e.target.files && e.target.files[0]);
    });
    window.addEventListener('resize', fit);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('cvb').classList.contains('open')) close(); });
  }

  window.openCvBuilder = function () {
    build();
    if (!state) state = load();
    $('cvb').classList.add('open');
    $('cvb').setAttribute('data-tab', 'edit');
    document.body.style.overflow = 'hidden';
    renderForm();
    renderPreview();
  };
})();
