/**
 * "המעקבים שלי": הרשמה, שאלונים, חיבורים, מעקבים ומסך ניהול.
 * כניסת מנהל: מייל + סיסמה (Script Properties: ADMIN_EMAIL, ADMIN_PASSWORD) + קוד שנשלח ל-OWNER_EMAIL.
 */
var T_DATA = '_נתוני מערכת';
var T_TYPES = { weekly: 'שבועי', monthly: 'חודשי', quarterly: 'רבעוני' };
var T_SESSION = 21600; // 6 שעות
// קוד פתיחת "התוכנית שלי". לא נשמר בקוד (המאגר ציבורי): הגדרות הפרויקט > מאפייני סקריפט > PLAN_CODE
var T_PLAN_CODE = PropertiesService.getScriptProperties().getProperty('PLAN_CODE') || '';

function trkBody_(e) {
  if (!e || !e.postData) return null;
  try {
    var b = JSON.parse(e.postData.contents);
    return b && typeof b.trk === 'string' ? b : null;
  } catch (err) { return null; }
}

function trk_(b) {
  // קריאה בלבד לא צריכה נעילה, כך שבקשה תקועה לא עוצרת כניסה וטעינה
  var lock = b.trk === 'state' ? null : LockService.getScriptLock();
  if (lock && !lock.tryLock(20000)) return { ok: false, busy: true, error: 'השרת עמוס כרגע, מנסים שוב' };
  var mails = [], out;
  try {
    out = tRoute_(b, mails);
    SpreadsheetApp.flush();
  } catch (err) {
    if (!err.user) Logger.log(err.stack || err);
    out = { ok: false, error: err.user ? err.message : 'שגיאה במערכת, נסה שוב' };
  } finally {
    if (lock) lock.releaseLock();
  }
  mails.forEach(function (m) { try { MailApp.sendEmail(rtlMail_(m)); } catch (err) { Logger.log(err); if (m.must) out = { ok: false, error: 'המייל לא נשלח. העתק את התשובות ונסה שוב.' }; } });
  return out;
}

function tRoute_(b, mails) {
  var a = b.trk;
  if (a === 'register') return tRegister_(b);
  if (a === 'login') return tLogin_(b);
  if (a === 'adminLogin') return tAdminLogin_(b, mails);
  if (a === 'adminCode') return tAdminCode_(b);
  if (a === 'forgot') return tForgot_(b, mails);
  if (a === 'reset') return tReset_(b);

  var who = b.token && tWho_(String(b.token));
  if (!who) tFail_('session');
  var db = tLoad_(), admin = who === 'admin', me = admin ? null : tFind_(db.users, who);
  if (!admin && !me) tFail_('session');
  if (a === 'logout') {
    tForget_(String(b.token));
    return { ok: true };
  }

  if (a === 'savePlan') tSavePlan_(db, admin ? tFind_(db.users, b.userId) : me, b.data, admin);
  else if (a === 'unlockPlan' && me) tUnlockPlan_(me, b.code);
  else if (a === 'mailPlan' && me) tMailPlan_(me, b.body, mails, b.ai === true);
  else if (a === 'saveQ') tSaveQ_(admin ? tFind_(db.users, b.userId) : me, b.q);
  else if (a === 'saveProfile' && me) tSaveProfile_(me, b);
  else if (a === 'likePerson' && me) tLike_(db, me, b);
  else if (a === 'entry' && me) tEntry_(db, me, b, mails);
  else if (a === 'rate' && me) tRate_(db, me, b);
  else if (a === 'feedback' && me) {
    if (b.type !== 'general' && !T_TYPES[b.type]) tFail_('נתון לא תקין');
    var mine = db.feedback.filter(function (f) { return f.user === me.id && f.date === tDay_(); });
    if (mine.length >= 5) tFail_('שלחת מספיק משובים להיום');
    tSave_({ kind: 'feedback', id: tId_(), user: me.id, type: b.type, rate: tNum_(b.rate, 1, 5), text: cut_(b.text, 600), date: tDay_() });
  } else if (admin) tAdmin_(db, a, b);
  else if (a !== 'state') tFail_('אין הרשאה');

  return tView_(admin ? 'admin' : who);
}

