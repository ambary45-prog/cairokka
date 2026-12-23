/**
 * Cairokka - الحسابات (دوال صافية لا تتعامل مع الشيت مباشرة)
 */

function normName_(s) {
  return String(s == null ? '' : s)
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function toAsciiDigits_(s) {
  return String(s)
    .replace(/[٠-٩]/g, function (d) { return d.charCodeAt(0) - 0x0660; })
    .replace(/[۰-۹]/g, function (d) { return d.charCodeAt(0) - 0x06F0; })
    .replace(/٫/g, '.')
    .replace(/[٬,]/g, '');
}

/** يعيد رقماً أو null إن كانت القيمة فارغة أو غير رقمية */
function parseNum_(v) {
  if (typeof v === 'number') return isFinite(v) ? v : null;
  if (v == null) return null;
  var s = toAsciiDigits_(v).replace(/[^\d.\-]+$/, '').trim();
  if (s === '') return null;
  var n = Number(s);
  return isFinite(n) ? n : null;
}

/** يقبل yyyy-mm-dd أو dd/mm/yyyy ويعيد yyyy-mm-dd أو null */
function parseDate_(v) {
  if (v == null || v === '') return null;
  var s = toAsciiDigits_(v).trim();
  var m = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/);
  var y, mo, d;
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else {
    m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})/);
    if (!m) return null;
    d = +m[1]; mo = +m[2]; y = +m[3];
    if (y < 100) y += 2000;
  }
  var t = new Date(Date.UTC(y, mo - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null;
  return t.toISOString().slice(0, 10);
}

function addDays_(date, n) {
  var t = new Date(date + 'T00:00:00Z');
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
function diffDays_(a, b) {
  return Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 86400000);
}
function weekday_(date) { return new Date(date + 'T00:00:00Z').getUTCDay(); }
function r2_(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }
function sum_(arr, f) { return arr.reduce(function (a, x) { return a + (f(x) || 0); }, 0); }
function median_(a) {
  if (!a.length) return null;
  var s = a.slice().sort(function (x, y) { return x - y; });
  var h = Math.floor(s.length / 2);
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
}

/** فهرسة البيانات الخام مرة واحدة لكل طلب */
function buildModel_(db) {
  var M = { settings: db.settings, materials: {}, items: {}, recipes: {}, prices: {}, sales: [], counts: {}, purchases: [] };

  db.materials.forEach(function (x) {
    var k = normName_(x.name);
    if (!k) return;
    M.materials[k] = {
      key: k, name: x.name, unit: x.unit || '', buyUnit: x.buyUnit || x.unit || '',
      factor: x.factor > 0 ? x.factor : 1, price: x.price || 0,
      lead: x.lead != null ? x.lead : 2, safety: x.safety != null ? x.safety : 2,
      waste: x.waste != null ? x.waste : db.settings.defaultWaste, supplier: x.supplier || ''
    };
  });

  function item(name) {
    var k = normName_(name);
    if (!M.items[k]) M.items[k] = { key: k, name: name, category: '', price: 0 };
    return M.items[k];
  }
  db.items.forEach(function (x) {
    if (!normName_(x.name)) return;
    var it = item(x.name);
    it.category = x.category || '';
    it.price = x.price || 0;
  });

  db.recipes.forEach(function (x) {
    var ik = item(x.item).key, mk = normName_(x.material);
    if (!ik || !mk || !x.qty) return;
    (M.recipes[ik] = M.recipes[ik] || []).push({ mk: mk, material: x.material, qty: x.qty });
  });

  db.prices.forEach(function (x) {
    var k = normName_(x.material);
    if (x.date && x.price > 0) (M.prices[k] = M.prices[k] || []).push({ date: x.date, price: x.price });
  });
  Object.keys(M.prices).forEach(function (k) {
    M.prices[k].sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  });

  var costCache = {};
  M.unitCost = function (mk, date) {
    var mat = M.materials[mk];
    if (!mat) return 0;
    var list = M.prices[mk];
    var price = mat.price;
    if (list && list.length) {
      price = list[0].price;
      for (var i = 0; i < list.length && list[i].date <= date; i++) price = list[i].price;
    }
    return price / mat.factor;
  };
  M.itemCost = function (ik, date) {
    var key = ik + '|' + date;
    if (!(key in costCache)) {
      var rec = M.recipes[ik];
      costCache[key] = rec ? sum_(rec, function (l) { return l.qty * M.unitCost(l.mk, date); }) : null;
    }
    return costCache[key];
  };

  db.sales.forEach(function (x) {
    if (!x.date || !x.item) return;
    var it = item(x.item);
    var qty = x.qty || 0;
    var amount = x.amount != null ? x.amount : qty * it.price;
    var unit = M.itemCost(it.key, x.date);
    M.sales.push({ date: x.date, ik: it.key, qty: qty, amount: amount, cost: unit == null ? 0 : unit * qty, hasRecipe: unit != null });
  });

  db.counts.forEach(function (x) {
    var k = normName_(x.material);
    if (!x.date || x.qty == null || !M.materials[k]) return;
    (M.counts[k] = M.counts[k] || {})[x.date] = x.qty;
  });
  Object.keys(M.counts).forEach(function (k) {
    M.counts[k] = Object.keys(M.counts[k]).sort().map(function (d) { return { date: d, qty: M.counts[k][d] }; });
  });

  db.purchases.forEach(function (x) {
    var k = normName_(x.material);
    if (!x.date || !x.qty || !M.materials[k]) return;
    M.purchases.push({ date: x.date, mk: k, qty: x.qty, total: x.total || 0, supplier: x.supplier || '' });
  });
  M.purchases.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });

  // الاستهلاك النظري اليومي لكل خامة
  M.use = {};
  M.sales.forEach(function (s) {
    (M.recipes[s.ik] || []).forEach(function (l) {
      var u = M.use[l.mk] = M.use[l.mk] || {};
      u[s.date] = (u[s.date] || 0) + l.qty * s.qty;
    });
  });

  var dates = M.sales.map(function (s) { return s.date; });
  dates.sort();
  M.firstSale = dates[0] || null;
  M.lastSale = dates[dates.length - 1] || null;
  var all = dates.concat(M.purchases.map(function (p) { return p.date; }));
  Object.keys(M.counts).forEach(function (k) { M.counts[k].forEach(function (c) { all.push(c.date); }); });
  all.sort();
  M.asOf = all[all.length - 1] || null;
  return M;
}

