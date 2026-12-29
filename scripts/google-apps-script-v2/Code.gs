/**
 * ההזדמנות שלי — קליטת לידים, מיילים אליך, וכניסה לאתר.
 * התקנה: README.md. setup יוצר גיליון חדש ומעתיק אליו את הנתונים מהישן.
 */
var OLD_SPREADSHEET_ID = 'PASTE_OLD_SPREADSHEET_ID'; // /d/המזהה/edit של הגיליון הקיים
var SPREADSHEET_NAME = 'CRM – ההזדמנות שלי';
var TZ = 'Asia/Jerusalem';
var QUESTIONNAIRE_URL = 'https://hahizdamnut-shelly.com/pre-meeting.html';
var OWNER_DAILY_LIMIT = 60;  // הגנה על מכסת המיילים; הליד נשמר גם מעבר לזה
var BOOKING_DAILY_LIMIT = 30;

var STATUSES = ['חדש', 'דיברנו', 'נקבעה שיחה', 'נסגר', 'לא רלוונטי'];
var TABS = {
  // לשוניות קיימות: לא משנים את המבנה שלהן
  crm: ['CRM', ['תאריך', 'שם', 'טלפון', 'הערות', 'ביקור אחרון', 'מורשה גישה להזדמנות', 'קוד ארגון']],
  survey: ['שאלונים', ['תאריך', 'שם', 'טלפון', 'איך הגעת', 'מה תרצה לקבל', 'דירוג תעסוקתי', 'דירוג כלכלי', 'דירוג אישי']],
  orgCodes: ['ארגונים', ['קוד ארגון', 'שם הארגון']],
  // לשוניות חדשות
  coaching: ['לידים', ['תאריך', 'שם', 'טלפון', 'מייל', 'הערות', 'מקור', 'סטטוס טיפול']],
  jobs: ['לידים – עבודות', ['תאריך', 'שם', 'טלפון', 'מייל', 'משרה', 'סטטוס טיפול']],
  calls: ['שיחות שנקבעו', ['תאריך', 'שם', 'מייל', 'מועד', 'סטטוס טיפול']],
  orgLeads: ['לידים – ארגונים', ['תאריך', 'איש קשר', 'טלפון', 'פרטים', 'סטטוס טיפול']],
  members: ['בליווי', ['תאריך אישור', 'שם', 'טלפון', 'מייל', 'סטטוס']], // רק מי שאישרת
};

/** מריצים פעם אחת. יוצר את הלשוניות החדשות ושומר לאן לשלוח את המיילים (החשבון שלך). */
function setup() {
  PropertiesService.getScriptProperties().setProperty('OWNER_EMAIL', Session.getEffectiveUser().getEmail());
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SHEET_ID')) {
    var old = SpreadsheetApp.openById(OLD_SPREADSHEET_ID); // נכשל כאן אם המזהה שגוי, לפני שנוצר משהו
    var ss = SpreadsheetApp.create(SPREADSHEET_NAME);
    ['crm', 'survey', 'orgCodes'].forEach(function (key) {
      var source = old.getSheetByName(TABS[key][0]);
      if (source) source.copyTo(ss).setName(TABS[key][0]);
    });
    props.setProperty('SHEET_ID', ss.getId());
  }
  [['לידים – ליווי', 'coaching'], ['שיחות התאמה', 'calls']].forEach(function (x) {
    var sheet = book_().getSheetByName(x[0]);
    if (sheet && !book_().getSheetByName(TABS[x[1]][0])) sheet.setName(TABS[x[1]][0]);
  });
  Object.keys(TABS).forEach(tab_);
  // מוחק את הלשונית הריקה שגוגל יוצר אוטומטית
  var book = book_();
  book.getSheets().forEach(function (sheet) {
    var known = Object.keys(TABS).some(function (k) { return TABS[k][0] === sheet.getName(); });
    if (!known && sheet.getLastRow() === 0) book.deleteSheet(sheet);
  });
  Logger.log('מוכן: ' + book.getUrl());
}

function book_() {
  var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id) throw new Error('צריך להריץ קודם את setup');
  return SpreadsheetApp.openById(id);
}