/* ───── הרשמה וכניסה ───── */
function tRegister_(b) {
  var email = tEmail_(b.email), name = cut_(b.name, 60), pass = String(b.pass || '');
  if (name.length < 2) tFail_('חסר שם מלא');
  if (pass.length < 6 || pass.length > 80) tFail_('סיסמה של 6 תווים לפחות');
  if (b.role !== 'young' && b.role !== 'mentor') tFail_('בחר תפקיד');
  if (tLoad_().users.some(function (u) { return u.email === email; })) tFail_('המייל כבר רשום. עבור להתחברות');
  if (!quota_('REGISTER', 30)) tFail_('ההרשמה עמוסה כרגע, נסה מחר');
  var salt = Utilities.getUuid();
  var u = { kind: 'user', id: tId_(), role: b.role, name: name, email: email, status: 'pending', salt: salt, pass: tHash_(pass, salt), created: tDay_() };
  tSave_(u);
  tSheets_();
  return tSession_(u.id);
}
function tLogin_(b) {
  var email = tEmail_(b.email);
  tGuard_(email);
  var u = tLoad_().users.filter(function (x) { return x.email === email; })[0];
  if (!u || !u.pass || tHash_(String(b.pass || ''), u.salt) !== u.pass) tMiss_(email);
  if (u.status === 'pending' && u.q) tFail_('ההרשמה ממתינה לאישור. נשלח לך מייל כשתאושר.');
  return tSession_(u.id);
}
function tForgot_(b, mails) {
  var email = tEmail_(b.email), cache = CacheService.getScriptCache();
  var u = tLoad_().users.filter(function (x) { return x.email === email && !x.demo; })[0];
  // אותה תשובה גם כשאין חשבון, כדי לא לחשוף מי רשום
  if (u && !cache.get('r:' + email) && quota_('RESET', 20)) {
    var code = String(parseInt(Utilities.getUuid().replace(/-/g, '').slice(0, 10), 16) % 900000 + 100000);
    cache.put('r:' + email, code, 600);
    mails.push({ to: email, name: 'ההזדמנות שלי', subject: 'קוד לאיפוס סיסמה', body: 'הקוד שלך: ' + code + '\nתקף ל-10 דקות. אם לא ביקשת, אפשר להתעלם.' });
  }
  return { ok: true };
}
function tReset_(b) {
  var email = tEmail_(b.email), pass = String(b.pass || ''), cache = CacheService.getScriptCache();
  tGuard_('reset:' + email);
  if (pass.length < 6 || pass.length > 80) tFail_('סיסמה של 6 תווים לפחות');
  if (!cache.get('r:' + email) || cache.get('r:' + email) !== String(b.code || '').trim()) tMiss_('reset:' + email);
  var u = tLoad_().users.filter(function (x) { return x.email === email; })[0];
  u.salt = Utilities.getUuid();
  u.pass = tHash_(pass, u.salt);
  tSave_(u);
  cache.remove('r:' + email);
  tForgetAll_(u.id);
  return tSession_(u.id);
}
function tAdminLogin_(b, mails) {
  var props = PropertiesService.getScriptProperties();
  var email = String(props.getProperty('ADMIN_EMAIL') || '').trim().toLowerCase();
  var pass = String(props.getProperty('ADMIN_PASSWORD') || '');
  if (!email || !pass) tFail_('כניסת המנהל עוד לא הוגדרה');
  tGuard_('admin');
  var digits = function (v) { return /^[\d\s-]+$/.test(v) ? v.replace(/[\s-]/g, '') : v; };
  if (tEmail_(b.email) !== email || digits(String(b.pass || '')) !== digits(pass)) tMiss_('admin');
  if (!quota_('ADMINCODE', 15)) tFail_('נשלחו יותר מדי קודים היום');
  var code = String(parseInt(Utilities.getUuid().replace(/-/g, '').slice(0, 10), 16) % 900000 + 100000);
  var ticket = Utilities.getUuid();
  CacheService.getScriptCache().put('c:' + ticket, code, 600);
  mails.push({ to: props.getProperty('OWNER_EMAIL'), subject: 'קוד כניסת מנהל: ' + code, body: 'הקוד תקף ל-10 דקות. אם לא ביקשת אותו, החלף את סיסמת המנהל.' });
  return { ok: true, ticket: ticket };
}
function tAdminCode_(b) {
  tGuard_('admincode');
  var cache = CacheService.getScriptCache(), key = 'c:' + String(b.ticket || '');
  if (cache.get(key) === null || cache.get(key) !== String(b.code || '').trim()) tMiss_('admincode');
  cache.remove(key);
  return tSession_('admin');
}
/* מנהל: 6 שעות בלבד. משתמש: נשאר מחובר 30 יום מהכניסה האחרונה, או עד שמתנתק */
var T_STAY = 30 * 864e5;
function tKey_(token) { return 's:' + tHash_(token, 'session'); }
function tKeep_(token, who) {
  if (who === 'admin') return CacheService.getScriptCache().put(tKey_(token), who, T_SESSION);
  var props = PropertiesService.getScriptProperties(), all = props.getProperties();
  Object.keys(all).forEach(function (k) { if (k.indexOf('s:') === 0 && Number(all[k].split('|')[1]) < Date.now()) props.deleteProperty(k); });
  props.setProperty(tKey_(token), who + '|' + (Date.now() + T_STAY));
}
function tWho_(token) {
  var key = tKey_(token), admin = CacheService.getScriptCache().get(key);
  if (admin) return admin;
  var props = PropertiesService.getScriptProperties(), saved = String(props.getProperty(key) || '').split('|'), left = Number(saved[1]) - Date.now();
  if (!(left > 0)) return '';
  if (left < T_STAY - 864e5) props.setProperty(key, saved[0] + '|' + (Date.now() + T_STAY));
  return saved[0];
}
function tForget_(token) { CacheService.getScriptCache().remove(tKey_(token)); PropertiesService.getScriptProperties().deleteProperty(tKey_(token)); }
/* החלפת סיסמה מנתקת את כל המכשירים */
function tForgetAll_(id) {
  var props = PropertiesService.getScriptProperties(), all = props.getProperties();
  Object.keys(all).forEach(function (k) { if (k.indexOf('s:') === 0 && all[k].split('|')[0] === id) props.deleteProperty(k); });
}
function tSession_(who) {
  var token = Utilities.getUuid() + Utilities.getUuid();
  tKeep_(token, who);
  var out = tView_(who);
  out.token = token;
  return out;
}
function tGuard_(key) {
  if (Number(CacheService.getScriptCache().get('f:' + key) || 0) >= 5) tFail_('יותר מדי ניסיונות. נסה שוב בעוד 15 דקות');
}
function tMiss_(key) {
  var cache = CacheService.getScriptCache();
  cache.put('f:' + key, String(Number(cache.get('f:' + key) || 0) + 1), 900);
  tFail_('הפרטים לא נכונים');
}
function tHash_(value, salt) {
  var props = PropertiesService.getScriptProperties(), pepper = props.getProperty('PEPPER');
  if (!pepper) props.setProperty('PEPPER', pepper = Utilities.getUuid() + Utilities.getUuid());
  return Utilities.base64Encode(Utilities.computeHmacSha256Signature(salt + '|' + value, pepper));
}

