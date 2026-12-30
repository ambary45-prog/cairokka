/**
 * Cairokka - الكاشير: الطاولات والطلبات والشيكات
 * الأسعار تؤخذ من قائمة الأسعار هنا، لا من المتصفح. وكل شيك مدفوع يضاف إلى المبيعات.
 */

var DEFAULT_TABLES = 12;
var BILL_DAYS = 60;           // تفاصيل الشيكات الأقدم تُحذف، وإجمالياتها باقية في المبيعات
var BUSINESS_DAY_START = 6;   // ما قبل السادسة صباحاً يتبع اليوم السابق

function now_() {
  var time = Utilities.formatDate(new Date(), ss_().getSpreadsheetTimeZone(), 'HH:mm');
  var today = today_();
  return { time: time, date: Number(time.slice(0, 2)) < BUSINESS_DAY_START ? addDays_(today, -1) : today };
}

function floor_() {
  var rows = readTable_('floor');
  var props = PropertiesService.getScriptProperties();
  if (!rows.length && !props.getProperty('FLOOR')) {
    for (var i = 1; i <= DEFAULT_TABLES; i++) rows.push({ num: i, name: '' });
    writeTable_('floor', rows);
    props.setProperty('FLOOR', '1');
  }
  return rows.sort(function (a, b) { return a.num - b.num; });
}

function tableByNum_(num) {
  var t = floor_().filter(function (x) { return x.num === Number(num); })[0];
  if (!t) throw new Error('الطاولة غير موجودة');
  return t;
}

function posState_() {
  var day = now_().date;
  var menu = readTable_('items').filter(function (i) { return i.price > 0; })
    .map(function (i) { return { name: i.name, category: i.category || 'أخرى', price: i.price }; });
  return { tables: floor_(), orders: readTable_('orders'), menu: menu, date: day };
}

/** إدارة الطاولات: إضافة، تغيير الاسم، حذف */
function saveFloor_(a) {
  var rows = floor_(), num = parseNum_(a.num), name = String(a.name || '').trim().slice(0, 40);
  if (!(num >= 1 && num <= 999 && num % 1 === 0)) throw new Error('رقم الطاولة من 1 إلى 999');
  var found = rows.filter(function (t) { return t.num === num; })[0];
  if (a.action === 'add') {
    if (found) throw new Error('رقم الطاولة مستخدم من قبل');
    rows.push({ num: num, name: name });
  } else {
    if (!found) throw new Error('الطاولة غير موجودة');
    if (a.action === 'rename') found.name = name;
    else if (a.action === 'remove') {
      if (readTable_('orders').some(function (o) { return o.table === num; })) throw new Error('لا يمكن حذف طاولة عليها طلب مفتوح');
      rows = rows.filter(function (t) { return t !== found; });
    } else throw new Error('طلب غير معروف');
  }
  writeTable_('floor', rows.sort(function (x, y) { return x.num - y.num; }));
  return true;
}

function posAdd_(a) {
  var table = tableByNum_(a.table).num, qty = parseNum_(a.qty) || 1;
  if (!(qty >= 1 && qty <= 999 && qty % 1 === 0)) throw new Error('كمية غير صحيحة');
  var item = readTable_('items').filter(function (i) { return normName_(i.name) === normName_(a.item); })[0];
  if (!item || !(item.price > 0)) throw new Error('الصنف ليس في قائمة الأسعار');
  var note = String(a.note || '').trim().slice(0, 80);
  var orders = readTable_('orders');
  var same = orders.filter(function (o) { return o.table === table && o.item === item.name && o.note === note && o.price === item.price && !o.printed; })[0];
  if (same) same.qty += qty;
  else {
    var open = orders.filter(function (o) { return o.table === table; })[0];
    orders.push({ id: 'L' + Utilities.getUuid().slice(0, 12), table: table, item: item.name, qty: qty, price: item.price, note: note, opened: open ? open.opened : now_().time, printed: 0, sent: 0 });
  }
  writeTable_('orders', orders);
  return true;
}

/** تعديل كمية سطر. أي إنقاص يُسجل ليراجعه المدير */
function posQty_(a, role) {
  var orders = readTable_('orders');
  var line = orders.filter(function (o) { return o.id === a.id; })[0];
  if (!line) throw new Error('السطر لم يعد موجوداً، حدّث الصفحة');
  var qty = parseNum_(a.qty);
  if (!(qty >= 0 && qty <= 999 && qty % 1 === 0)) throw new Error('كمية غير صحيحة');
  if (qty < line.qty) {
    var at = now_(), removed = line.qty - qty;
    var voids = readTable_('voids').filter(function (v) { return v.date >= addDays_(at.date, -BILL_DAYS); });
    voids.push({ date: at.date, time: at.time, table: line.table, item: line.item, qty: removed, amount: r2_(removed * line.price), printed: line.printed ? 'بعد الطباعة' : 'قبل الطباعة', role: ROLES[role] });
    writeTable_('voids', voids);
  }
  if (qty > line.qty) line.printed = 0;
  line.qty = qty;
  line.sent = Math.min(Number(line.sent) || 0, qty);
  writeTable_('orders', orders.filter(function (o) { return o.qty > 0; }));
  return true;
}

