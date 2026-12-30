/**
 * Cairokka - Noha's Edition
 * إدارة المخزون والاستهلاك والمشتريات
 */

var TABLES = {
  sales:     { sheet: 'المبيعات',        cols: [['date', 'التاريخ', 'date'], ['item', 'الصنف', 'text'], ['qty', 'الكمية', 'num'], ['amount', 'قيمة المبيعات', 'num']] },
  items:     { sheet: 'الأصناف',         cols: [['name', 'الصنف', 'text'], ['category', 'الفئة', 'text'], ['price', 'سعر البيع', 'num']] },
  materials: { sheet: 'الخامات',         cols: [['name', 'الخامة', 'text'], ['unit', 'وحدة الاستهلاك', 'text'], ['buyUnit', 'وحدة الشراء', 'text'], ['factor', 'معامل التحويل', 'num'], ['price', 'سعر وحدة الشراء', 'num'], ['lead', 'أيام التوريد', 'num'], ['safety', 'أيام الأمان', 'num'], ['waste', 'الهالك المقبول %', 'num'], ['supplier', 'المورد', 'text']] },
  recipes:   { sheet: 'الوصفات',         cols: [['item', 'الصنف', 'text'], ['material', 'الخامة', 'text'], ['qty', 'الكمية بوحدة الاستهلاك', 'num']] },
  prices:    { sheet: 'سجل الأسعار',     cols: [['date', 'التاريخ', 'date'], ['material', 'الخامة', 'text'], ['price', 'سعر وحدة الشراء', 'num']] },
  counts:    { sheet: 'الجرد',           cols: [['date', 'التاريخ', 'date'], ['material', 'الخامة', 'text'], ['qty', 'الكمية الفعلية بوحدة الاستهلاك', 'num']] },
  purchases: { sheet: 'المشتريات',       cols: [['date', 'التاريخ', 'date'], ['material', 'الخامة', 'text'], ['qty', 'الكمية بوحدة الشراء', 'num'], ['total', 'إجمالي القيمة', 'num'], ['supplier', 'المورد', 'text'], ['invoice', 'رقم الفاتورة', 'text']] },
  floor:     { sheet: 'الطاولات',        cols: [['num', 'رقم الطاولة', 'num'], ['name', 'الاسم', 'text']] },
  orders:    { sheet: 'الطلبات المفتوحة', cols: [['id', 'المعرف', 'text'], ['table', 'الطاولة', 'num'], ['item', 'الصنف', 'text'], ['qty', 'الكمية', 'num'], ['price', 'السعر', 'num'], ['note', 'ملاحظة', 'text'], ['opened', 'وقت الفتح', 'text'], ['printed', 'طُبع', 'num'], ['sent', 'المرسل للباريستا', 'num']] },
  bills:     { sheet: 'الشيكات',         cols: [['bill', 'رقم الشيك', 'num'], ['date', 'التاريخ', 'date'], ['time', 'الوقت', 'text'], ['table', 'الطاولة', 'num'], ['tname', 'اسم الطاولة', 'text'], ['item', 'الصنف', 'text'], ['qty', 'الكمية', 'num'], ['price', 'السعر', 'num'], ['amount', 'القيمة', 'num'], ['payment', 'طريقة الدفع', 'text']] },
  closes:    { sheet: 'تقفيل الخزنة',     cols: [['num', 'رقم التقفيل', 'num'], ['date', 'التاريخ', 'date'], ['time', 'الوقت', 'text'], ['lastBill', 'آخر شيك', 'num'], ['bills', 'عدد الشيكات', 'num'], ['cash', 'مبيعات نقدية', 'num'], ['card', 'مبيعات فيزا', 'num'], ['float', 'رصيد البداية', 'num'], ['expenses', 'مصروفات من الدرج', 'num'], ['expNote', 'بيان المصروفات', 'text'], ['expected', 'المتوقع في الدرج', 'num'], ['counted', 'المعدود', 'num'], ['diff', 'الفرق', 'num'], ['handed', 'المورد للخزنة', 'num'], ['left', 'المتبقي في الدرج', 'num'], ['note', 'ملاحظات', 'text']] },
  voids:     { sheet: 'المحذوفات',       cols: [['date', 'التاريخ', 'date'], ['time', 'الوقت', 'text'], ['table', 'الطاولة', 'num'], ['item', 'الصنف', 'text'], ['qty', 'الكمية', 'num'], ['amount', 'القيمة', 'num'], ['printed', 'وقت الحذف', 'text'], ['role', 'المستخدم', 'text']] }
};