/** استهلاك خامة في الفترة (from, to] إن كان exclusive أو [from, to] */
function useBetween_(M, mk, from, to, exclusive) {
  var u = M.use[mk] || {}, t = 0;
  for (var d in u) if ((exclusive ? d > from : d >= from) && d <= to) t += u[d];
  return t;
}

function itemStats_(M, from, to) {
  var by = {};
  M.sales.forEach(function (s) {
    if (s.date < from || s.date > to) return;
    var r = by[s.ik] = by[s.ik] || { name: M.items[s.ik].name, category: M.items[s.ik].category || 'غير مصنف', qty: 0, amount: 0, cost: 0, hasRecipe: s.hasRecipe };
    r.qty += s.qty; r.amount += s.amount; r.cost += s.cost;
  });
  return Object.keys(by).map(function (k) {
    var r = by[k];
    r.profit = r.hasRecipe ? r2_(r.amount - r.cost) : null;
    r.margin = r.hasRecipe && r.amount ? r2_((r.amount - r.cost) / r.amount * 100) : null;
    r.amount = r2_(r.amount); r.cost = r2_(r.cost); r.qty = r2_(r.qty);
    return r;
  }).sort(function (a, b) { return b.amount - a.amount; });
}

/** الإيراد والتكلفة والربح. مبيعات الأصناف بدون وصفة لا تدخل في الربح */
function totals_(M, from, to) {
  var t = { amount: 0, qty: 0, cost: 0, uncosted: 0 };
  M.sales.forEach(function (s) {
    if (s.date < from || s.date > to) return;
    t.amount += s.amount; t.qty += s.qty; t.cost += s.cost;
    if (!s.hasRecipe) t.uncosted += s.amount;
  });
  var costed = t.amount - t.uncosted;
  return {
    amount: r2_(t.amount), qty: r2_(t.qty), cost: r2_(t.cost), uncosted: r2_(t.uncosted),
    profit: r2_(costed - t.cost), margin: costed ? r2_((costed - t.cost) / costed * 100) : null
  };
}