function doGet(e) { return handle_(e); }
function doPost(e) { return handle_(e); }

function handle_(e) {
  var out;
  var api = trkBody_(e);
  if (api) return ContentService.createTextOutput(JSON.stringify(trk_(api))).setMimeType(ContentService.MimeType.JSON);
  try {
    var booking = webhook_(e);
    var p = booking || (e && e.parameter) || {};
    if (p._hp) out = { ok: true };
    else {
      var lock = LockService.getScriptLock();
      lock.waitLock(20000);
      var mails = [];
      try {
        out = route_(p, mails);
        SpreadsheetApp.flush();
      } finally {
        lock.releaseLock();
      }
      // שולחים אחרי השמירה: כישלון במייל לא מאבד את הליד
      mails.forEach(function (m) {
        try { MailApp.sendEmail(rtlMail_(m)); } catch (err) { Logger.log(err); }
      });
    }
  } catch (err) {
    Logger.log(err && err.stack ? err.stack : err);
    out = { ok: false };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function route_(p, mails) {
  var action = String(p.action || '').toLowerCase();
  if (action === 'lookup') return lookup_(p.name, p.phone);
  if (action === 'code_lookup') return codeLookup_(p.code);
  if (action === 'visit') return visit_(p.phone);
  if (action) return { ok: false };

  var name = cut_(p.name, 80), phone = cut_(p.phone, 30), email = cut_(p.email, 100), notes = cut_(p.notes, 800);
  var type = String(p.form_type || 'lead');
  var now = now_();

  if (type === 'calendly_booking') {
    add_('calls', [now, name, email, cut_(p.event_time, 40), STATUSES[0]], true);
    questionnaireMail_(name, email, cut_(p.event_time, 40), mails);
    return { ok: true };
  }
  if (!name && !phone) return { ok: false };

  if (type === 'pre_meeting_questionnaire') {
    add_('survey', [now, name, phone, cut_(p.source, 300), cut_(p.expect, 800), cut_(p.career_score, 3), cut_(p.finance_score, 3), cut_(p.personal_score, 3)]);
    return { ok: true };
  }

  // כמו קודם: כל פנייה נכנסת ל-CRM, וממנו נבדקת הגישה לאתר
  add_('crm', [now, name, phone, notes, '', '', '']);

  if (type === 'שיתוף פעולה') {
    add_('orgLeads', [now, name, phone, notes, STATUSES[0]], true);
    ownerMail_('🏢 ארגון שלח פנייה', [['איש קשר', name], ['טלפון', phone], ['פרטים', notes]], mails);
  } else if (type === 'job_application') {
    var job = notes.replace(/^משרה:\s*/, '');
    add_('jobs', [now, name, phone, email, job, STATUSES[0]], true);
    ownerMail_('💼 מועמדות לעבודה: ' + job, [['שם', name], ['טלפון', phone], ['מייל', email], ['משרה', job]], mails);
  } else {
    var source = notes.indexOf('הצעה 1,920') === 0 ? 'ההצעה במדריך' : type === 'quick_lead' ? 'קבע פגישה' : 'טופס באתר';
    add_('coaching', [now, name, phone, email, notes, source, STATUSES[0]], true);
    ownerMail_('🤝 ליד לשיחת התאמה (' + source + ')', [['שם', name], ['טלפון', phone], ['הערות', notes]], mails);
  }
  return { ok: true };
}

/* ───── כניסה לאתר ───── */
function lookup_(name, phone) {
  var target = String(name || '').trim().toLowerCase(), num = phone_(phone);
  if (!target || num.length < 8) return { found: false, approved: false };
  var found = false, approved = false;
  rows_('crm').forEach(function (r) {
    if (String(r[1]).trim().toLowerCase() === target && phone_(r[2]) === num) {
      found = true;
      var access = String(r[5]).trim();
      if (access && access !== 'לא' && access !== 'false') approved = true;
    }
  });
  return { found: found, approved: approved };
}
function codeLookup_(code) {
  var c = String(code || '').trim();
  var row = c && rows_('orgCodes').filter(function (r) { return String(r[0]).trim() === c; })[0];
  return row ? { found: true, orgName: String(row[1]) } : { found: false };
}
function visit_(phone) {
  var num = phone_(phone);
  if (num.length < 8) return { ok: true };
  var sheet = tab_('crm');
  rows_('crm').some(function (r, i) {
    if (phone_(r[2]) !== num) return false;
    sheet.getRange(i + 2, 5).setValue(now_());
    return true;
  });
  return { ok: true };
}

/* ───── מיילים ───── */
function ownerMail_(subject, pairs, mails) {
  var to = PropertiesService.getScriptProperties().getProperty('OWNER_EMAIL');
  if (!to || !quota_('OWNER', OWNER_DAILY_LIMIT)) return;
  mails.push({
    to: to,
    name: 'האתר של ההזדמנות שלי',
    subject: subject.replace(/[\r\n]+/g, ' ').slice(0, 150),
    body: pairs.filter(function (x) { return x[1]; }).map(function (x) { return x[0] + ': ' + x[1]; }).join('\n') +
      '\n\nלגיליון: ' + book_().getUrl(),
  });
}
function questionnaireMail_(name, email, eventTime, mails) {
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,}$/i.test(email)) return;
  var cache = CacheService.getScriptCache();
  if (cache.get('q:' + email.toLowerCase()) || !quota_('BOOKING', BOOKING_DAILY_LIMIT)) return;
  cache.put('q:' + email.toLowerCase(), '1', 21600);
  var url = QUESTIONNAIRE_URL + '?email=' + encodeURIComponent(email) + (name ? '&name=' + encodeURIComponent(name) : '');
  mails.push({
    to: email,
    name: 'ההזדמנות שלי',
    subject: 'שאלון הכנה לפגישה — ההזדמנות שלי',
    body: 'היי,\n\nתודה שקבעת פגישה! לפני שניפגש, נשמח שתמלא את שאלון ההכנה (כמה דקות):\n' + url +
      (eventTime ? '\n\nמועד הפגישה: ' + eventTime : '') + '\n\nנתראה,\nההזדמנות שלי',
  });
}
function quota_(key, max) {
  var props = PropertiesService.getScriptProperties();
  var day = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  var saved = String(props.getProperty(key) || '').split('|');
  var n = saved[0] === day ? Number(saved[1]) : 0;
  if (n >= max) return false;
  props.setProperty(key, day + '|' + (n + 1));
  return true;
}
function webhook_(e) {
  if (!e || !e.postData || String(e.postData.type).indexOf('application/json') === -1) return null;
  try {
    var json = JSON.parse(e.postData.contents);
    if (json.event !== 'invitee.created') return null;
    var payload = json.payload || {}, invitee = payload.invitee || payload;
    var start = (payload.scheduled_event || {}).start_time;
    return {
      form_type: 'calendly_booking',
      name: invitee.name,
      email: invitee.email,
      event_time: start ? Utilities.formatDate(new Date(start), TZ, 'dd/MM/yyyy HH:mm') : '',
    };
  } catch (err) {
    return null;
  }
}

/* ───── גיליון ───── */
function tab_(key) {
  var ss = book_();
  var name = TABS[key][0], head = TABS[key][1];
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(head);
    sheet.setFrozenRows(1);
    sheet.setRightToLeft(true);
  }
  return sheet;
}
function rows_(key) {
  return tab_(key).getDataRange().getValues().slice(1);
}
/** טקסט שמתחיל בסימן של נוסחה לא ירוץ בגיליון */
function safe_(v) {
  v = String(v);
  return /^[=+\-@\t\r]/.test(v) ? "'" + v : v;
}
function add_(key, values, withStatus) {
  var sheet = tab_(key);
  sheet.appendRow(values.map(safe_));
  if (withStatus) {
    var rule = SpreadsheetApp.newDataValidation().requireValueInList(STATUSES, true).build();
    sheet.getRange(sheet.getLastRow(), values.length).setDataValidation(rule);
  }
}
function cut_(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }
function phone_(v) { return String(v || '').replace(/\D/g, '').replace(/^0+/, ''); }
function now_() { return Utilities.formatDate(new Date(), TZ, 'd.M.yyyy, HH:mm:ss'); }
