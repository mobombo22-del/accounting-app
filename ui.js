/* ==========================================================================
   برنامج المحاسبة — ui.js
   الهيكل العام: التوجيه، التابات، النوافذ، الصفحة الرئيسية، الإعدادات والنسخ.
   ========================================================================== */
(function (g) {
  'use strict';
  var App = g.App;
  var UI = App.UI = {
    d: null,
    route: { view: 'home', id: null },
    views: {},
    mounts: {},
    _toastTimer: null
  };
  var esc = App.esc;

  var TABS = [
    { v: 'home', t: 'الرئيسية' },
    { v: 'invoices', t: 'الفواتير' },
    { v: 'items', t: 'المخزون' },
    { v: 'cash', t: 'الخزينة' },
    { v: 'partners', t: 'العملاء والموردون' },
    { v: 'expenses', t: 'المصروفات' },
    { v: 'entries', t: 'القيود' },
    { v: 'reports', t: 'التقارير' },
    { v: 'settings', t: 'الإعدادات' }
  ];

  /* ------------------------------- التشغيل ------------------------------- */

  UI.init = function () {
    var self = this;
    self.d = App.load();
    self.save();
    window.addEventListener('hashchange', function () { self.parseHash(); self.render(); });
    document.addEventListener('click', function (e) { self.onClick(e); });
    self.parseHash();
    self.render();
  };

  UI.save = function () {
    if (!App.save(this.d)) this.toast('تعذّر الحفظ في المتصفح', true);
  };

  UI.parseHash = function () {
    var h = String(location.hash || '').replace(/^#\/?/, '');
    var parts = h.split('/').filter(Boolean);
    if (!parts.length) { this.route = { view: 'home', id: null }; return; }
    var view = parts[0];
    var id = parts[1] ? decodeURIComponent(parts[1]) : null;
    this.route = { view: this.views[view] ? view : 'home', id: id };
  };

  UI.go = function (view, id) {
    var h = '#/' + view + (id ? '/' + encodeURIComponent(id) : '');
    if (location.hash === h) { this.parseHash(); this.render(); }
    else location.hash = h;
  };

  UI.render = function () {
    var self = this;
    var d = self.d;
    var hc = document.getElementById('hdr-company');
    if (hc) hc.textContent = (d.company && d.company.name) || 'moragab';
    var bar = document.getElementById('sample-bar');
    if (bar) bar.hidden = !d.settings.sample;

    var tabs = document.getElementById('tabs');
    if (tabs) {
      tabs.innerHTML = TABS.map(function (t) {
        var on = (self.route.view === t.v) ? ' on' : '';
        return '<button class="tab' + on + '" data-act="go" data-view="' + t.v + '">' + esc(t.t) + '</button>';
      }).join('');
    }

    var main = document.getElementById('view');
    var fn = self.views[self.route.view] || self.views.home;
    try {
      main.innerHTML = '<div id="page">' + fn.call(self) + '</div>';
    } catch (err) {
      main.innerHTML = '<div class="card"><h2>حصل خطأ</h2><p class="muted">' + esc(err.message) + '</p></div>';
      console.error(err);
    }
    var mount = self.mounts[self.route.view];
    if (mount) { try { mount.call(self); } catch (e) { console.error(e); } }
    try { window.scrollTo(0, 0); } catch (e) { /* ignore */ }
  };

  /* ------------------------------ الأحداث ------------------------------ */

  UI.onClick = function (e) {
    var el = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!el) return;
    var act = el.getAttribute('data-act');
    var self = this;
    switch (act) {
      case 'go': self.go(el.getAttribute('data-view'), el.getAttribute('data-id') || null); break;
      case 'back': if (history.length > 1) history.back(); else self.go('home'); break;
      case 'close-modal': self.closeSheet(); break;
      case 'print': window.print(); break;
      case 'clear-sample': self.clearSample(); break;
      case 'copy': self.copyText(el.getAttribute('data-src') ? document.getElementById(el.getAttribute('data-src')).value : ''); break;
      case 'share-wa': self.shareWa(el.getAttribute('data-src') ? document.getElementById(el.getAttribute('data-src')).value : ''); break;
      case 'noop': break;
      default: break;
    }
  };

  UI.onModalBg = function (e) {
    if (e.target && e.target.hasAttribute && e.target.hasAttribute('data-modal')) this.closeSheet();
  };

  /* ------------------------------ أدوات UI ------------------------------ */

  UI.toast = function (msg, isErr) {
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.className = 'toast' + (isErr ? ' err' : '');
    t.hidden = false;
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(function () { t.hidden = true; }, 2800);
  };

  UI.fieldHTML = function (f, values) {
    var v = values && values[f.k] != null ? values[f.k] : (f.def != null ? f.def : '');
    var name = ' name="' + esc(f.k) + '"';
    var req = f.req ? ' required' : '';
    var label = '<label for="f_' + esc(f.k) + '">' + esc(f.label) + (f.req ? ' *' : '') + '</label>';
    var input = '';
    if (f.type === 'select') {
      input = '<select class="input" id="f_' + esc(f.k) + '"' + name + req + '>' +
        (f.options || []).map(function (o) {
          var val = (typeof o === 'string') ? o : o.v;
          var txt = (typeof o === 'string') ? o : o.t;
          var sel = String(val) === String(v) ? ' selected' : '';
          return '<option value="' + esc(val) + '"' + sel + '>' + esc(txt) + '</option>';
        }).join('') + '</select>';
    } else if (f.type === 'textarea') {
      input = '<textarea class="input" id="f_' + esc(f.k) + '"' + name + req + '>' + esc(v) + '</textarea>';
    } else if (f.type === 'checkbox') {
      return '<div class="field"><label style="display:flex;gap:8px;align-items:center">' +
        '<input type="checkbox" id="f_' + esc(f.k) + '"' + name + (v ? ' checked' : '') + ' style="width:22px;height:22px"> ' +
        esc(f.label) + '</label></div>';
    } else {
      var type = f.type === 'number' ? 'number' : (f.type === 'date' ? 'date' : 'text');
      var step = f.type === 'number' ? ' step="' + (f.step || '0.01') + '" inputmode="decimal"' : '';
      var cls = 'input' + (f.type === 'number' ? ' num' : '');
      input = '<input class="' + cls + '" type="' + type + '" id="f_' + esc(f.k) + '"' + name + step +
        (f.ph ? ' placeholder="' + esc(f.ph) + '"' : '') + ' value="' + esc(v) + '"' + req + '>';
    }
    return '<div class="field">' + label + input + (f.hint ? '<div class="hint">' + esc(f.hint) + '</div>' : '') + '</div>';
  };

  UI.sheet = function (o) {
    var self = this;
    var root = document.getElementById('modal-root');
    var fields = (o.fields || []).map(function (f) { return self.fieldHTML(f, o.values); }).join('');
    root.innerHTML =
      '<div class="modal" data-modal>' +
        '<div class="modal-card">' +
          '<div class="modal-h"><h3>' + esc(o.title || '') + '</h3>' +
            '<button class="modal-x" data-act="close-modal" type="button">✕</button></div>' +
          '<form id="sheet-form" novalidate="false">' + fields + (o.html || '') +
            '<div class="row" style="margin-top:14px">' +
              '<button class="btn block" type="submit">' + esc(o.submit || 'حفظ') + '</button>' +
            '</div>' +
          '</form>' +
        '</div>' +
      '</div>';
    var bg = root.querySelector('[data-modal]');
    bg.addEventListener('click', function (e) { self.onModalBg(e); });
    var form = document.getElementById('sheet-form');
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var vals = {};
      Array.prototype.forEach.call(form.querySelectorAll('[name]'), function (inp) {
        vals[inp.name] = inp.type === 'checkbox' ? inp.checked : inp.value;
      });
      try {
        var r = o.onSubmit ? o.onSubmit(vals, form) : null;
        if (r === false) return;
        self.closeSheet();
      } catch (err) {
        self.toast(err && err.message ? err.message : 'خطأ في البيانات', true);
      }
    });
    if (o.mount) o.mount(form);
    var first = form.querySelector('input,select,textarea');
    if (first && !o.noFocus) { try { first.focus(); } catch (e) { /* ignore */ } }
  };

  UI.closeSheet = function () {
    var root = document.getElementById('modal-root');
    if (root) root.innerHTML = '';
  };

  UI.confirm = function (msg, onYes, yesLabel) {
    var self = this;
    var root = document.getElementById('modal-root');
    root.innerHTML =
      '<div class="modal" data-modal><div class="modal-card">' +
        '<div class="modal-h"><h3>تأكيد</h3><button class="modal-x" data-act="close-modal" type="button">✕</button></div>' +
        '<p>' + esc(msg) + '</p>' +
        '<div class="row" style="margin-top:14px">' +
          '<button class="btn danger grow" id="cf-yes" type="button">' + esc(yesLabel || 'نعم، احذف') + '</button>' +
          '<button class="btn ghost grow" data-act="close-modal" type="button">إلغاء</button>' +
        '</div>' +
      '</div></div>';
    root.querySelector('[data-modal]').addEventListener('click', function (e) { self.onModalBg(e); });
    document.getElementById('cf-yes').addEventListener('click', function () {
      self.closeSheet();
      onYes();
    });
  };

  UI.copyText = function (txt) {
    var self = this;
    if (!txt) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () { self.toast('تم النسخ'); },
        function () { self.fallbackCopy(txt); });
    } else self.fallbackCopy(txt);
  };

  UI.fallbackCopy = function (txt) {
    var ta = document.createElement('textarea');
    ta.value = txt;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); this.toast('تم النسخ'); }
    catch (e) { this.toast('انسخ النص من الأسفل يدوياً', true); }
    document.body.removeChild(ta);
  };

  UI.shareWa = function (txt) {
    if (!txt) return;
    var url = 'https://wa.me/?text=' + encodeURIComponent(txt);
    window.open(url, '_blank');
  };

  UI.clearSample = function () {
    var self = this;
    self.confirm('هيتشال كل البيانات التجريبية وتبدأ بدفاتر فاضية. متأكد؟', function () {
      var fresh = App.blank();
      fresh.settings.sample = false;
      self.d = fresh;
      self.save();
      self.toast('تم مسح البيانات التجريبية');
      self.go('home');
    }, 'نعم، امسح');
  };

  /* ------------------------------ الرئيسية ------------------------------ */

  UI.views.home = function () {
    var d = this.d;
    var s = App.summary(d);
    var cur = d.settings.currency || 'ج.م';
    var acts = [
      { t: 'فاتورة بيع', v: 'invoice-edit', id: 'new-sale', cls: '' },
      { t: 'فاتورة شراء', v: 'invoice-edit', id: 'new-purchase', cls: 'ghost' },
      { t: 'مصروف', v: 'expense-new', id: null, cls: 'ghost' },
      { t: 'سند قبض', v: 'payment-new', id: 'receipt', cls: 'ghost' },
      { t: 'سند صرف', v: 'payment-new', id: 'payment', cls: 'ghost' },
      { t: 'قيد يومية', v: 'entry-edit', id: 'new', cls: 'ghost' }
    ];
    var recent = [];
    d.invoices.forEach(function (i) {
      var t = App.invTotals(i);
      recent.push({ date: i.date, kind: i.type === 'sale' ? 'بيع' : 'شراء', title: (i.type === 'sale' ? 'فاتورة بيع ' : 'فاتورة شراء ') + i.no + ' — ' + ((App.partner(d, i.partnerId) || {}).name || 'بدون اسم'), amount: t.total, view: 'invoice', id: i.id });
    });
    d.expenses.forEach(function (x) {
      recent.push({ date: x.date, kind: 'مصروف', title: 'مصروف: ' + x.description, amount: -(Number(x.amount) || 0), view: 'expenses', id: null });
    });
    d.payments.forEach(function (p) {
      recent.push({ date: p.date, kind: p.kind === 'receipt' ? 'قبض' : 'صرف', title: (p.kind === 'receipt' ? 'سند قبض — ' : 'سند صرف — ') + ((App.partner(d, p.partnerId) || {}).name || ''), amount: p.kind === 'receipt' ? Number(p.amount) : -Number(p.amount), view: 'cash', id: null });
    });
    recent.sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    recent = recent.slice(0, 6);

    var lastBackup = d.settings.lastBackup;

    return '' +
      '<div class="kpis">' +
        '<div class="kpi"><div class="k">الخزينة والبنك</div><div class="v">' + App.money(s.cashTotal) + '</div></div>' +
        '<div class="kpi"><div class="k">مستحق لك (عملاء)</div><div class="v">' + App.money(s.receivable) + '</div></div>' +
        '<div class="kpi"><div class="k">مستحق عليك (موردون)</div><div class="v">' + App.money(s.payable) + '</div></div>' +
        '<div class="kpi"><div class="k">قيمة المخزون</div><div class="v">' + App.money(s.stockValue) + '</div></div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-h"><h3>الشهر الحالي</h3><span class="pill">' + esc(App.dateAr(App.monthStart())) + ' → ' + esc(App.dateAr(App.today())) + '</span></div>' +
        '<div class="kpis">' +
          '<div class="kpi"><div class="k">المبيعات</div><div class="v">' + App.money(s.monthSales) + '</div></div>' +
          '<div class="kpi"><div class="k">المشتريات</div><div class="v">' + App.money(s.monthPurchases) + '</div></div>' +
          '<div class="kpi"><div class="k">المصروفات</div><div class="v">' + App.money(s.monthExpenses) + '</div></div>' +
          '<div class="kpi ' + (s.monthProfit >= 0 ? 'good' : 'bad') + '"><div class="k">صافي الربح</div><div class="v">' + App.money(s.monthProfit) + '</div></div>' +
        '</div>' +
        '<div class="hint">صافي الربح = المبيعات − تكلفة المبيعات − المصروفات</div>' +
      '</div>' +
      '<div class="card">' +
        '<h3>إجراءات سريعة</h3>' +
        '<div class="row">' + acts.map(function (a) {
          return '<button class="btn sm ' + a.cls + '" data-act="go" data-view="' + a.v + '"' + (a.id ? ' data-id="' + a.id + '"' : '') + '>' + esc(a.t) + '</button>';
        }).join('') + '</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-h"><h3>آخر الحركات</h3><button class="link-btn" data-act="go" data-view="invoices">كل الفواتير</button></div>' +
        (recent.length ? '<div class="list">' + recent.map(function (r) {
          return '<div class="list-item" ' + (r.view === 'invoice' ? 'data-act="go" data-view="invoice" data-id="' + esc(r.id) + '"' : '') + '>' +
            '<div class="li-main"><div class="li-title">' + esc(r.title) + '</div>' +
            '<div class="li-sub">' + esc(App.dateAr(r.date)) + ' · ' + esc(r.kind) + '</div></div>' +
            '<div class="li-amt" style="color:' + (r.amount < 0 ? 'var(--red)' : 'inherit') + '">' + App.money(r.amount) + '</div>' +
          '</div>';
        }).join('') + '</div>' : '<div class="empty">مفيش حركات لسه. ابدأ بفاتورة بيع.</div>') +
      '</div>' +
      '<div class="card">' +
        '<div class="card-h"><h3>النسخة الاحتياطية</h3></div>' +
        '<p class="small muted">كل بياناتك محفوظة في المتصفح على الجهاز ده بس. اعمل نسخة احتياطية بانتظام، وأي مسح للبيانات من المتصفح ممكن يضيّعها.</p>' +
        '<div class="row">' +
          '<button class="btn sm" data-act="go" data-view="settings">افتح النسخ الاحتياطي</button>' +
          '<span class="tiny muted">آخر نسخة: ' + (lastBackup ? esc(App.dateAr(lastBackup)) : 'مافيش') + '</span>' +
        '</div>' +
      '</div>';
  };

  /* ------------------------------- الإعدادات ------------------------------- */

  UI.views.settings = function () {
    var d = this.d;
    var accs = d.accounts.length;
    var entries = d.entries.length;
    return '' +
      '<div class="card">' +
        '<h3>بيانات الشركة</h3>' +
        '<form id="company-form">' +
          '<div class="field"><label>اسم الشركة</label><input class="input" name="name" value="' + esc(d.company.name) + '"></div>' +
          '<div class="field"><label>الهاتف</label><input class="input" name="phone" value="' + esc(d.company.phone || '') + '"></div>' +
          '<div class="field"><label>العنوان</label><input class="input" name="address" value="' + esc(d.company.address || '') + '"></div>' +
          '<button class="btn block" type="submit">حفظ بيانات الشركة</button>' +
        '</form>' +
      '</div>' +
      '<div class="card">' +
        '<h3>الضريبة</h3>' +
        '<form id="tax-form">' +
          '<div class="field"><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="taxEnabled" ' + (d.settings.taxEnabled ? 'checked' : '') + ' style="width:22px;height:22px"> أفعّل ضريبة القيمة المضافة</label></div>' +
          '<div class="field"><label>نسبة الضريبة %</label><input class="input num" type="number" step="0.01" name="taxRate" value="' + esc(d.settings.taxRate) + '"></div>' +
          '<div class="hint">النسبة تُستخدم كقيمة افتراضية في الفواتير الجديدة، وتقدر تغيّرها لكل فاتورة. لو مش مسجّل ضريبة سيبه صفر.</div>' +
          '<button class="btn block" type="submit">حفظ إعدادات الضريبة</button>' +
        '</form>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-h"><h3>دليل الحسابات</h3><span class="pill">' + accs + ' حساب</span></div>' +
        '<p class="small muted">الحسابات الأساسية جاهزة. تقدر تضيف حسابات وتعدّل الأسماء والأكواد، وتشوف أرصدتها.</p>' +
        '<button class="btn ghost block" data-act="go" data-view="accounts">فتح دليل الحسابات</button>' +
      '</div>' +
      '<div class="card">' +
        '<h3>النسخة الاحتياطية</h3>' +
        '<p class="small muted">البيانات كلها في المتصفح على الجهاز ده. النسخة الاحتياطية ملف واحد فيه كل حاجة، ترجّعه في أي وقت أو على موبايل تاني.</p>' +
        '<div class="stack">' +
          '<button class="btn block" id="btn-export">تنزيل نسخة احتياطية (JSON)</button>' +
          '<button class="btn ghost block" id="btn-import">استرجاع من ملف نسخة احتياطية</button>' +
          '<input type="file" id="file-import" accept=".json,application/json" hidden>' +
          '<button class="btn ghost block" id="btn-csv">تنزيل الفواتير (CSV / Excel)</button>' +
        '</div>' +
        '<div class="hint">آخر نسخة احتياطية: ' + (d.settings.lastBackup ? esc(App.dateAr(d.settings.lastBackup)) : 'مافيش') + '</div>' +
      '</div>' +
      '<div class="card">' +
        '<h3>معلومات</h3>' +
        '<div class="list">' +
          '<div class="list-item"><div class="li-main"><div class="li-title">عدد القيود</div></div><div class="li-amt">' + entries + '</div></div>' +
          '<div class="list-item"><div class="li-main"><div class="li-title">الإصدار</div></div><div class="li-amt">' + App.VERSION + '</div></div>' +
        '</div>' +
      '</div>' +
      '<div class="card">' +
        '<h3>مسح كل البيانات</h3>' +
        '<p class="small muted">ده بيمسح كل الفواتير والقيود والأصناف والعملاء من الجهاز. مفيش رجوع بعد التأكيد إلا من نسخة احتياطية.</p>' +
        '<button class="btn danger block" id="btn-reset">مسح كل البيانات</button>' +
      '</div>';
  };

  UI.mounts.settings = function () {
    var self = this, d = self.d;
    document.getElementById('company-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target;
      d.company.name = f.name.value.trim() || 'moragab';
      d.company.phone = f.phone.value.trim();
      d.company.address = f.address.value.trim();
      self.save();
      self.toast('تم حفظ بيانات الشركة');
      self.render();
    });
    document.getElementById('tax-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target;
      d.settings.taxEnabled = f.taxEnabled.checked;
      d.settings.taxRate = Number(f.taxRate.value) || 0;
      self.save();
      self.toast('تم حفظ إعدادات الضريبة');
    });
    document.getElementById('btn-export').addEventListener('click', function () { self.exportJSON(); });
    document.getElementById('btn-import').addEventListener('click', function () {
      document.getElementById('file-import').click();
    });
    document.getElementById('file-import').addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (file) self.importJSON(file);
      e.target.value = '';
    });
    document.getElementById('btn-csv').addEventListener('click', function () { self.exportCSV(); });
    document.getElementById('btn-reset').addEventListener('click', function () {
      self.confirm('هيتشال كل حاجة: الفواتير والقيود والأصناف والعملاء والمصروفات. متأكد؟', function () {
        var fresh = App.blank();
        fresh.settings.sample = false;
        self.d = fresh;
        self.save();
        self.toast('تم مسح كل البيانات');
        self.go('home');
      }, 'نعم، امسح كل حاجة');
    });
  };

  UI.download = function (name, text, mime) {
    var blob = new Blob([text], { type: mime || 'application/json;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  };

  UI.exportJSON = function () {
    var d = this.d;
    var payload = JSON.parse(JSON.stringify(d));
    payload.exportedAt = new Date().toISOString();
    payload.app = 'accounting';
    this.download('نسخة-احتياطية-' + App.today() + '.json', JSON.stringify(payload, null, 2));
    this.d.settings.lastBackup = App.today();
    this.save();
    this.toast('تم تنزيل النسخة الاحتياطية');
  };

  UI.importJSON = function (file) {
    var self = this;
    var reader = new FileReader();
    reader.onload = function () {
      var parsed = null;
      try { parsed = JSON.parse(String(reader.result)); }
      catch (e) { self.toast('الملف مش نسخة احتياطية صحيحة', true); return; }
      if (!parsed || !Array.isArray(parsed.accounts) || !Array.isArray(parsed.entries)) {
        self.toast('الملف مش نسخة احتياطية صحيحة', true); return;
      }
      var counts = (parsed.invoices || []).length + ' فاتورة، ' + (parsed.entries || []).length + ' قيد';
      self.confirm('هيتم استبدال كل البيانات الحالية ببيانات الملف (' + counts + '). متأكد؟', function () {
        self.d = App.migrate(parsed);
        self.save();
        self.toast('تم استرجاع النسخة الاحتياطية');
        self.go('home');
      }, 'نعم، استرجع');
    };
    reader.onerror = function () { self.toast('تعذّر قراءة الملف', true); };
    reader.readAsText(file);
  };

  UI.exportCSV = function () {
    var d = this.d;
    var rows = [['النوع', 'الرقم', 'التاريخ', 'الطرف', 'الإجمالي قبل الضريبة', 'الضريبة', 'الإجمالي', 'المدفوع', 'المتبقي']];
    d.invoices.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }).forEach(function (inv) {
      var t = App.invTotals(inv);
      var p = App.partner(d, inv.partnerId);
      rows.push([
        inv.type === 'sale' ? 'بيع' : 'شراء', inv.no, inv.date, p ? p.name : '',
        t.net.toFixed(2), t.tax.toFixed(2), t.total.toFixed(2), t.paid.toFixed(2), t.remaining.toFixed(2)
      ]);
    });
    var csv = '\ufeff' + rows.map(function (r) {
      return r.map(function (c) {
        var s = String(c == null ? '' : c);
        return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(',');
    }).join('\r\n');
    this.download('الفواتير-' + App.today() + '.csv', csv, 'text/csv;charset=utf-8');
    this.toast('تم تنزيل ملف الفواتير');
  };

  /* --------------------------- دليل الحسابات --------------------------- */

  UI.views.accounts = function () {
    var d = this.d;
    var bal = App.balances(d, null);
    var order = ['asset', 'liability', 'equity', 'revenue', 'expense'];
    var html = '<div class="card"><div class="card-h"><h3>دليل الحسابات</h3>' +
      '<button class="btn sm" data-act="acc-new">+ حساب</button></div>';
    order.forEach(function (tp) {
      var list = d.accounts.filter(function (a) { return a.type === tp; });
      if (!list.length) return;
      html += '<div class="rep-section"><h4>' + esc(App.types[tp]) + '</h4><div class="table-wrap"><table class="tbl">' +
        '<thead><tr><th>الكود</th><th>الاسم</th><th class="num">الرصيد</th><th></th></tr></thead><tbody>' +
        list.map(function (a) {
          var b = (bal[a.code] || { bal: 0 }).bal;
          var shown = a.type === 'asset' || a.type === 'expense' ? b : -b;
          return '<tr><td class="num">' + esc(a.code) + '</td>' +
            '<td>' + esc(a.name) + (a.sub ? ' <span class="pill">' + (a.sub === 'cash' ? 'نقدية' : 'بنك') + '</span>' : '') + '</td>' +
            '<td class="num">' + App.money(shown) + '</td>' +
            '<td><div class="actions"><button class="icon-btn" data-act="acc-edit" data-id="' + esc(a.code) + '">✎</button>' +
            '<button class="icon-btn danger" data-act="acc-del" data-id="' + esc(a.code) + '">×</button></div></td></tr>';
        }).join('') + '</tbody></table></div></div>';
    });
    html += '<p class="hint">الأرصدة محسوبة من كل القيود حتى اليوم. حساب له حركة مينفعش يتمسح.</p></div>';
    return html;
  };

  UI.mounts.accounts = function () {
    var self = this, d = self.d;
    document.getElementById('page').addEventListener('click', function (e) {
      var el = e.target.closest('[data-act]');
      if (!el) return;
      var act = el.getAttribute('data-act');
      var code = el.getAttribute('data-id');
      if (act === 'acc-new') self.accountForm(null);
      if (act === 'acc-edit') self.accountForm(App.acc(d, code));
      if (act === 'acc-del') {
        var used = d.entries.some(function (en) { return en.lines.some(function (l) { return l.acc === code; }); });
        if (used) { self.toast('الحساب عليه حركة، مينفعش يتمسح', true); return; }
        self.confirm('حذف الحساب ' + code + '؟', function () {
          d.accounts = d.accounts.filter(function (a) { return a.code !== code; });
          self.save(); self.render();
        });
      }
    });
  };

  UI.accountForm = function (acc) {
    var self = this, d = self.d;
    self.sheet({
      title: acc ? 'تعديل حساب' : 'حساب جديد',
      fields: [
        { k: 'code', label: 'الكود', req: true, def: acc ? acc.code : '' },
        { k: 'name', label: 'اسم الحساب', req: true, def: acc ? acc.name : '' },
        { k: 'type', label: 'النوع', type: 'select', def: acc ? acc.type : 'expense', options: Object.keys(App.types).map(function (k) { return { v: k, t: App.types[k] }; }) },
        { k: 'sub', label: 'نوع خاص', type: 'select', def: acc ? (acc.sub || '') : '', options: [{ v: '', t: 'عادي' }, { v: 'cash', t: 'خزينة (نقدية)' }, { v: 'bank', t: 'بنك' }] }
      ],
      onSubmit: function (v) {
        var code = String(v.code).trim();
        if (!code) throw new Error('اكتب كود الحساب');
        if (d.accounts.some(function (a) { return a.code === code && (!acc || a.code !== acc.code); })) throw new Error('الكود مستخدم بالفعل');
        if (acc) {
          if (code !== acc.code) {
            d.entries.forEach(function (e) { e.lines.forEach(function (l) { if (l.acc === acc.code) l.acc = code; }); });
            acc.code = code;
          }
          acc.name = v.name.trim();
          acc.type = v.type;
          acc.sub = v.sub || null;
        } else {
          d.accounts.push({ code: code, name: v.name.trim(), type: v.type, sub: v.sub || null });
        }
        d.accounts.sort(function (a, b) { return a.code < b.code ? -1 : 1; });
        self.save(); self.toast('تم حفظ الحساب'); self.render();
      }
    });
  };


  if (typeof module !== 'undefined' && module.exports) module.exports = App;
})(typeof window !== 'undefined' ? window : globalThis);