function dailyReport_(M, date) {
  date = date || M.lastSale;
  if (!date) return { date: null };
  var items = itemStats_(M, date, date);
  var cats = {};
  items.forEach(function (i) { cats[i.category] = (cats[i.category] || 0) + i.amount; });
  var prev = addDays_(date, -1), week = addDays_(date, -7);
  return {
    date: date, totals: totals_(M, date, date), items: items,
    categories: Object.keys(cats).map(function (c) { return { name: c, amount: r2_(cats[c]) }; }).sort(function (a, b) { return b.amount - a.amount; }),
    prevDay: totals_(M, prev, prev), lastWeek: totals_(M, week, week)
  };
}

function periodKey_(date, type, weekStart) {
  if (type === 'day') return date;
  if (type === 'month') return date.slice(0, 7);
  return addDays_(date, -((weekday_(date) - weekStart + 7) % 7));
}

function periods_(M, type) {
  var by = {};
  function get(k) { return by[k] = by[k] || { key: k, amount: 0, qty: 0, cost: 0, uncosted: 0, waste: 0, days: {} }; }
  M.sales.forEach(function (s) {
    var r = get(periodKey_(s.date, type, M.settings.weekStart));
    r.amount += s.amount; r.qty += s.qty; r.cost += s.cost; r.days[s.date] = 1;
    if (!s.hasRecipe) r.uncosted += s.amount;
  });
  // تكلفة الهالك تُسجل في فترة تاريخ الجرد الذي كشفها
  if (type !== 'day') wastePeriods_(M).forEach(function (w) {
    var k = periodKey_(w.to, type, M.settings.weekStart);
    if (by[k]) by[k].waste += w.variance * w.unitCost;
  });
  return Object.keys(by).sort().map(function (k) {
    var r = by[k], profit = r.amount - r.uncosted - r.cost;
    return {
      key: k, days: Object.keys(r.days).length, amount: r2_(r.amount), qty: r2_(r.qty), cost: r2_(r.cost),
      profit: r2_(profit), waste: type === 'day' ? null : r2_(r.waste), net: type === 'day' ? null : r2_(profit - r.waste)
    };
  });
}

/** هندسة القائمة: الشعبية مقابل هامش الربح للوحدة */
function classify_(M, from, to) {
  var items = itemStats_(M, from, to);
  var costed = items.filter(function (i) { return i.hasRecipe && i.qty > 0; });
  var qty = sum_(costed, function (i) { return i.qty; });
  var avgMargin = qty ? sum_(costed, function (i) { return i.profit; }) / qty : 0;
  var popLimit = costed.length ? qty * 0.7 / costed.length : 0;
  var total = sum_(items, function (i) { return i.amount; }), acc = 0;
  items.forEach(function (i) {
    i.abc = !total ? 'C' : acc / total < 0.7 ? 'A' : acc / total < 0.9 ? 'B' : 'C';
    acc += i.amount;
    if (!i.hasRecipe || i.qty <= 0) { i.cls = 'none'; i.unitProfit = null; return; }
    i.unitProfit = r2_(i.profit / i.qty);
    var pop = i.qty >= popLimit, rich = i.profit / i.qty >= avgMargin;
    i.cls = pop && rich ? 'star' : pop ? 'horse' : rich ? 'puzzle' : 'dog';
  });
  return { from: from, to: to, items: items, avgMargin: r2_(avgMargin), popLimit: r2_(popLimit) };
}

function consumption_(M, from, to) {
  return Object.keys(M.materials).map(function (k) {
    var m = M.materials[k], u = M.use[k] || {}, qty = 0, cost = 0;
    for (var d in u) if (d >= from && d <= to) { qty += u[d]; cost += u[d] * M.unitCost(k, d); }
    var days = M.lastSale ? Math.max(1, diffDays_(from > M.firstSale ? from : M.firstSale, to < M.lastSale ? to : M.lastSale) + 1) : 1;
    return { name: m.name, unit: m.unit, qty: r2_(qty), daily: r2_(qty / days), cost: r2_(cost) };
  }).filter(function (r) { return r.qty > 0; }).sort(function (a, b) { return b.cost - a.cost; });
}

