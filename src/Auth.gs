/**
 * Cairokka - الدخول والصلاحيات
 * كلمات المرور لا تُحفظ كما هي، بل بصمة مشفرة لها، ويتم التحقق داخل الخادم.
 */

var ROLES = { manager: 'المدير', admin: 'المسؤول الإداري', staff: 'موظف الجرد', cashier: 'الكاشير' };
var SESSION_SECONDS = 21600; // ٦ ساعات من آخر استخدام
var MAX_FAILS = 10;          // ثم إيقاف الدخول ربع ساعة
var MIN_PASSWORD = 8;

function hash_(password, salt, iterations) {
  var value = salt + '|' + password;
  for (var i = 0; i < (iterations || 200); i++) {
    value = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value + salt, Utilities.Charset.UTF_8));
  }
  return value;
}

/** كلمات مرور ثابتة في ملف config.js (تُكتب بالأمر set_passwords.py) ولا تتغير من المتصفح */
function fixedAuth_() {
  return isLocal_() && typeof window !== 'undefined' && window.CAIROKKA_AUTH || null;
}

function authData_() {
  if (fixedAuth_()) return fixedAuth_();
  var raw = PropertiesService.getScriptProperties().getProperty('AUTH');
  return raw ? JSON.parse(raw) : { version: 1 };
}

function isConfigured_() {
  var a = authData_();
  return !!(a.manager && a.staff);
}

/** يغير كلمة مرور أو أكثر، ويلغي كل الجلسات المفتوحة */
function setPasswords_(passwords) {
  if (fixedAuth_()) throw new Error('كلمات المرور ثابتة ولا يمكن تغييرها من التطبيق');
  var a = authData_();
  var changing = Object.keys(ROLES).filter(function (r) { return passwords[r]; });
  changing.forEach(function (role) {
    var p = String(passwords[role]);
    if (p.length < MIN_PASSWORD) throw new Error('كلمة مرور ' + ROLES[role] + ' يجب ألا تقل عن ' + MIN_PASSWORD + ' خانات');
    // لكل مستخدم كلمة مرور مختلفة
    Object.keys(ROLES).forEach(function (other) {
      if (other === role) return;
      var same = passwords[other] ? String(passwords[other]) === p : !!a[other] && hash_(p, a[other].salt) === a[other].hash;
      if (same) throw new Error('يجب أن تختلف كلمة مرور ' + ROLES[role] + ' عن كلمة مرور ' + ROLES[other]);
    });
  });
  changing.forEach(function (role) {
    var salt = Utilities.getUuid();
    a[role] = { salt: salt, hash: hash_(String(passwords[role]), salt) };
  });
  a.version = (a.version || 1) + 1;
  PropertiesService.getScriptProperties().setProperty('AUTH', JSON.stringify(a));
}

function login_(role, password) {
  if (!ROLES.hasOwnProperty(role)) throw new Error('اختر نوع المستخدم');
  var cache = CacheService.getScriptCache();
  var fails = Number(cache.get('fails:' + role) || 0);
  if (fails >= MAX_FAILS) throw new Error('محاولات خاطئة كثيرة. حاول مرة أخرى بعد ربع ساعة');
  var a = authData_();
  if (!a[role]) throw new Error('لم تُضبط كلمة مرور هذا المستخدم بعد. يضبطها المدير');
  if (hash_(String(password || ''), a[role].salt, a[role].n) !== a[role].hash) {
    cache.put('fails:' + role, String(fails + 1), 900);
    throw new Error('كلمة المرور غير صحيحة');
  }
  cache.remove('fails:' + role);
  var token = Utilities.getUuid() + Utilities.getUuid();
  cache.put('session:' + token, JSON.stringify({ role: role, version: a.version }), SESSION_SECONDS);
  return { token: token, role: role };
}

/** يعيد صلاحية صاحب الرمز أو يرفض الطلب */
function session_(token) {
  var cache = CacheService.getScriptCache();
  var raw = token ? cache.get('session:' + token) : null;
  var s = raw ? JSON.parse(raw) : null;
  if (!s || s.version !== authData_().version) throw new Error('AUTH: انتهت الجلسة، سجل الدخول من جديد');
  cache.put('session:' + token, raw, SESSION_SECONDS);
  return s.role;
}