var DEFAULT_SETTINGS = { currency: 'ج.م', weekStart: 6, coverDays: 7, forecastDays: 28, defaultWaste: 3, targetCost: 30, priceStep: 5, email: '', demo: false };

/* لا تُعرض أي صفحة من هنا: الواجهة على GitHub، والطلبات تصل عبر doPost فقط */
function doGet() {
  return ContentService.createTextOutput('Cairokka API');
}

function doPost(e) {
  var out;
  try { out = { ok: true, data: handle_(JSON.parse(e.postData.contents)) }; }
  catch (err) { out = { ok: false, error: String(err && err.message || err) }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('☕ كايروكا')
    .addItem('تجهيز الشيتات', 'setup')
    .addItem('تعيين كلمة مرور المدير', 'setManagerPassword')
    .addItem('تعيين كلمة مرور المسؤول الإداري', 'setAdminPassword')
    .addItem('تعيين كلمة مرور الموظفين', 'setStaffPassword')
    .addItem('تعيين كلمة مرور الكاشير', 'setCashierPassword')
    .addToUi();
}

/* تعمل من داخل الشيت فقط (صاحب الملف) */
function setManagerPassword() { promptPassword_('manager'); }
function setAdminPassword() { promptPassword_('admin'); }
function setStaffPassword() { promptPassword_('staff'); }
function setCashierPassword() { promptPassword_('cashier'); }
function promptPassword_(role) {
  var ui = SpreadsheetApp.getUi();
  var res = ui.prompt('كلمة مرور ' + ROLES[role], '٨ خانات على الأقل', ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return;
  var p = {}; p[role] = res.getResponseText();
  try { setPasswords_(p); ui.alert('تم الحفظ'); }
  catch (err) { ui.alert(err.message); }
}

function setup() {
  Object.keys(TABLES).forEach(function (k) { sheet_(k); });
}

/* ---------- التعامل مع الشيت ---------- */

function ss_() {
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('SHEET_ID');
  if (id) return SpreadsheetApp.openById(id);
  var created = SpreadsheetApp.create('Cairokka - البيانات');
  props.setProperty('SHEET_ID', created.getId());
  return created;
}

function sheet_(key) {
  var def = TABLES[key], ss = ss_();
  var sh = ss.getSheetByName(def.sheet);
  if (!sh) {
    sh = ss.insertSheet(def.sheet);
    sh.setRightToLeft(true);
    sh.getRange(1, 1, 1, def.cols.length).setValues([def.cols.map(function (c) { return c[1]; })])
      .setFontWeight('bold').setBackground('#142a1e').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    def.cols.forEach(function (c, i) {
      // النصوص والتواريخ تُحفظ كنص حتى لا يغيرها الشيت
      if (c[2] !== 'num') sh.getRange(1, i + 1, sh.getMaxRows(), 1).setNumberFormat('@');
    });
  }
  return sh;
}

function readTable_(key) {
  var def = TABLES[key], sh = sheet_(key), n = sh.getLastRow();
  if (n < 2) return [];
  var tz = ss_().getSpreadsheetTimeZone();
  return sh.getRange(2, 1, n - 1, def.cols.length).getValues().map(function (row) {
    var o = {};
    def.cols.forEach(function (c, i) {
      var v = row[i];
      if (c[2] === 'num') o[c[0]] = parseNum_(v);
      else if (c[2] === 'date') o[c[0]] = v instanceof Date ? Utilities.formatDate(v, tz, 'yyyy-MM-dd') : parseDate_(v);
      else o[c[0]] = String(v == null ? '' : v).trim();
    });
    return o;
  }).filter(function (o) { return o[def.cols[0][0]] || o[def.cols[1][0]]; });
}

/** يمنع تنفيذ النص كمعادلة */
function safeCell_(v) {
  if (v == null) return '';
  if (typeof v === 'string' && /^[=+\-@]/.test(v)) return "'" + v;
  return v;
}

function writeTable_(key, rows) {
  var def = TABLES[key], sh = sheet_(key), last = sh.getLastRow();
  var values = rows.map(function (o) { return def.cols.map(function (c) { return safeCell_(o[c[0]]); }); });
  if (values.length) {
    var need = values.length + 1 - sh.getMaxRows();
    if (need > 0) sh.insertRowsAfter(sh.getMaxRows(), need);
    def.cols.forEach(function (c, i) {
      if (c[2] !== 'num') sh.getRange(2, i + 1, values.length, 1).setNumberFormat('@');
    });
    sh.getRange(2, 1, values.length, def.cols.length).setValues(values);
  }
  if (last > values.length + 1) sh.getRange(values.length + 2, 1, last - values.length - 1, def.cols.length).clearContent();
}

function getSettings_() {
  var raw = PropertiesService.getScriptProperties().getProperty('SETTINGS');
  var s = {}, saved = raw ? JSON.parse(raw) : {};
  Object.keys(DEFAULT_SETTINGS).forEach(function (k) { s[k] = k in saved ? saved[k] : DEFAULT_SETTINGS[k]; });
  return s;
}
function setSettings_(s) {
  PropertiesService.getScriptProperties().setProperty('SETTINGS', JSON.stringify(s));
}

function model_() {
  var db = { settings: getSettings_() };
  Object.keys(TABLES).forEach(function (k) { db[k] = readTable_(k); });
  return buildModel_(db);
}

/* ---------- الواجهة البرمجية ---------- */

var READS = {
  pos: function () { return posState_(); },
  shift: function (a, role) { return shift_(a, role); },
  closing: function () { return closing_(); },
  floor: function () {
    var busy = {};
    readTable_('orders').forEach(function (o) { busy[o.table] = true; });
    return floor_().map(function (t) { return { num: t.num, name: t.name, busy: !!busy[t.num] }; });
  },
  bootstrap: function (a, role) {
    if (role === 'cashier') {
      var s = getSettings_();
      return { role: role, today: today_(), settings: { demo: s.demo, currency: s.currency } };
    }
    var M = model_();
    // المسؤول الإداري: الخامات والوصفات والمشتريات واقتراحات الأسعار، بدون المبيعات
    if (role === 'admin') return {
      role: role, today: today_(), settings: { demo: M.settings.demo, currency: M.settings.currency },
      materials: materialList_(M), tables: TABLES, suggestions: pendingSuggestions_(M)
    };
    // الموظف يرى أسماء الخامات ووحداتها فقط: لا أسعار ولا مبيعات ولا أرصدة
    if (role === 'staff') return {
      role: role, today: today_(), settings: { demo: M.settings.demo },
      materials: Object.keys(M.materials).map(function (k) { return { name: M.materials[k].name, unit: M.materials[k].unit }; })
    };
    return {
      role: role, today: today_(), settings: M.settings, firstSale: M.firstSale, lastSale: M.lastSale, asOf: M.asOf,
      materials: materialList_(M), tables: TABLES, suggestions: pendingSuggestions_(M)
    };
  },
  suggestions: function () { return priceSuggestions_(model_(), today_()); },
  adminData: function () {
    var M = model_();
    var items = Object.keys(M.items).map(function (k) {
      return { name: M.items[k].name, lines: (M.recipes[k] || []).map(function (l) { return { material: M.materials[l.mk] ? M.materials[l.mk].name : l.material, qty: l.qty }; }) };
    }).sort(function (a, b) { return a.name.localeCompare(b.name); });
    return {
      items: items,
      materials: Object.keys(M.materials).map(function (k) {
        var m = M.materials[k];
        return { name: m.name, unit: m.unit, buyUnit: m.buyUnit, factor: m.factor, price: m.price || null, supplier: m.supplier };
      }),
      purchases: readTable_('purchases').sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; }).slice(0, 30)
    };
  },
  priceList: function () {
    var M = model_();
    return Object.keys(M.items).map(function (k) {
      return { name: M.items[k].name, category: M.items[k].category || '', price: M.items[k].price || null };
    }).sort(function (a, b) { return a.category.localeCompare(b.category) || a.name.localeCompare(b.name); });
  },
  dashboard: function () { return dashboard_(model_()); },
  daily: function (a) { return dailyReport_(model_(), a.date); },
  periods: function (a) { return periods_(model_(), a.type); },
  classes: function (a) { return classify_(model_(), a.from, a.to); },
  consumption: function (a) { return consumption_(model_(), a.from, a.to); },
  waste: function (a) { return waste_(model_(), a.from, a.to); },
  stock: function () { return stock_(model_()); },
  purchasing: function () { return purchasing_(model_()); },
  table: function (a) {
    var rows = readTable_(a.key);
    if (a.key === 'items') {
      var M = model_();
      return Object.keys(M.items).map(function (k) {
        var it = M.items[k], cost = M.itemCost(k, M.asOf || '9999');
        return { name: it.name, category: it.category, price: it.price || null, cost: cost == null ? null : r2_(cost) };
      });
    }
    return rows;
  }
};

