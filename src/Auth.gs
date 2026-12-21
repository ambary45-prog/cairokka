/**
 * Cairokka - الدخول والصلاحيات
 * كلمات المرور لا تُحفظ كما هي، بل بصمة مشفرة لها، ويتم التحقق داخل الخادم.
 */

var ROLES = { manager: 'المدير', staff: 'موظف الجرد' };
var SESSION_SECONDS = 21600; // ٦ ساعات من آخر استخدام
var MAX_FAILS = 10;          // ثم إيقاف الدخول ربع ساعة
var MIN_PASSWORD = 8;

function hash_(password, salt) {
  var value = salt + '|' + password;
  for (var i = 0; i < 200; i++) {
    value = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value + salt, Utilities.Charset.UTF_8));
  }
  return value;
}

function authData_() {
  var raw = PropertiesService.getScriptProperties().getProperty('AUTH');
  return raw ? JSON.parse(raw) : { version: 1 };
}

function isConfigured_() {
  var a = authData_();
  return !!(a.manager && a.staff);
}

/** يغير كلمة مرور أو الاثنتين، ويلغي كل الجلسات المفتوحة */
function setPasswords_(passwords) {
  var a = authData_();
  Object.keys(ROLES).forEach(function (role) {
    var p = passwords[role];
    if (!p) return;
    if (String(p).length < MIN_PASSWORD) throw new Error('كلمة مرور ' + ROLES[role] + ' يجب ألا تقل عن ' + MIN_PASSWORD + ' خانات');
    var salt = Utilities.getUuid();
    a[role] = { salt: salt, hash: hash_(String(p), salt) };
  });
  if (passwords.manager && passwords.staff && passwords.manager === passwords.staff) throw new Error('يجب أن تختلف كلمة مرور المدير عن كلمة مرور الموظف');
  if (a.manager && a.staff) {
    Object.keys(ROLES).forEach(function (role) {
      var other = role === 'manager' ? 'staff' : 'manager';
      if (passwords[role] && !passwords[other] && hash_(String(passwords[role]), a[other].salt) === a[other].hash) {
        throw new Error('يجب أن تختلف كلمة مرور المدير عن كلمة مرور الموظف');
      }
    });
  }
  a.version = (a.version || 1) + 1;
  PropertiesService.getScriptProperties().setProperty('AUTH', JSON.stringify(a));
}

function login_(role, password) {
  if (!ROLES.hasOwnProperty(role)) throw new Error('اختر نوع المستخدم');
  var cache = CacheService.getScriptCache();
  var fails = Number(cache.get('fails:' + role) || 0);
  if (fails >= MAX_FAILS) throw new Error('محاولات خاطئة كثيرة. حاول مرة أخرى بعد ربع ساعة');
  var a = authData_();
  if (!a[role] || hash_(String(password || ''), a[role].salt) !== a[role].hash) {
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