function posPrint_(a) {
  var table = tableByNum_(a.table).num, orders = readTable_('orders');
  orders.forEach(function (o) { if (o.table === table) o.printed = 1; });
  writeTable_('orders', orders);
  return true;
}

/** رقم طلب الباريستا يبدأ من 1 كل يوم */
function ticket_(table, lines, again) {
  var at = now_(), props = PropertiesService.getScriptProperties(), number = 0;
  if (!again) {
    var last = String(props.getProperty('TICKET') || '').split('|');
    number = (last[0] === at.date ? Number(last[1]) : 0) + 1;
    props.setProperty('TICKET', at.date + '|' + number);
  }
  return { number: number, again: !!again, table: table.num, tname: table.name, date: at.date, time: at.time, lines: lines };
}

/** طلب الباريستا: الأصناف الجديدة فقط، أو كل الطلب عند إعادة الطباعة (all) */
function posTicket_(a) {
  var table = tableByNum_(a.table), orders = readTable_('orders'), lines = [];
  orders.forEach(function (o) {
    if (o.table !== table.num) return;
    var qty = a.all ? o.qty : o.qty - (Number(o.sent) || 0);
    if (qty > 0) lines.push({ item: o.item, qty: qty, note: o.note });
    o.sent = o.qty;
  });
  if (!lines.length) throw new Error('لا توجد أصناف جديدة للباريستا');
  writeTable_('orders', orders);
  return ticket_(table, lines, a.all);
}

function posMove_(a) {
  var from = tableByNum_(a.from).num, to = tableByNum_(a.to).num;
  if (from === to) throw new Error('اختر طاولة أخرى');
  var orders = readTable_('orders');
  if (!orders.some(function (o) { return o.table === from; })) throw new Error('لا يوجد طلب على هذه الطاولة');
  orders.forEach(function (o) { if (o.table === from) o.table = to; });
  writeTable_('orders', orders);
  return true;
}

/** دفع الطاولة كلها، أو جزء منها عند التقسيم: parts = [{id, qty}] */
function posPay_(a) {
  var table = tableByNum_(a.table), payment = a.payment === 'card' ? 'فيزا' : a.payment === 'cash' ? 'نقدي' : null;
  if (!payment) throw new Error('اختر طريقة الدفع');
  var orders = readTable_('orders');
  var mine = orders.filter(function (o) { return o.table === table.num; });
  var want = null;
  if (a.parts) {
    want = {};
    a.parts.forEach(function (p) {
      var qty = parseNum_(p.qty), line = mine.filter(function (o) { return o.id === p.id; })[0];
      if (!qty) return;
      if (!line || !(qty > 0 && qty <= line.qty && qty % 1 === 0)) throw new Error('كمية التقسيم غير صحيحة، حدّث الصفحة');
      want[p.id] = qty;
    });
  }
  var at = now_(), props = PropertiesService.getScriptProperties();
  var number = Number(props.getProperty('BILL_NO') || 0) + 1, lines = [], unsent = [];
  mine.forEach(function (o) {
    var qty = want ? want[o.id] || 0 : o.qty;
    if (!qty) return;
    lines.push({ bill: number, date: at.date, time: at.time, table: table.num, tname: table.name, item: o.item, qty: qty, price: o.price, amount: r2_(qty * o.price), payment: payment });
    // ما يُدفع قبل إرساله للباريستا يخرج معه طلب تحضير
    var sent = Number(o.sent) || 0;
    if (qty > sent) unsent.push({ item: o.item, qty: qty - sent, note: o.note });
    o.sent = Math.max(0, sent - qty);
    o.qty -= qty;
  });
  if (!lines.length) throw new Error('لا توجد أصناف للدفع');

  var bills = readTable_('bills').filter(function (b) { return b.date >= addDays_(at.date, -BILL_DAYS); });
  writeTable_('bills', bills.concat(lines));
  writeTable_('orders', orders.filter(function (o) { return o.qty > 0; }));
  props.setProperty('BILL_NO', String(number));

  var sales = readTable_('sales'), index = {};
  sales.forEach(function (s) { index[s.date + '|' + normName_(s.item)] = s; });
  lines.forEach(function (l) {
    var key = l.date + '|' + normName_(l.item), row = index[key];
    if (row) { row.qty = r2_(row.qty + l.qty); row.amount = r2_(row.amount + l.amount); }
    else sales.push(index[key] = { date: l.date, item: l.item, qty: l.qty, amount: l.amount });
  });
  writeTable_('sales', sales);
  var bill = billsOf_(lines)[0];
  if (unsent.length) bill.ticket = ticket_(table, unsent);
  return bill;
}