/* ───── פעולות משתמש ───── */
function tSaveQ_(u, q) {
  if (!u || !q || typeof q !== 'object') tFail_('נתון לא תקין');
  var clean = {};
  Object.keys(q).slice(0, 30).forEach(function (k) {
    if (!/^[A-Za-z_]{2,30}$/.test(k)) return;
    clean[k] = Array.isArray(q[k]) ? q[k].slice(0, 15).map(function (x) { return cut_(x, 40); }) : cut_(q[k], 800);
  });
  ['buddyFields', 'mentorFields'].forEach(function (k) { if (u.role === 'young' && !Array.isArray(clean[k])) clean[k] = []; });
  if (u.role === 'mentor' && !Array.isArray(clean.fields)) clean.fields = [];
  if (!(Number(clean.age) >= 18)) tFail_('ההרשמה מגיל 18');
  u.q = clean;
  tSave_(u);
  tSheets_();
}
function tSavePlan_(db, u, data, admin) {
  if (!u || u.role !== 'young' || u.status !== 'active' || !u.premium || !data || typeof data !== 'object') tFail_('אין הרשאה');
  var old = db.plans.filter(function (p) { return p.user === u.id; })[0];
  var kept = old ? JSON.parse(JSON.stringify(old.data)) : {};
  var text = function (x) { return cut_(x, 1500); };
  Object.keys(data).slice(0, 250).forEach(function (k) {
    if (!/^[A-Za-z_]{2,30}$/.test(k) || (admin && k.indexOf('p_') === 0)) return;
    var v = data[k];
    if (k === 'wheel_log') kept[k] = [].concat(v).slice(-12).map(function (w) {
      var scores = {};
      Object.keys((w && w.scores) || {}).slice(0, 10).forEach(function (a) { scores[cut_(a, 30)] = tNum_(w.scores[a], 0, 10); });
      return { date: cut_(w && w.date, 10), scores: scores };
    });
    else if (/_tasks$/.test(k)) kept[k] = [].concat(v).slice(0, 30).map(function (r) { return { text: cut_(r && r.text, 200), date: cut_(r && r.date, 10), done: !!(r && r.done) }; });
    else kept[k] = Array.isArray(v) ? v.slice(0, 40).map(text) : text(v);
  });
  if (JSON.stringify(kept).length > 45000) tFail_('התוכנית ארוכה מדי, קצר חלק מהטקסטים');
  tSave_({ kind: 'plan', id: u.id, user: u.id, data: kept, updated: tDay_() });
}
function tUnlockPlan_(me, code) {
  if (me.role !== 'young' || me.status !== 'active') tFail_('אפשר אחרי אישור ההרשמה');
  var cache = CacheService.getScriptCache(), key = 'p:' + me.id, tries = Number(cache.get(key)) || 0;
  if (tries >= 5) tFail_('יותר מדי ניסיונות, נסה שוב בעוד רבע שעה');
  if (!T_PLAN_CODE || String(code || '').trim() !== T_PLAN_CODE) { cache.put(key, String(tries + 1), 900); tFail_('קוד שגוי'); }
  me.premium = true;
  tSave_(me);
}
function tSaveProfile_(me, b) {
  var photo = String(b.photo || '');
  if (photo && (photo.length > 20000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(photo))) tFail_('התמונה לא תקינה');
  var likes = (me.profile && me.profile.likes) || [];
  me.profile = { photo: photo, bio: cut_(b.bio, 500), meet: b.meet === true, likes: likes };
  if (me.role === 'young' && me.q && ['בן', 'בת', 'גם וגם'].indexOf(b.gender) > -1) me.q.buddyGender = b.gender;
  tSave_(me);
}
/* הצעות לחבר מחויבות: רק צעירים מאושרים, מגיל 18, ששניהם סימנו שהם מעוניינים. כולל טלפון (לפי ההסכמה בסימון), בלי מייל */
function tOpen_(u) {
  return !!(u && u.role === 'young' && u.status === 'active' && !u.demo && u.profile && u.profile.meet && u.q && Number(u.q.age) >= 18);
}
function tFits_(pref, gender) { return !pref || pref === 'גם וגם' || (pref === 'בן') === (gender === 'זכר'); }
function tScore_(a, b) {
  if (!tFits_(a.buddyGender, b.gender) || !tFits_(b.buddyGender, a.gender)) return null;
  var list = function (v) { return [].concat(v || []); }, pts = 20, why = [];
  var theirs = list(b.buddyFields), text = String(b.fields || '');
  var common = list(a.buddyFields).filter(function (x) { return x !== 'בתחום שלי' && (theirs.indexOf(x) > -1 || text.indexOf(x) > -1); });
  if (common.length) { pts += 40; why.push('תחום משותף: ' + common.join(', ')); }
  if (a.area && String(a.area).trim() === String(b.area || '').trim()) { pts += 20; why.push('אותו אזור'); }
  if (Math.abs(Number(a.age) - Number(b.age)) <= 3) { pts += 10; why.push('גיל קרוב'); }
  if (a.format === b.format || a.format === 'גם וגם' || b.format === 'גם וגם') { pts += 10; why.push('אופן מפגש'); }
  return { pts: pts, why: why.join(' · ') };
}
function tSuggest_(users, me) {
  if (!tOpen_(me)) return [];
  return users.filter(function (u) { return u.id !== me.id && tOpen_(u); }).map(function (u) {
    var s = tScore_(me.q, u.q);
    return s && { id: u.id, name: String(u.name).split(' ')[0], phone: u.q.phone || '', photo: u.profile.photo, bio: u.profile.bio, pts: s.pts, why: s.why, liked: (me.profile.likes || []).indexOf(u.id) > -1 };
  }).filter(Boolean).sort(function (x, y) { return y.pts - x.pts; }).slice(0, 5);
}
/* אנשים שדומים לי: מאותו מאגר שסימנו, בלי סינון מין, ובלי מי שכבר בהצעות */
function tSimilar_(users, me, skip) {
  if (!tOpen_(me)) return [];
  var list = function (v) { return [].concat(v || []); };
  return users.filter(function (u) { return u.id !== me.id && tOpen_(u) && skip.indexOf(u.id) < 0 && tFits_(me.q.buddyGender, u.q.gender) && tFits_(u.q.buddyGender, me.q.gender); }).map(function (u) {
    var a = me.q, b = u.q, n = 0, why = [], theirs = list(b.fields);
    var common = list(a.fields).filter(function (x) { return theirs.indexOf(x) > -1; });
    if (common.length) { n += 3; why.push('תחום משותף: ' + common.join(', ')); }
    if (a.area && String(a.area).trim() === String(b.area || '').trim()) { n += 2; why.push('אותו אזור'); }
    if (Math.abs(Number(a.age) - Number(b.age)) <= 3) { n += 1; why.push('גיל קרוב'); }
    return { n: n, id: u.id, name: String(u.name).split(' ')[0], phone: b.phone || '', photo: u.profile.photo, bio: u.profile.bio, why: why.join(' · ') || 'מהקהילה' };
  }).sort(function (x, y) { return y.n - x.n; }).slice(0, 8);
}
/* מאגר להתייעצות: רק מי שסימן בשאלון שמסכים, ורק למי שיש לו את התוכנית */
function tAdvisors_(users, me) {
  if (!me || me.status !== 'active' || !me.premium) return [];
  return users.filter(function (u) { return u.id !== me.id && u.status === 'active' && !u.demo && u.q && u.q.help === 'כן' && Number(u.q.age) >= 18; }).map(function (u) {
    var q = u.q, topics = [].concat(q.helpTopics || []).concat(q.helpTopics_other || []).filter(Boolean);
    var info = [u.role === 'mentor' ? 'מנטור' : q.education, q.study, u.role === 'mentor' ? '' : q.fields].filter(Boolean).join(' · ');
    return { name: String(u.name).split(' ')[0], phone: q.phone || '', topics: topics, info: info };
  }).slice(0, 100);
}
function tLike_(db, me, b) {
  var other = tFind_(db.users, b.id);
  if (!tOpen_(me) || !tOpen_(other) || other.id === me.id) tFail_('אין הרשאה');
  var likes = (me.profile.likes || []).filter(function (id) { return id !== other.id; });
  if (b.on === true) likes.push(other.id);
  me.profile.likes = likes.slice(-20);
  tSave_(me);
}
function tMailPlan_(me, body, mails, ai) {
  if (!me.premium) tFail_('התוכנית נעולה');
  if (me.status !== 'active' || me.demo) tFail_('אפשר לשלוח אחרי אישור ההרשמה');
  if (!quota_('PLANMAIL_' + me.id, 5)) tFail_('אפשר לשלוח עד 5 פעמים ביום');
  if (!quota_('TRACKMAIL', 70)) tFail_('לא הצלחנו לשלוח היום, נסה מחר');
  mails.push({ must: true, to: me.email, name: 'ההזדמנות שלי', subject: ai ? 'הסוכן האישי שלי: הוראות ופרומפט ל-AI' : 'התוכנית שלי', body: cut_(body, 60000) });
}
function tEntry_(db, me, b, mails) {
  if (me.role !== 'young' || !T_TYPES[b.type]) tFail_('אין הרשאה');
  var d = b.data || {}, data = { scores: {} };
  ['feel', 'did', 'next', 'measure'].forEach(function (k) {
    data[k] = cut_(d[k], 1200);
    if (!data[k]) tFail_('יש למלא את כל השאלות');
  });
  Object.keys(d.scores || {}).slice(0, 10).forEach(function (k) { data.scores[cut_(k, 30)] = tNum_(d.scores[k], 1, 10); });
  var kept = { together: d.together === true };
  if (d.withWhom) kept.withWhom = { name: cut_(d.withWhom.name, 60), email: cut_(d.withWhom.email, 100) };
  if (me.status !== 'active') tFail_('אפשר לשלוח אחרי אישור ההרשמה');
  if (!me.demo && !quota_('TRACKMAIL', 70)) tFail_('לא הצלחנו לשלוח היום. העתק את התשובות ונסה מחר.');
  var day = tDay_();
  tSave_({ kind: 'entry', id: me.id + '|' + b.type + '|' + day, user: me.id, type: b.type, date: day, data: kept });
  if (kept.together && b.type !== 'weekly') {
    var want = b.type === 'monthly' ? 'buddy' : 'mentor';
    db.matches.forEach(function (m) {
      if (m.ended || m.type !== want || (m.a !== me.id && m.b !== me.id)) return;
      m.meetings = m.meetings || [];
      if (m.meetings.indexOf(day) < 0) { m.meetings.push(day); tSave_(m); }
    });
  }
  // מייל רק למשתמש שאושר, לכתובת שלו בלבד
  if (me.demo) return;
  var days = { weekly: 7, monthly: 30, quarterly: 90 }[b.type];
  var next = Utilities.formatDate(new Date(Date.now() + days * 864e5), TZ, 'yyyyMMdd');
  var lines = ['איך הרגשתי: ' + data.feel, 'במה התמקדתי: ' + data.did, 'במה אתמקד: ' + data.next, 'איך אמדוד: ' + data.measure];
  var scores = Object.keys(data.scores).map(function (k) { return k + ': ' + data.scores[k] + '/10'; });
  if (scores.length) lines.push(scores.join('\n'));
  var when = { weekly: 'השבועי של שבוע הבא', monthly: 'החודשי של החודש הבא', quarterly: 'הרבעוני של הרבעון הבא' }[b.type];
  var link = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent('סיכום ' + T_TYPES[b.type]) + '&dates=' + next + 'T180000/' + next + 'T183000&ctz=' + TZ;
  var ask = 'לקביעת תאריך ושעה לסיכום ' + when;
  var text = lines.join('\n\n');
  mails.push({ must: true, to: me.email, name: 'ההזדמנות שלי', subject: 'המעקב ה' + T_TYPES[b.type] + ' שלך', body: text + '\n\n' + ask + ':\n' + link,
    htmlBody: rtlHtml_(text, '<p><b>' + ask + '</b><br><a href="' + link.replace(/&/g, '&amp;') + '">לחצו כאן לקביעה ביומן גוגל</a></p>') });
}
/* כל המיילים נשלחים מימין לשמאל, עם שמירה על ירידות שורה */
function rtlHtml_(text, extra) {
  var safe = String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
    .replace(/https?:\/\/[^\s]+/g, function (u) { return '<a dir="ltr" href="' + u + '">' + u + '</a>'; })
    .replace(/\n/g, '<br>');
  return '<div dir="rtl" style="direction:rtl;text-align:right;font-family:Arial,sans-serif;font-size:15px;line-height:1.7">' + safe + (extra || '') + '</div>';
}
function rtlMail_(m) {
  if (!m.htmlBody) m.htmlBody = rtlHtml_(m.body);
  return m;
}
function tRate_(db, me, b) {
  var m = tFind_(db.matches, b.matchId);
  if (!m || (m.a !== me.id && m.b !== me.id) || (m.meetings || []).indexOf(b.date) < 0) tFail_('אין פגישה לדרג');
  if (m.feedback.some(function (f) { return f.by === me.id && f.date === b.date; })) tFail_('כבר דירגת את הפגישה');
  m.feedback.push({ by: me.id, date: b.date, rate: tNum_(b.rate, 1, 10), again: b.again === 'ממשיכים' ? 'ממשיכים' : 'רוצה להחליף' });
  tSave_(m);
  tSheets_();
}

