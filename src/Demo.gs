/** بيانات تجريبية: 75 يوماً تنتهي أمس */
function demoData_(today) {
  var seed = 7;
  function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }

  // name, unit, buyUnit, factor, price, lead, safety, waste, supplier
  var mats = [
    ['بن إسبريسو', 'جم', 'كجم', 1000, 850, 3, 2, 3, 'محمصة النيل'],
    ['بن تركي', 'جم', 'كجم', 1000, 620, 3, 2, 3, 'محمصة النيل'],
    ['لبن', 'مل', 'لتر', 1000, 42, 1, 1, 5, 'ألبان الوادي'],
    ['سكر', 'جم', 'كجم', 1000, 36, 2, 3, 2, 'تموين القاهرة'],
    ['شاي فتلة', 'فتلة', 'علبة 100', 100, 120, 2, 4, 1, 'تموين القاهرة'],
    ['صوص شوكولاتة', 'مل', 'عبوة 2 لتر', 2000, 390, 4, 3, 4, 'سويت سبلاي'],
    ['كوب ورقي', 'كوب', 'كرتونة 500', 500, 600, 5, 3, 2, 'باك مصر'],
    ['ثلج', 'جم', 'كيس 5 كجم', 5000, 30, 1, 1, 10, 'ثلج المدينة'],
    ['برتقال', 'جم', 'كجم', 1000, 22, 1, 1, 8, 'سوق العبور'],
    ['كرواسون', 'قطعة', 'قطعة', 1, 24, 1, 1, 4, 'مخبز الحي'],
    ['تشيز كيك', 'قطعة', 'تورتة 12 قطعة', 12, 540, 2, 1, 3, 'مخبز الحي']
  ];
  var menu = [
    ['إسبريسو', 'مشروبات ساخنة', 50, 16, [['بن إسبريسو', 9], ['كوب ورقي', 1]]],
    ['قهوة تركي', 'مشروبات ساخنة', 45, 30, [['بن تركي', 10], ['سكر', 6]]],
    ['كابتشينو', 'مشروبات ساخنة', 75, 28, [['بن إسبريسو', 18], ['لبن', 150], ['كوب ورقي', 1]]],
    ['لاتيه', 'مشروبات ساخنة', 80, 22, [['بن إسبريسو', 18], ['لبن', 220], ['كوب ورقي', 1]]],
    ['موكا', 'مشروبات ساخنة', 90, 8, [['بن إسبريسو', 18], ['لبن', 180], ['صوص شوكولاتة', 30], ['كوب ورقي', 1]]],
    ['آيس لاتيه', 'مشروبات باردة', 85, 18, [['بن إسبريسو', 18], ['لبن', 180], ['ثلج', 150], ['كوب ورقي', 1]]],
    ['عصير برتقال', 'مشروبات باردة', 60, 10, [['برتقال', 450], ['سكر', 10], ['كوب ورقي', 1]]],
    ['شاي', 'مشروبات ساخنة', 30, 20, [['شاي فتلة', 1], ['سكر', 12]]],
    ['كرواسون', 'مخبوزات وحلويات', 55, 12, [['كرواسون', 1]]],
    ['تشيز كيك', 'مخبوزات وحلويات', 95, 6, [['تشيز كيك', 1]]]
  ];

  var out = { sales: [], items: [], materials: [], recipes: [], prices: [], counts: [], purchases: [] };
  var mat = {}, stock = {};
  mats.forEach(function (m) {
    out.materials.push({ name: m[0], unit: m[1], buyUnit: m[2], factor: m[3], price: m[4], lead: m[5], safety: m[6], waste: m[7], supplier: m[8] });
    mat[m[0]] = out.materials[out.materials.length - 1];
    out.prices.push({ date: addDays_(today, -80), material: m[0], price: r2_(m[4] * 0.94) });
    stock[m[0]] = 0;
  });
  var daily = {};
  menu.forEach(function (i) {
    out.items.push({ name: i[0], category: i[1], price: i[2] });
    i[4].forEach(function (l) {
      out.recipes.push({ item: i[0], material: l[0], qty: l[1] });
      daily[l[0]] = (daily[l[0]] || 0) + l[1] * i[3];
    });
  });

  function buy(name, date, packs) {
    var m = mat[name], recent = diffDays_(date, today) < 35;
    var price = recent ? m.price : r2_(m.price * 0.94);
    out.purchases.push({ date: date, material: name, qty: packs, total: r2_(packs * price), supplier: m.supplier });
    stock[name] += packs * m.factor;
  }

  var start = addDays_(today, -75);
  mats.forEach(function (m) {
    stock[m[0]] = Math.ceil(daily[m[0]] * 10 / m[3]) * m[3];
    out.counts.push({ date: addDays_(start, -1), material: m[0], qty: stock[m[0]] });
  });

  for (var d = 0; d < 75; d++) {
    var date = addDays_(start, d), wd = weekday_(date);
    var busy = (wd === 4 || wd === 5) ? 1.35 : 1;
    var used = {};
    menu.forEach(function (i) {
      var qty = Math.max(0, Math.round(i[3] * busy * (0.75 + rnd() * 0.5)));
      out.sales.push({ date: date, item: i[0], qty: qty, amount: qty * i[2] });
      i[4].forEach(function (l) { used[l[0]] = (used[l[0]] || 0) + l[1] * qty; });
    });
    mats.forEach(function (m) {
      var name = m[0];
      var extra = name === 'لبن' ? 0.09 : m[7] / 100 * (0.3 + rnd() * 0.9);
      stock[name] = Math.max(0, stock[name] - (used[name] || 0) * (1 + extra));
      // آخر أيام بدون شراء لبعض الخامات حتى تظهر تنبيهات النقص
      var hold = d >= 68 && (name === 'بن إسبريسو' || name === 'كوب ورقي' || name === 'صوص شوكولاتة');
      var min = daily[name] * (m[5] + m[6] + 1);
      if (!hold && stock[name] < min) buy(name, date, Math.ceil((daily[name] * 10) / m[3]));
    });
    if (wd === 5 || d === 74) {
      mats.forEach(function (m) { out.counts.push({ date: date, material: m[0], qty: Math.round(stock[m[0]]) }); });
    }
  }
  return out;
}