var WRITES = {
  saveFloor: function (a) { requireReal_(); return saveFloor_(a); },
  posAdd: function (a) { requireReal_(); return posAdd_(a); },
  posQty: function (a, role) { requireReal_(); return posQty_(a, role); },
  posPrint: function (a) { requireReal_(); return posPrint_(a); },
  posTicket: function (a) { requireReal_(); return posTicket_(a); },
  posMove: function (a) { requireReal_(); return posMove_(a); },
  posPay: function (a) { requireReal_(); return posPay_(a); },
  closeShift: function (a) { requireReal_(); return closeShift_(a); },
  addInvoice: function (a) {
    requireReal_();
    var date = parseDate_(a.date), invoice = String(a.invoice || '').trim(), supplier = String(a.supplier || '').trim();
    if (!date || date > today_()) throw new Error('تاريخ الفاتورة غير صحيح');
    var names = materialNames_();
    var rows = (a.lines || []).map(function (l) {
      var name = names[normName_(l.material)], qty = parseNum_(l.qty), total = parseNum_(l.total);
      if (!name) throw new Error('خامة غير معروفة: ' + l.material);
      if (!(qty > 0) || !(total > 0)) throw new Error('أدخل الكمية والقيمة لكل بند: ' + name);
      return { date: date, material: name, qty: qty, total: total, supplier: supplier, invoice: invoice };
    });
    if (!rows.length) throw new Error('الفاتورة بدون بنود');
    if (invoice && readTable_('purchases').some(function (p) { return p.invoice === invoice && normName_(p.supplier) === normName_(supplier); })) {
      throw new Error('هذه الفاتورة مسجلة من قبل لنفس المورد');
    }
    var res = importData_('purchases', rows, {});
    return { saved: res.added };
  },
  saveMaterial: function (a) {
    requireReal_();
    var m = a.material || {}, existing = materialNames_()[normName_(m.name)];
    if (!String(m.name || '').trim()) throw new Error('اسم الخامة مطلوب');
    if (!(parseNum_(m.price) > 0)) throw new Error('أدخل سعر وحدة الشراء');
    if (!existing && !(String(m.unit || '').trim() && parseNum_(m.factor) > 0)) throw new Error('للخامة الجديدة: أدخل وحدة الاستهلاك ومعامل التحويل');
    var row = { name: existing || m.name, unit: m.unit, buyUnit: m.buyUnit, factor: m.factor, price: m.price, supplier: m.supplier };
    // معامل التحويل 0 يعني عدم التغيير
    if (!(parseNum_(row.factor) > 0)) row.factor = '';
    var res = importData_('materials', [row], {});
    if (res.rejected) throw new Error(res.errors[0]);
    return { added: res.added };
  },
  saveRecipe: function (a) {
    requireReal_();
    var item = String(a.item || '').trim(), names = materialNames_(), seen = {};
    if (!item) throw new Error('اسم الصنف مطلوب');
    var rows = (a.lines || []).map(function (l) {
      var name = names[normName_(l.material)], qty = parseNum_(l.qty);
      if (!name) throw new Error('خامة غير معروفة: ' + l.material);
      if (!(qty > 0)) throw new Error('أدخل كمية صحيحة: ' + name);
      if (seen[name]) throw new Error('الخامة مكررة في الوصفة: ' + name);
      seen[name] = 1;
      return { item: item, material: name, qty: qty };
    });
    if (!rows.length) throw new Error('الوصفة بدون مكونات');
    importData_('recipes', rows, {});
    return { saved: rows.length };
  },
  savePrice: function (a) {
    requireReal_();
    var it = a.item || {}, name = String(it.name || '').trim(), price = parseNum_(it.price);
    if (!name) throw new Error('اسم الصنف مطلوب');
    if (!(price > 0)) throw new Error('أدخل سعر البيع');
    var old = readTable_('items').filter(function (r) { return normName_(r.name) === normName_(name); })[0];
    var res = importData_('items', [{ name: old ? old.name : name, category: String(it.category || '').trim(), price: price }], {});
    if (res.rejected) throw new Error(res.errors[0]);
    return { added: !old };
  },
  importData: function (a, role) {
    if (role === 'admin' && ADMIN_IMPORTS.indexOf(a.type) < 0) throw new Error('هذا النوع من البيانات للمدير فقط');
    requireReal_(); return importData_(a.type, a.rows, a.options || {}); },
  saveTable: function (a) {
    requireReal_();
    if (['items', 'materials', 'recipes'].indexOf(a.key) < 0) throw new Error('لا يمكن تعديل هذا الجدول');
    var clean = cleanRows_(a.key, a.rows);
    if (clean.errors.length) throw new Error(clean.errors[0]);
    if (a.key === 'materials') recordPrices_(clean.rows, today_());
    writeTable_(a.key, clean.rows);
    return { saved: clean.rows.length };
  },
  saveSettings: function (a) {
    var s = getSettings_(), n = a.settings;
    s.currency = String(n.currency || s.currency).slice(0, 10);
    ['weekStart', 'coverDays', 'forecastDays', 'defaultWaste', 'targetCost', 'priceStep'].forEach(function (k) {
      var v = parseNum_(n[k]);
      if (v != null && v >= 0) s[k] = v;
    });
    s.forecastDays = Math.max(7, s.forecastDays);
    s.targetCost = Math.min(90, Math.max(5, s.targetCost));
    s.priceStep = Math.max(1, s.priceStep);
    s.email = String(n.email || '').trim();
    setSettings_(s);
    return s;
  },
  demoLoad: function () {
    var filled = Object.keys(TABLES).some(function (k) {
      var rows = readTable_(k);
      return k !== 'floor' && rows.length && !(k === 'items' && isLocal_() && onlyPriceList_(rows));
    });
    if (filled) throw new Error('توجد بيانات بالفعل، لا يمكن تحميل البيانات التجريبية فوقها');
    var demo = demoData_(today_());
    Object.keys(demo).forEach(function (k) { writeTable_(k, demo[k]); });
    var s = getSettings_(); s.demo = true; setSettings_(s);
    return true;
  },
  demoClear: function () {
    var s = getSettings_();
    if (!s.demo) throw new Error('البيانات الحالية ليست تجريبية');
    Object.keys(TABLES).forEach(function (k) { writeTable_(k, []); });
    s.demo = false; setSettings_(s);
    // تعود قائمة الأسعار المبدئية بعد مسح البيانات التجريبية
    PropertiesService.getScriptProperties().setProperty('SEEDED', '');
    PropertiesService.getScriptProperties().setProperty('FLOOR', '');
    return true;
  },
  emailDaily: function (a) { return sendDailyReport(a.date); },
  saveCount: function (a, role) {
    var today = today_(), date = parseDate_(a.date);
    if (!date || date > today) throw new Error('تاريخ الجرد غير صحيح');
    requireReal_();
    if (role !== 'manager' && date < addDays_(today, -1)) throw new Error('يمكن للموظف تسجيل جرد اليوم أو أمس فقط');
    var materials = materialNames_();
    var rows = (a.rows || []).map(function (r) {
      var name = materials[normName_(r.material)];
      if (!name) throw new Error('خامة غير معروفة: ' + r.material);
      return { date: date, material: name, qty: r.qty };
    });
    if (!rows.length) throw new Error('لم تُدخل أي كمية');
    var res = importData_('counts', rows, {});
    if (res.rejected) throw new Error(res.errors[0]);
    return { saved: rows.length };
  },
  changePasswords: function (a) {
    login_('manager', a.current);
    setPasswords_({ manager: a.manager, admin: a.admin, staff: a.staff, cashier: a.cashier });
    return true;
  }
};