/** كل فترة بين جردين متتاليين: الفعلي = أول المدة + المشتريات - آخر المدة */
function wastePeriods_(M) {
  if (M._waste) return M._waste;
  var out = [];
  Object.keys(M.counts).forEach(function (k) {
    var c = M.counts[k], m = M.materials[k];
    for (var i = 1; i < c.length; i++) {
      var from = c[i - 1].date, to = c[i].date;
      var bought = sum_(M.purchases, function (p) { return p.mk === k && p.date > from && p.date <= to ? p.qty * m.factor : 0; });
      var theo = useBetween_(M, k, from, to, true);
      var actual = c[i - 1].qty + bought - c[i].qty;
      out.push({ mk: k, from: from, to: to, opening: c[i - 1].qty, bought: bought, closing: c[i].qty, theo: theo, actual: actual, variance: actual - theo, unitCost: M.unitCost(k, to) });
    }
  });
  M._waste = out;
  return out;
}

function waste_(M, from, to) {
  var periods = wastePeriods_(M);
  return Object.keys(M.materials).map(function (k) {
    var m = M.materials[k];
    var all = periods.filter(function (p) { return p.mk === k; });
    var list = all.filter(function (p) { return p.to >= from && p.to <= to; });
    if (!list.length) return null;
    var theo = sum_(list, function (p) { return p.theo; });
    var actual = sum_(list, function (p) { return p.actual; });
    var variance = actual - theo;
    var pct = theo > 0 ? variance / theo * 100 : null;
    var history = all.filter(function (p) { return p.theo > 0 && p.variance >= 0; }).map(function (p) { return p.variance / p.theo * 100; });
    var suggested = history.length >= 3 ? Math.min(15, median_(history)) : null;
    var excess = Math.max(0, variance - theo * m.waste / 100);
    var status = pct == null ? 'nouse' : pct < -1 ? 'check' : pct > m.waste ? 'high' : 'ok';
    return {
      name: m.name, unit: m.unit, periods: list.length, theo: r2_(theo), actual: r2_(actual), variance: r2_(variance),
      pct: pct == null ? null : r2_(pct), allowed: m.waste, suggested: suggested == null ? null : r2_(suggested),
      cost: r2_(sum_(list, function (p) { return p.variance * p.unitCost; })),
      excessCost: r2_(excess * M.unitCost(k, M.asOf)), status: status
    };
  }).filter(Boolean).sort(function (a, b) { return b.excessCost - a.excessCost; });
}

/** متوسط الاستهلاك وتوقع الأيام السبعة القادمة حسب يوم الأسبوع */
function demand_(M, mk) {
  var u = M.use[mk] || {};
  if (!M.lastSale) return { daily: 0, next7: 0 };
  var end = M.lastSale;
  var start = addDays_(end, -(M.settings.forecastDays - 1));
  if (start < M.firstSale) start = M.firstSale;
  var n = diffDays_(start, end) + 1, byDay = [0, 0, 0, 0, 0, 0, 0], cnt = [0, 0, 0, 0, 0, 0, 0], total = 0, recent = 0;
  var recentStart = addDays_(end, -13);
  for (var i = 0; i < n; i++) {
    var d = addDays_(start, i), q = u[d] || 0, w = weekday_(d);
    byDay[w] += q; cnt[w]++; total += q;
    if (d >= recentStart) recent += q;
  }
  var daily = total / n;
  var trend = 1;
  if (n >= 21 && daily > 0) trend = Math.max(0.7, Math.min(1.3, (recent / 14) / daily));
  var next7 = 0;
  for (var j = 1; j <= 7; j++) {
    var wd = weekday_(addDays_(end, j));
    next7 += (cnt[wd] ? byDay[wd] / cnt[wd] : daily) * trend;
  }
  return { daily: daily, next7: next7 };
}