/* ───── ניהול ───── */
function tAdmin_(db, a, b) {
  if (a === 'state') return;
  if (a === 'setPremium') {
    var p = tFind_(db.users, b.id);
    if (!p || p.role !== 'young' || p.status !== 'active') tFail_('אפשר לפתוח תוכנית רק לצעיר מאושר');
    p.premium = b.premium === true;
    tSave_(p);
  } else if (a === 'approve') {
    var u = tFind_(db.users, b.id);
    if (!u || u.status === 'active') return;
    u.status = 'active';
    u.premium = u.role === 'young' && b.premium === true;
    tSave_(u);
    if (!u.demo && quota_('TRACKMAIL', 40)) MailApp.sendEmail(rtlMail_({ to: u.email, name: 'ההזדמנות שלי', subject: 'ההרשמה שלך אושרה 🎉', body: 'אפשר להתחבר: https://hahizdamnut-shelly.com/tracking.html\nאחרי ההתחברות נפתחים כל השלבים הנעולים במדריך.' }));
    if (u.role === 'young' && !u.demo) add_('members', [now_(), u.name, (u.q && u.q.phone) || '', u.email, 'פעיל']);
  } else if (a === 'connect') {
    var young = tFind_(db.users, b.a), other = tFind_(db.users, b.b);
    if (!young || !other || young === other || (b.type !== 'buddy' && b.type !== 'mentor') || young.role !== 'young' || other.role !== (b.type === 'buddy' ? 'young' : 'mentor')) tFail_('חיבור לא תקין');
    db.matches.forEach(function (m) {
      var busy = m.a === young.id || m.b === young.id || (b.type === 'buddy' && (m.a === other.id || m.b === other.id));
      if (!m.ended && m.type === b.type && busy) { m.ended = tDay_(); tSave_(m); }
    });
    tSave_({ kind: 'match', id: tId_(), type: b.type, a: young.id, b: other.id, since: tDay_(), feedback: [], demo: young.demo && other.demo });
  } else if (a === 'disconnect') {
    var match = tFind_(db.matches, b.matchId);
    if (!match) return;
    match.ended = tDay_();
    tSave_(match);
  } else if (a === 'message') {
    if (!tFind_(db.users, b.to) || !cut_(b.text, 600)) tFail_('ההודעה ריקה');
    tSave_({ kind: 'message', id: tId_(), to: b.to, text: cut_(b.text, 600), date: tDay_() });
  } else tFail_('פעולה לא מוכרת');
  tSheets_();
}

