// Standalone mode: stand-ins for the Google services, with data kept in this browser (localStorage).
var LOCAL_MODE = true;
var STORE = 'cairokka-data-v1';
var FAKE = { sheets: {}, props: {}, cache: {} };

function fakeSheet(saved) {
  var data = saved || [], maxRows = Math.max(1000, data.length);
  function range(r, c, nr, nc) {
    nr = nr || 1; nc = nc || 1;
    var api = {
      setValues: function (v) {
        for (var i = 0; i < nr; i++) { var row = data[r - 1 + i] = data[r - 1 + i] || []; for (var j = 0; j < nc; j++) row[c - 1 + j] = v[i][j]; }
        return api;
      },
      getValues: function () {
        var out = [];
        for (var i = 0; i < nr; i++) { var row = []; for (var j = 0; j < nc; j++) { var x = (data[r - 1 + i] || [])[c - 1 + j]; row.push(x === undefined ? '' : x); } out.push(row); }
        return out;
      },
      clearContent: function () { for (var i = 0; i < nr; i++) if (data[r - 1 + i]) for (var j = 0; j < nc; j++) data[r - 1 + i][c - 1 + j] = ''; return api; },
      setNumberFormat: function () { return api; }, setFontWeight: function () { return api; },
      setBackground: function () { return api; }, setFontColor: function () { return api; }
    };
    return api;
  }
  return {
    data: data, getRange: range, setRightToLeft: function () {}, setFrozenRows: function () {},
    getMaxRows: function () { return maxRows; }, insertRowsAfter: function (at, n) { maxRows += n; },
    getLastRow: function () {
      for (var i = data.length; i > 0; i--) if (data[i - 1] && data[i - 1].some(function (v) { return v !== '' && v != null; })) return i;
      return 0;
    }
  };
}
var SpreadsheetApp = {
  getActiveSpreadsheet: function () {
    return {
      getSheetByName: function (n) { return FAKE.sheets[n] || null; },
      insertSheet: function (n) { return FAKE.sheets[n] = fakeSheet(); },
      getSpreadsheetTimeZone: function () { return 'Africa/Cairo'; }
    };
  }
};
var PropertiesService = { getScriptProperties: function () { return { getProperty: function (k) { return FAKE.props[k] || null; }, setProperty: function (k, v) { FAKE.props[k] = v; } }; } };
var LockService = { getScriptLock: function () { return { waitLock: function () {}, releaseLock: function () {} }; } };
var CacheService = { getScriptCache: function () { return {
  get: function (k) { var e = FAKE.cache[k]; return e && e.until > Date.now() ? e.value : null; },
  put: function (k, v, seconds) { FAKE.cache[k] = { value: v, until: Date.now() + seconds * 1000 }; },
  remove: function (k) { delete FAKE.cache[k]; }
}; } };
var Utilities = {
  // اليوم حسب توقيت الجهاز
  formatDate: function (d, tz, format) { var iso = new Date(d - d.getTimezoneOffset() * 60000).toISOString(); return format === 'HH:mm' ? iso.slice(11, 16) : iso.slice(0, 10); },
  getUuid: function () { return Array.from(crypto.getRandomValues(new Uint8Array(16)), function (b) { return b.toString(16).padStart(2, '0'); }).join(''); },
  computeDigest: function (alg, text) { return sha256_(new TextEncoder().encode(text)); },
  base64Encode: function (bytes) { return btoa(String.fromCharCode.apply(null, bytes)); },
  DigestAlgorithm: { SHA_256: 'SHA_256' }, Charset: { UTF_8: 'UTF_8' }
};
var MailApp = { sendEmail: function () { throw new Error('إرسال البريد متاح في النسخة المشتركة فقط'); } };

/* SHA-256 */
var SHA_K = [], SHA_H = [];
(function () {
  function frac(x) { return ((x - Math.floor(x)) * 4294967296) >>> 0; }
  for (var n = 2; SHA_K.length < 64; n++) {
    var prime = true;
    for (var d = 2; d * d <= n; d++) if (n % d === 0) { prime = false; break; }
    if (!prime) continue;
    if (SHA_H.length < 8) SHA_H.push(frac(Math.sqrt(n)));
    SHA_K.push(frac(Math.cbrt(n)));
  }
})();
function sha256_(bytes) {
  var len = bytes.length, total = ((len + 72) >> 6) << 6;
  var buf = new Uint8Array(total); buf.set(bytes); buf[len] = 0x80;
  var view = new DataView(buf.buffer);
  view.setUint32(total - 8, Math.floor(len / 536870912)); view.setUint32(total - 4, (len * 8) >>> 0);
  var H = SHA_H.slice(), w = new Array(64);
  function rot(x, n) { return (x >>> n) | (x << (32 - n)); }
  for (var off = 0; off < total; off += 64) {
    for (var i = 0; i < 64; i++) {
      if (i < 16) w[i] = view.getUint32(off + i * 4);
      else {
        var x = w[i - 15], y = w[i - 2];
        w[i] = (w[i - 16] + (rot(x, 7) ^ rot(x, 18) ^ (x >>> 3)) + w[i - 7] + (rot(y, 17) ^ rot(y, 19) ^ (y >>> 10))) | 0;
      }
    }
    var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
    for (var j = 0; j < 64; j++) {
      var t1 = (h + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + SHA_K[j] + w[j]) | 0;
      var t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H = [a, b, c, d, e, f, g, h].map(function (v, k) { return (H[k] + v) | 0; });
  }
  var out = [];
  H.forEach(function (v) { out.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255); });
  return out;
}

/* ---------- الحفظ في المتصفح ---------- */
function snapshot_() {
  var sheets = {};
  Object.keys(FAKE.sheets).forEach(function (n) { sheets[n] = FAKE.sheets[n].data.slice(0, FAKE.sheets[n].getLastRow()); });
  return { sheets: sheets, props: FAKE.props };
}
function load_(saved) {
  var sheets = {};
  Object.keys(saved.sheets).forEach(function (n) { sheets[n] = fakeSheet(saved.sheets[n]); });
  FAKE.sheets = sheets; FAKE.props = saved.props || {};
}
function persist_() {
  try { localStorage.setItem(STORE, JSON.stringify(snapshot_())); }
  catch (e) { throw new Error('تعذر الحفظ في المتصفح: المساحة ممتلئة أو التخزين معطل'); }
}
(function () {
  var raw = localStorage.getItem(STORE);
  if (raw) load_(JSON.parse(raw));
})();

/** النسخة الاحتياطية لا تشمل كلمات المرور */
function localBackup() {
  var copy = JSON.parse(JSON.stringify(snapshot_()));
  delete copy.props.AUTH;
  return JSON.stringify(copy);
}
function localRestore(text) {
  var data = JSON.parse(text);
  if (!data || typeof data.sheets !== 'object') throw new Error('invalid');
  var auth = FAKE.props.AUTH;
  load_(data);
  FAKE.props.AUTH = auth;
  persist_();
}

function localRequest(req) {
  return new Promise(function (resolve, reject) {
    setTimeout(function () {
      var before = JSON.stringify(snapshot_());
      try {
        seedPrices_();
        var out = handle_(JSON.parse(JSON.stringify(req)));
        if (JSON.stringify(snapshot_()) !== before) persist_();
        resolve(out === undefined ? null : JSON.parse(JSON.stringify(out)));
      } catch (e) { load_(JSON.parse(before)); reject(e); }
    }, 10);
  });
}