function stock_(M) {
  var order = { out: 0, low: 1, near: 2, ok: 3 };
  return Object.keys(M.materials).map(function (k) {
    var m = M.materials[k], c = M.counts[k];
    var last = c && c.length ? c[c.length - 1] : null;
    var from = last ? last.date : '0000';
    var bought = sum_(M.purchases, function (p) { return p.mk === k && p.date > from ? p.qty * m.factor : 0; });
    var used = useBetween_(M, k, from, '9999', true);
    var stock = (last ? last.qty : 0) + bought - used;
    var dem = demand_(M, k);
    var daily = dem.next7 / 7 * (1 + m.waste / 100);
    var cover = daily > 0 ? Math.max(0, stock) / daily : null;
    var reorder = daily * (m.lead + m.safety);
    var tracked = !!last || bought > 0 || used > 0;
    var status = !tracked ? 'ok' : stock <= 0 ? 'out' : daily > 0 && stock <= reorder ? 'low' : daily > 0 && stock <= reorder + daily * 3 ? 'near' : 'ok';
    var need = daily * (m.lead + m.safety + M.settings.coverDays) - Math.max(0, stock);
    var suggest = status !== 'ok' && need > 0 ? Math.ceil(need / m.factor - 1e-9) : 0;
    return {
      name: m.name, unit: m.unit, buyUnit: m.buyUnit, stock: r2_(stock), daily: r2_(daily), cover: cover == null ? null : r2_(cover),
      reorder: r2_(reorder), status: status, suggest: suggest, suggestCost: r2_(suggest * M.unitCost(k, M.asOf || '9999') * m.factor),
      lastCount: last ? last.date : null, tracked: tracked, supplier: m.supplier, value: r2_(Math.max(0, stock) * M.unitCost(k, M.asOf || '9999'))
    };
  }).sort(function (a, b) { return order[a.status] - order[b.status] || (a.cover == null ? 1e9 : a.cover) - (b.cover == null ? 1e9 : b.cover); });
}

function purchasing_(M) {
  var stock = {};
  stock_(M).forEach(function (s) { stock[normName_(s.name)] = s; });
  var rows = Object.keys(M.materials).map(function (k) {
    var m = M.materials[k];
    var list = M.purchases.filter(function (p) { return p.mk === k; });
    var dates = [];
    list.forEach(function (p) { if (dates.indexOf(p.date) < 0) dates.push(p.date); });
    var interval = dates.length > 1 ? diffDays_(dates[0], dates[dates.length - 1]) / (dates.length - 1) : null;
    var priced = list.filter(function (p) { return p.total > 0; });
    var first = priced.length ? priced[0].total / priced[0].qty : null;
    var last = priced.length ? priced[priced.length - 1].total / priced[priced.length - 1].qty : null;
    var sup = {};
    list.forEach(function (p) { if (p.supplier) sup[p.supplier] = (sup[p.supplier] || 0) + 1; });
    var mainSup = Object.keys(sup).sort(function (a, b) { return sup[b] - sup[a]; })[0] || m.supplier;
    var dem = demand_(M, k), factor = 1 + m.waste / 100;
    var have = Math.max(0, stock[k].stock);
    var buy30 = Math.ceil(Math.max(0, dem.next7 / 7 * 30 * factor - have) / m.factor - 1e-9);
    return {
      name: m.name, unit: m.unit, buyUnit: m.buyUnit, orders: dates.length,
      qty: r2_(sum_(list, function (p) { return p.qty; })), spend: r2_(sum_(list, function (p) { return p.total; })),
      avgQty: dates.length ? r2_(sum_(list, function (p) { return p.qty; }) / dates.length) : null,
      interval: interval == null ? null : r2_(interval),
      lastDate: dates.length ? dates[dates.length - 1] : null,
      nextDate: interval ? addDays_(dates[dates.length - 1], Math.round(interval)) : null,
      lastPrice: last == null ? null : r2_(last),
      priceChange: first ? r2_((last - first) / first * 100) : null,
      supplier: mainSup, use7: r2_(dem.next7 * factor), buy30: buy30,
      cost30: r2_(buy30 * M.unitCost(k, M.asOf || '9999') * m.factor)
    };
  }).sort(function (a, b) { return b.spend - a.spend || b.cost30 - a.cost30; });
  var months = {};
  M.purchases.forEach(function (p) { var k = p.date.slice(0, 7); months[k] = (months[k] || 0) + p.total; });
  return { rows: rows, months: Object.keys(months).sort().map(function (k) { return { key: k, amount: r2_(months[k]) }; }) };
}