/* ما يسمح به لغير المدير. المدير له كل شيء */
var ROLE_ALLOWED = {
  staff: ['bootstrap', 'saveCount'],
  admin: ['bootstrap', 'adminData', 'suggestions', 'addInvoice', 'saveMaterial', 'saveRecipe', 'importData', 'priceList', 'savePrice', 'floor', 'saveFloor'],
  cashier: ['bootstrap', 'pos', 'shift', 'posAdd', 'posQty', 'posPrint', 'posTicket', 'posMove', 'posPay']
};
var ADMIN_IMPORTS = ['recipes', 'materials', 'prices', 'purchases'];

/** نقطة الدخول الوحيدة: تتحقق من الهوية والصلاحية ثم تنفذ */
function handle_(req) {
  var name = String(req && req.name), args = (req && req.args) || {};
  if (name === 'status') return { configured: isConfigured_(), local: isLocal_(), fixed: !!fixedAuth_() };
  if (name === 'login') return locked_(function () { return login_(args.role, args.password); });
  if (name === 'firstSetup') {
    // في النسخة المحلية فقط. النسخة المشتركة تُضبط كلمات مرورها من الشيت
    if (!isLocal_() || isConfigured_()) throw new Error('غير مسموح');
    if (!args.manager || !args.admin || !args.staff) throw new Error('أدخل كلمات المرور الثلاث');
    setPasswords_({ manager: args.manager, admin: args.admin, staff: args.staff, cashier: args.cashier });
    return true;
  }
  var role = session_(req.token);
  if (role !== 'manager' && (ROLE_ALLOWED[role] || []).indexOf(name) < 0) throw new Error('هذه العملية للمدير فقط');
  if (READS.hasOwnProperty(name)) return READS[name](args, role);
  if (!WRITES.hasOwnProperty(name)) throw new Error('طلب غير معروف');
  return locked_(function () { return WRITES[name](args, role); });
}