/* ───── מה כל אחד רואה ───── */
function tView_(who) {
  var db = tLoad_();
  // גם רשומות ישנות יוצאות בלי טקסט וציונים
  db.entries.forEach(function (e) { e.data = { together: !!(e.data && e.data.together) }; });
  var strip = function (u) { var c = JSON.parse(JSON.stringify(u)); delete c.pass; delete c.salt; delete c.kind; return c; };
  if (who === 'admin') {
    db.users = db.users.map(strip);
    // שדות p_ (מספרים כלכליים ו"מי אני") לא יוצאים למסך הניהול
    db.plans.forEach(function (p) { Object.keys(p.data).forEach(function (k) { if (k.indexOf('p_') === 0) delete p.data[k]; }); });
    return { ok: true, admin: true, db: db };
  }
  var me = tFind_(db.users, who);
  var matches = db.matches.filter(function (m) { return !m.ended && (m.a === who || m.b === who); });
  var partners = {};
  matches.forEach(function (m) { partners[m.a === who ? m.b : m.a] = true; });
  return {
    ok: true,
    meId: who,
    db: {
      suggestions: tSuggest_(db.users, me),
      advisors: tAdvisors_(db.users, me),
      similar: tSimilar_(db.users, me, tSuggest_(db.users, me).map(function (x) { return x.id; })),
      users: [strip(me)].concat(db.users.filter(function (u) { return partners[u.id]; }).map(function (u) {
        return { id: u.id, role: u.role, name: u.name, email: u.email, q: { phone: u.q && u.q.phone } };
      })),
      // הדירוג של הצד השני לא נחשף
      matches: matches.map(function (m) { var c = JSON.parse(JSON.stringify(m)); c.feedback = c.feedback.filter(function (f) { return f.by === who; }); return c; }),
      entries: db.entries.filter(function (e) { return e.user === who; }),
      messages: db.messages.filter(function (m) { return m.to === who; }),
      feedback: [],
      plans: me.premium ? db.plans.filter(function (p) { return p.user === who; }) : [],
    },
  };
}