function billsOf_(rows) {
  var map = {}, out = [];
  rows.forEach(function (r) {
    var b = map[r.bill];
    if (!b) out.push(b = map[r.bill] = { number: r.bill, date: r.date, time: r.time, table: r.table, tname: r.tname, payment: r.payment, total: 0, lines: [] });
    b.lines.push({ item: r.item, qty: r.qty, price: r.price, amount: r.amount });
    b.total = r2_(b.total + r.amount);
  });
  return out;
}

/** تقفيل اليوم. الكاشير يرى اليوم وأمس فقط */
function shift_(a, role) {
  var day = now_().date, date = parseDate_(a.date) || day;
  if (role === 'cashier' && date < addDays_(day, -1)) date = day;
  var bills = billsOf_(readTable_('bills').filter(function (b) { return b.date === date; })).sort(function (x, y) { return y.number - x.number; });
  var sum = function (list) { return r2_(list.reduce(function (t, b) { return t + b.total; }, 0)); };
  return {
    date: date, bills: bills, total: sum(bills),
    cash: sum(bills.filter(function (b) { return b.payment === 'نقدي'; })),
    card: sum(bills.filter(function (b) { return b.payment === 'فيزا'; })),
    voids: readTable_('voids').filter(function (v) { return v.date === date; }),
    open: r2_(readTable_('orders').reduce(function (t, o) { return t + o.qty * o.price; }, 0))
  };
}

/* ---------- تقفيل الوردية والخزنة (المدير فقط: ليست ضمن صلاحيات أي مستخدم آخر) ---------- */

/** ما تم منذ آخر تقفيل. أول تقفيل يشمل اليوم وأمس */
function closing_() {
  var day = now_().date;
  var closes = readTable_('closes').sort(function (a, b) { return b.num - a.num; });
  var last = closes[0] || null;
  var bills = billsOf_(readTable_('bills').filter(function (b) { return last ? b.bill > last.lastBill : b.date >= addDays_(day, -1); }));
  var sum = function (how) { return r2_(bills.reduce(function (t, b) { return t + (b.payment === how ? b.total : 0); }, 0)); };
  var since = last ? last.date + ' ' + last.time : addDays_(day, -1);
  var orders = readTable_('orders'), busy = {};
  orders.forEach(function (o) { busy[o.table] = true; });
  var removed = readTable_('voids').filter(function (v) { return (v.date + ' ' + v.time) >= since; });
  return {
    last: last, history: closes.slice(0, 30),
    bills: bills.length, lastBill: bills.reduce(function (m, b) { return Math.max(m, b.number); }, last ? last.lastBill : 0),
    cash: sum('نقدي'), card: sum('فيزا'),
    openTables: Object.keys(busy).length, open: r2_(orders.reduce(function (t, o) { return t + o.qty * o.price; }, 0)),
    removed: r2_(removed.reduce(function (t, v) { return t + v.amount; }, 0))
  };
}

function closeShift_(a) {
  var c = closing_();
  if (parseNum_(a.lastBill) !== c.lastBill) throw new Error('تم دفع شيكات جديدة، راجع الأرقام ثم أعد التقفيل');
  function amount(v, label) {
    var n = parseNum_(v);
    if (n == null || n < 0) throw new Error('أدخل ' + label);
    return r2_(n);
  }
  var float = amount(a.float, 'رصيد البداية'), expenses = amount(a.expenses || 0, 'المصروفات');
  var counted = amount(a.counted, 'المبلغ المعدود في الدرج'), handed = amount(a.handed || 0, 'المبلغ المورد للخزنة');
  var expNote = String(a.expNote || '').trim().slice(0, 120), note = String(a.note || '').trim().slice(0, 200);
  if (expenses > 0 && !expNote) throw new Error('اكتب بيان المصروفات');
  if (handed > counted) throw new Error('المورد للخزنة أكبر من المبلغ المعدود');
  var expected = r2_(float + c.cash - expenses), at = now_();
  var row = {
    num: (c.last ? c.last.num : 0) + 1, date: at.date, time: at.time, lastBill: c.lastBill, bills: c.bills, cash: c.cash, card: c.card,
    float: float, expenses: expenses, expNote: expNote, expected: expected, counted: counted, diff: r2_(counted - expected),
    handed: handed, left: r2_(counted - handed), note: note
  };
  writeTable_('closes', readTable_('closes').concat([row]));
  return row;
}