function materialList_(M) {
  return Object.keys(M.materials).map(function (k) { var m = M.materials[k]; return { name: m.name, unit: m.unit, buyUnit: m.buyUnit, factor: m.factor }; });
}
function materialNames_() {
  var out = {};
  readTable_('materials').forEach(function (m) { out[normName_(m.name)] = m.name; });
  return out;
}
function pendingSuggestions_(M) {
  return priceSuggestions_(M, today_()).rows.filter(function (r) { return r.status === 'raise' || r.status === 'unpriced'; }).length;
}

function isLocal_() { return typeof LOCAL_MODE !== 'undefined'; }

function locked_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try { return fn(); }
  finally { lock.releaseLock(); }
}

function requireReal_() {
  if (getSettings_().demo) throw new Error('البيانات التجريبية محملة. امسحها من الإعدادات قبل إدخال بياناتك الحقيقية');
}
function today_() {
  return Utilities.formatDate(new Date(), ss_().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
}

/* ---------- الاستيراد ---------- */

var REQUIRED = {
  sales: ['date', 'item', 'qty'], items: ['name'], materials: ['name'], recipes: ['item', 'material', 'qty'],
  counts: ['date', 'material', 'qty'], purchases: ['date', 'material', 'qty'], prices: ['date', 'material', 'price']
};

/** يتحقق من الصفوف ويحولها للأنواع الصحيحة. الصف الخاطئ لا يُحفظ ويظهر في الأخطاء */
function cleanRows_(type, rows) {
  var def = TABLES[type], out = [], errors = [];
  (rows || []).forEach(function (r, i) {
    var o = {}, bad = [];
    def.cols.forEach(function (c) {
      var raw = r[c[0]], empty = raw == null || String(raw).trim() === '', v;
      if (empty) v = c[2] === 'text' ? '' : null;
      else {
        v = c[2] === 'num' ? parseNum_(raw) : c[2] === 'date' ? parseDate_(raw) : String(raw).trim();
        if (v == null || (c[2] === 'num' && v < 0 && !(type === 'sales'))) bad.push('قيمة غير صحيحة في «' + c[1] + '»: ' + raw);
      }
      if (empty && REQUIRED[type].indexOf(c[0]) >= 0) bad.push('«' + c[1] + '» مطلوب');
      o[c[0]] = v;
    });
    if (bad.length) errors.push('صف ' + (r._row || i + 1) + ': ' + bad.join('، '));
    else out.push(o);
  });
  return { rows: out, errors: errors };
}

/** يضيف سعراً للسجل عند تغير سعر الخامة */
function recordPrices_(materials, date) {
  var prices = readTable_('prices');
  var old = {};
  readTable_('materials').forEach(function (m) { old[normName_(m.name)] = m.price; });
  var changed = false;
  materials.forEach(function (m) {
    var k = normName_(m.name);
    if (!(m.price > 0) || old[k] === m.price) return;
    // نحفظ السعر السابق حتى لا تتغير تكلفة المبيعات القديمة
    if (old[k] > 0 && !prices.some(function (p) { return normName_(p.material) === k; })) {
      prices.push({ date: '2000-01-01', material: m.name, price: old[k] });
    }
    // أول سعر للخامة هو سعر الأساس، وأي شراء مؤرخ بعده يغيره
    var baseline = !(old[k] > 0) && !prices.some(function (p) { return normName_(p.material) === k; });
    var on = baseline ? '2000-01-01' : date;
    prices = prices.filter(function (p) { return !(p.date === on && normName_(p.material) === k); });
    prices.push({ date: on, material: m.name, price: m.price });
    changed = true;
  });
  if (changed) writeTable_('prices', prices);
}

/** دمج حسب مفتاح: الحقول الفارغة في الجديد لا تمسح القديم */
function upsert_(old, incoming, keyOf) {
  var index = {}, added = 0, updated = 0;
  old.forEach(function (o, i) { index[keyOf(o)] = i; });
  incoming.forEach(function (n) {
    var k = keyOf(n);
    if (k in index) {
      Object.keys(n).forEach(function (f) { if (n[f] !== '' && n[f] != null) old[index[k]][f] = n[f]; });
      updated++;
    } else { index[k] = old.length; old.push(n); added++; }
  });
  return { rows: old, added: added, updated: updated };
}

function importData_(type, rows, options) {
  if (!TABLES[type]) throw new Error('نوع بيانات غير معروف');
  var clean = cleanRows_(type, rows);
  var res = { added: 0, updated: 0, errors: clean.errors.slice(0, 30), rejected: clean.errors.length, warnings: [] };
  var data = clean.rows;
  if (!data.length) return res;
  var old = readTable_(type), merged;

  if (type === 'sales') {
    if (options.replace !== false) {
      var dates = {};
      data.forEach(function (r) { dates[r.date] = 1; });
      var keep = old.filter(function (r) { return !dates[r.date]; });
      res.updated = old.length - keep.length;
      old = keep;
      if (readTable_('bills').some(function (b) { return dates[b.date]; })) res.warnings.push('تنبيه: الاستيراد استبدل مبيعات أيام سُجلت فيها شيكات من شاشة الكاشير');
    }
    res.added = data.length;
    writeTable_(type, old.concat(data));
  } else if (type === 'recipes') {
    // وصفة الصنف المستورد تحل محل وصفته القديمة بالكامل
    var names = {};
    data.forEach(function (r) { names[normName_(r.item)] = 1; });
    var rest = old.filter(function (r) { return !names[normName_(r.item)]; });
    res.updated = old.length - rest.length;
    res.added = data.length;
    writeTable_(type, rest.concat(data));
  } else if (type === 'purchases') {
    var sig = function (p) { return [p.date, normName_(p.material), p.qty, p.total, normName_(p.supplier), p.invoice || ''].join('|'); };
    var seen = {};
    old.forEach(function (p) { seen[sig(p)] = 1; });
    var fresh = data.filter(function (p) { return !seen[sig(p)]; });
    if (fresh.length < data.length) res.warnings.push('تم تجاهل ' + (data.length - fresh.length) + ' عملية شراء مسجلة من قبل');
    res.added = fresh.length;
    writeTable_(type, old.concat(fresh));
    pricesFromPurchases_(fresh);
  } else if (type === 'prices') {
    var p = addPrices_(data);
    res.added = p.added; res.updated = p.updated;
  } else {
    var keyOf = type === 'counts'
      ? function (r) { return r.date + '|' + normName_(r.material); }
      : function (r) { return normName_(r.name); };
    if (type === 'materials') recordPrices_(data, today_());
    merged = upsert_(old, data, keyOf);
    res.added = merged.added; res.updated = merged.updated;
    writeTable_(type, merged.rows);
  }

  res.warnings = res.warnings.concat(importWarnings_(type, data));
  return res;
}

function pricesFromPurchases_(purchases) {
  addPrices_(purchases.filter(function (p) { return p.total > 0 && p.qty > 0; })
    .map(function (p) { return { date: p.date, material: p.material, price: r2_(p.total / p.qty) }; }));
}

/** يضيف أسعاراً مؤرخة للسجل ويجعل سعر الخامة الحالي هو الأحدث */
function addPrices_(incoming) {
  if (!incoming.length) return { added: 0, updated: 0 };
  var history = readTable_('prices'), materials = readTable_('materials');
  var has = {};
  history.forEach(function (p) { has[normName_(p.material)] = 1; });
  var touched = {};
  incoming.forEach(function (p) { touched[normName_(p.material)] = 1; });
  materials.forEach(function (m) {
    var k = normName_(m.name);
    if (touched[k] && !has[k] && m.price > 0) history.push({ date: '2000-01-01', material: m.name, price: m.price });
  });
  var merged = upsert_(history, incoming, function (r) { return r.date + '|' + normName_(r.material); });
  writeTable_('prices', merged.rows);
  var latest = {};
  merged.rows.forEach(function (p) {
    var k = normName_(p.material);
    if (!latest[k] || p.date >= latest[k].date) latest[k] = p;
  });
  materials.forEach(function (m) {
    var k = normName_(m.name);
    if (touched[k]) m.price = latest[k].price;
  });
  writeTable_('materials', materials);
  return merged;
}

function importWarnings_(type, data) {
  var M = model_(), out = [], unknown = {};
  if (type === 'sales') {
    data.forEach(function (r) { if (!M.recipes[normName_(r.item)]) unknown[r.item] = 1; });
    if (Object.keys(unknown).length) out.push('أصناف مباعة بدون وصفة: ' + Object.keys(unknown).join('، '));
  } else if (type === 'recipes' || type === 'counts' || type === 'purchases' || type === 'prices') {
    data.forEach(function (r) { if (!M.materials[normName_(r.material)]) unknown[r.material] = 1; });
    if (Object.keys(unknown).length) out.push('خامات غير معرفة في جدول الخامات: ' + Object.keys(unknown).join('، '));
  }
  return out;
}

/* ---------- التقرير اليومي بالبريد ---------- */

/** يمكن ربطها بمشغل زمني يومي من محرر Apps Script */
function sendDailyReport(date) {
  var M = model_(), s = M.settings;
  if (!s.email) throw new Error('أضف البريد الإلكتروني في الإعدادات أولاً');
  var d = dailyReport_(M, typeof date === 'string' ? date : null);
  if (!d.date) throw new Error('لا توجد مبيعات');
  var esc = function (v) { return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;'); };
  var low = stock_(M).filter(function (x) { return x.status === 'out' || x.status === 'low'; });
  var html = '<div dir="rtl" style="font-family:Tahoma;color:#142a1e">' +
    '<h2>تقرير مبيعات ' + d.date + '</h2>' +
    '<p>المبيعات: <b>' + d.totals.amount + ' ' + esc(s.currency) + '</b><br>تكلفة الخامات: ' + d.totals.cost +
    '<br>مجمل الربح: <b>' + d.totals.profit + '</b></p>' +
    '<table border="1" cellpadding="6" style="border-collapse:collapse"><tr><th>الصنف</th><th>الكمية</th><th>القيمة</th></tr>' +
    d.items.map(function (i) { return '<tr><td>' + esc(i.name) + '</td><td>' + i.qty + '</td><td>' + i.amount + '</td></tr>'; }).join('') +
    '</table>' +
    (low.length ? '<h3>خامات تحتاج طلب</h3><ul>' + low.map(function (x) { return '<li>' + esc(x.name) + ': المتبقي ' + x.stock + ' ' + esc(x.unit) + '</li>'; }).join('') + '</ul>' : '') +
    '</div>';
  MailApp.sendEmail({ to: s.email, subject: 'Cairokka - تقرير ' + d.date, htmlBody: html });
  return s.email;
}