/* ───── אחסון ───── */
function tTab_() {
  var ss = book_(), sheet = ss.getSheetByName(T_DATA);
  if (!sheet) {
    sheet = ss.insertSheet(T_DATA);
    sheet.appendRow(['סוג', 'מזהה', 'נתונים']);
    sheet.hideSheet();
  }
  return sheet;
}
function tLoad_() {
  var db = { users: [], matches: [], entries: [], messages: [], feedback: [], plans: [] };
  var list = { plan: db.plans, user: db.users, match: db.matches, entry: db.entries, message: db.messages, feedback: db.feedback };
  tTab_().getDataRange().getValues().slice(1).forEach(function (r) {
    if (list[r[0]]) list[r[0]].push(JSON.parse(r[2]));
  });
  return db;
}
function tSave_(record) {
  var sheet = tTab_(), rows = sheet.getDataRange().getValues();
  var row = [record.kind, record.id, JSON.stringify(record)];
  for (var i = 1; i < rows.length; i++) {
    if (rows[i][0] === record.kind && rows[i][1] === record.id) return sheet.getRange(i + 1, 1, 1, 3).setValues([row]);
  }
  sheet.appendRow(row);
}
/** לשוניות קריאות לבעל האתר, נבנות מחדש מהנתונים */
function tSheets_() {
  var db = tLoad_(), name = function (id) { var u = tFind_(db.users, id); return u ? u.name : ''; };
  var people = function (role) {
    return db.users.filter(function (u) { return u.role === role; }).map(function (u) {
      var q = u.q || {};
      return [u.name, u.email, q.phone || '', q.age || '', q.area || '', [].concat(q.fields || []).join(', '), u.status === 'active' ? 'מאושר' : 'ממתין לאישור'];
    });
  };
  var head = ['שם', 'מייל', 'טלפון', 'גיל', 'אזור', 'תחומים', 'סטטוס'];
  tWrite_('צעירים', head, people('young'));
  tWrite_('מנטורים', head, people('mentor'));
  tWrite_('חיבורים', ['צעיר', 'עם', 'סוג', 'מתאריך', 'דירוגים'], db.matches.filter(function (m) { return !m.ended; }).map(function (m) {
    return [name(m.a), name(m.b), m.type === 'buddy' ? 'חבר מחויבות' : 'מנטור', m.since, m.feedback.map(function (f) { return name(f.by) + ': ' + f.rate + ', ' + f.again; }).join(' · ')];
  }));
}
function tWrite_(title, head, rows) {
  var ss = book_(), sheet = ss.getSheetByName(title);
  if (!sheet) { sheet = ss.insertSheet(title); sheet.setRightToLeft(true); sheet.setFrozenRows(1); }
  sheet.clearContents();
  var all = [head].concat(rows.map(function (r) { return r.map(safe_); }));
  sheet.getRange(1, 1, all.length, head.length).setValues(all);
}