/**
 * اقتراح سعر البيع بحيث لا تتجاوز تكلفة الخامات النسبة المستهدفة من السعر.
 * يقارن تكلفة اليوم بتكلفة ما قبل ٦٠ يوماً ليوضح سبب الاقتراح.
 */
function priceSuggestions_(M, today) {
  var target = M.settings.targetCost, step = M.settings.priceStep;
  var before = addDays_(today, -60);
  var rows = Object.keys(M.recipes).map(function (k) {
    var it = M.items[k], lines = M.recipes[k];
    var complete = lines.every(function (l) { return M.unitCost(l.mk, today) > 0; });
    var cost = M.itemCost(k, today), old = M.itemCost(k, before);
    var drivers = lines.map(function (l) {
      var was = M.unitCost(l.mk, before), now = M.unitCost(l.mk, today);
      return was > 0 && now > was * 1.005 ? { name: M.materials[l.mk].name, pct: r2_((now - was) / was * 100) } : null;
    }).filter(Boolean).sort(function (a, b) { return b.pct - a.pct; });
    var ratio = complete && it.price > 0 ? cost / it.price * 100 : null;
    var change = complete && old > 0 ? (cost - old) / old * 100 : null;
    var suggested = complete && cost > 0 ? Math.ceil(cost / (target / 100) / step - 1e-9) * step : null;
    // هامش سماح نقطتين حتى لا يظهر اقتراح بسبب فرق ضئيل
    var status = !complete ? 'incomplete' : !(it.price > 0) ? 'unpriced' : ratio > target + 2 ? 'raise' : change >= 5 ? 'watch' : 'ok';
    return {
      name: it.name, price: it.price || null, cost: complete ? r2_(cost) : null, ratio: ratio == null ? null : r2_(ratio),
      change: change == null ? null : r2_(change), drivers: drivers,
      suggested: status === 'raise' || status === 'unpriced' ? suggested : null, status: status
    };
  });
  var order = { raise: 0, unpriced: 1, incomplete: 2, watch: 3, ok: 4 };
  rows.sort(function (a, b) { return order[a.status] - order[b.status] || (b.ratio || 0) - (a.ratio || 0); });
  return { target: target, step: step, rows: rows };
}

/** مشاكل في البيانات تؤثر على دقة التقارير */
function quality_(M) {
  var noRecipe = {}, missing = {}, noPrice = [];
  M.sales.forEach(function (s) { if (!s.hasRecipe) noRecipe[M.items[s.ik].name] = 1; });
  Object.keys(M.recipes).forEach(function (ik) {
    M.recipes[ik].forEach(function (l) { if (!M.materials[l.mk]) missing[l.material] = 1; });
  });
  Object.keys(M.materials).forEach(function (k) {
    if (!(M.materials[k].price > 0) && !M.prices[k]) noPrice.push(M.materials[k].name);
  });
  return { noRecipe: Object.keys(noRecipe), missingMaterials: Object.keys(missing), noPrice: noPrice };
}

function dashboard_(M) {
  var day = M.lastSale;
  if (!day) return { empty: true, quality: quality_(M) };
  var month = day.slice(0, 7) + '-01';
  var week = periodKey_(day, 'week', M.settings.weekStart);
  var stock = stock_(M);
  return {
    date: day,
    today: totals_(M, day, day), week: totals_(M, week, day), month: totals_(M, month, day),
    trend: periods_(M, 'day').slice(-30),
    top: itemStats_(M, addDays_(day, -29), day).slice(0, 5),
    alerts: stock.filter(function (s) { return s.status !== 'ok'; }),
    highWaste: waste_(M, addDays_(day, -29), '9999').filter(function (w) { return w.status === 'high' || w.status === 'check'; }),
    stockValue: r2_(sum_(stock, function (s) { return s.value; })),
    quality: quality_(M)
  };
}