/* ───── דוגמאות ───── */
function addExamples() {
  removeExamples();
  var base = function (id, role, name, q) {
    tSave_({ kind: 'user', id: id, role: role, name: name, email: id + '@example.invalid', status: 'active', demo: true, q: q });
  };
  var young = function (id, name, gender, age, fields) {
    base(id, 'young', name, { age: age, gender: gender, phone: '0500000000', area: 'מרכז', education: 'תיכונית', about: 'דוגמה בלבד', jobs: 'מלצרות', fields: fields, goal: 'למצוא כיוון', buddyFields: ['הייטק'], buddyGender: 'גם וגם', mentorFields: ['הייטק'], mentorGender: 'גם וגם', format: 'גם וגם' });
  };
  young('ex_dana', 'דנה (לדוגמה)', 'נקבה', '23', 'שיווק ומכירות');
  young('ex_itay', 'איתי (לדוגמה)', 'זכר', '24', 'הייטק');
  base('ex_ronit', 'mentor', 'רונית – מנטורית (לדוגמה)', { age: '45', gender: 'נקבה', phone: '0500000000', area: 'מרכז', about: 'דוגמה בלבד', jobs: 'ניהול', story: 'דוגמה', fields: ['הייטק'], menteeGender: 'גם וגם', capacity: '2', format: 'גם וגם' });
  tSave_({ kind: 'match', id: 'ex_m1', type: 'mentor', a: 'ex_dana', b: 'ex_ronit', since: tDay_(), demo: true, meetings: [tDay_()], feedback: [{ by: 'ex_dana', date: tDay_(), rate: 9, again: 'ממשיכים' }] });
  tSave_({ kind: 'match', id: 'ex_m2', type: 'buddy', a: 'ex_dana', b: 'ex_itay', since: tDay_(), demo: true, feedback: [] });
  tSave_({ kind: 'entry', id: 'ex_e1', user: 'ex_dana', type: 'weekly', date: tDay_(), demo: true, data: { scores: {}, next: 'קורות חיים', measure: 'לשלוח 3' } });
  tSheets_();
}
function removeExamples() {
  var sheet = tTab_(), rows = sheet.getDataRange().getValues();
  for (var i = rows.length - 1; i >= 1; i--) {
    if (String(rows[i][1]).indexOf('ex_') === 0 || /"(user|to|a|b)":"ex_/.test(rows[i][2])) sheet.deleteRow(i + 1);
  }
  tSheets_();
}

/* ───── עזר ───── */
function tFind_(list, id) { return list.filter(function (x) { return x.id === id; })[0] || null; }
function tFail_(message) { var err = new Error(message); err.user = true; throw err; }
function tEmail_(v) {
  var email = String(v || '').trim().toLowerCase();
  if (email.length > 100 || !/^[^\s@,;<>"']+@[^\s@,;<>"']+\.[a-z]{2,}$/.test(email)) tFail_('מייל לא תקין');
  return email;
}
function tNum_(v, min, max) {
  var n = Math.round(Number(v));
  if (!(n >= min && n <= max)) tFail_('נתון לא תקין');
  return n;
}
function tId_() { return 'u' + Utilities.getUuid().replace(/-/g, '').slice(0, 16); }
function tDay_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
