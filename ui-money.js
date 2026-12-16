/* ==========================================================================
   برنامج المحاسبة — ui-money.js
   المصروفات وقيود اليومية (اليدوية وتفاصيل القيود التلقائية).
   ========================================================================== */
(function (g) {
  'use strict';
  var App = g.App;
  var UI = App.UI;
  var esc = App.esc;

  /* -------------------------------- المصروفات -------------------------------- */

  UI.views.expenses = function () {
    var d = this.d;
    var rows = d.expenses.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    var from = App.monthStart(), to = App.today();
    var monthTotal = 0;
    d.expenses.forEach(function (x) { if (x.date >= from && x.date <= to) monthTotal = App.r2(monthTotal + (Number(x.amount) || 0)); });
    return '' +
      '<div class="card tight">' +
        '<div class="row between" style="margin-bottom:8px"><h3 style="margin:0">المصروفات</h3>' +
          '<button class="btn sm" data-act="exp-new">+ مصروف</button></div>' +
        '<div class="kpi"><div class="k">مصروفات الشهر الحالي</div><div class="v">' + App.money(monthTotal) + '</div></div>' +
      '</div>' +
      '<div class="card">' +
        (rows.length ? '<div class="list">' + rows.map(function (x) {
          var acc = App.acc(d, x.account);
          return '<div class="list-item">' +
            '<div class="li-main"><div class="li-title">' + esc(x.description || 'مصروف') + '</div>' +
              '<div class="li-sub">' + esc(App.dateAr(x.date)) + ' · ' + esc(acc ? acc.name : '') + ' · ' + esc((App.acc(d, x.paidFrom) || {}).name || '') + '</div></div>' +
            '<div class="li-amt">' + App.money(x.amount) + '</div>' +
            '<button class="icon-btn" data-act="exp-edit" data-id="' + esc(x.id) + '">✎</button>' +
            '<button class="icon-btn danger" data-act="exp-del" data-id="' + esc(x.id) + '">×</button>' +
          '</div>';
        }).join('') + '</div>' : '<div class="empty">مفيش مصروفات مسجلة.</div>') +
      '</div>';
  };

  UI.mounts.expenses = function () {
    var self = this, d = self.d;
    document.getElementById('page').addEventListener('click', function (e) {
      var el = e.target.closest('[data-act]');
      if (!el) return;
      var act = el.getAttribute('data-act'), id = el.getAttribute('data-id');
      if (act === 'exp-new') self.expenseForm(null);
      if (act === 'exp-edit') self.expenseForm(d.expenses.filter(function (x) { return x.id === id; })[0] || null);
      if (act === 'exp-del') {
        self.confirm('حذف المصروف؟', function () {
          App.deleteExpense(d, id);
          self.save(); self.toast('تم حذف المصروف'); self.render();
        });
      }
    });
  };

  UI.views['expense-new'] = function () { return UI.views.expenses.call(this); };
  UI.mounts['expense-new'] = function () {
    UI.mounts.expenses.call(this);
    this.expenseForm(null);
  };

  UI.expenseForm = function (exp) {
    var self = this, d = self.d;
    // تكلفة المبيعات (5000) مش مصروف تشغيلي: بتتحسب تلقائياً من الفواتير
    var expAccs = d.accounts.filter(function (a) { return a.type === 'expense' && a.code !== App.SYS.cogs; });
    var cash = App.cashAccounts(d);
    self.sheet({
      title: exp ? 'تعديل مصروف' : 'مصروف جديد',
      fields: [
        { k: 'date', label: 'التاريخ', type: 'date', def: exp ? exp.date : App.today(), req: true },
        { k: 'description', label: 'البيان', req: true, def: exp ? exp.description : '', ph: 'مثال: إيجار المحل' },
        { k: 'amount', label: 'المبلغ', type: 'number', req: true, def: exp ? exp.amount : '' },
        {
          k: 'account', label: 'نوع المصروف (الحساب)', type: 'select', def: exp ? exp.account : (expAccs[0] || {}).code,
          options: expAccs.map(function (a) { return { v: a.code, t: a.name }; })
        },
        {
          k: 'paidFrom', label: 'مدفوع من', type: 'select', def: exp ? exp.paidFrom : (cash[0] || {}).code,
          options: cash.map(function (a) { return { v: a.code, t: a.name }; })
        }
      ],
      onSubmit: function (v) {
        var amt = Number(v.amount) || 0;
        if (amt <= 0) throw new Error('اكتب مبلغ أكبر من صفر');
        if (!String(v.description).trim()) throw new Error('اكتب بيان المصروف');
        var obj = exp || {};
        obj.date = v.date || App.today();
        obj.description = String(v.description).trim();
        obj.amount = amt;
        obj.account = v.account;
        obj.paidFrom = v.paidFrom;
        App.saveExpense(d, obj);
        self.save();
        self.toast('تم حفظ المصروف');
        self.render();
      }
    });
  };

  /* ------------------------------ قيود اليومية ------------------------------ */

  UI.views.entries = function () {
    var d = this.d;
    var list = App.sortedEntries(d).reverse().slice(0, 80);
    return '' +
      '<div class="card tight">' +
        '<div class="row between" style="margin-bottom:8px"><h3 style="margin:0">قيود اليومية</h3>' +
          '<button class="btn sm" data-act="go" data-view="entry-edit" data-id="new">+ قيد يدوي</button></div>' +
        '<div class="hint">كل فاتورة أو مصروف أو سند بيعمل قيد تلقائي متوازن. القيود اليدوية للتحويلات والتسويات.</div>' +
      '</div>' +
      '<div class="card">' +
        (list.length ? '<div class="list">' + list.map(function (e) {
          var dr = 0;
          e.lines.forEach(function (l) { dr += Number(l.dr) || 0; });
          var src = e.src && e.src.type !== 'manual' ? ({ invoice: 'فاتورة', expense: 'مصروف', payment: 'سند', item: 'صنف', opening: 'افتتاحي' })[e.src.type] || '' : 'يدوي';
          return '<div class="list-item" data-act="go" data-view="entry" data-id="' + esc(e.id) + '">' +
            '<div class="li-main"><div class="li-title">' + esc(e.memo || e.ref || 'قيد') + '</div>' +
              '<div class="li-sub">' + esc(App.dateAr(e.date)) + ' · قيد ' + esc(e.no) + ' · ' + esc(src) + ' · ' + e.lines.length + ' سطر</div></div>' +
            '<div class="li-amt">' + App.money(dr) + '</div>' +
          '</div>';
        }).join('') + '</div>' : '<div class="empty">مفيش قيود.</div>') +
        '<div class="hint">بيظهر آخر 80 قيد. كل القيود موجودة في دفتر الأستاذ وميزان المراجعة.</div>' +
      '</div>';
  };

  UI.views.entry = function () {
    var d = this.d;
    var e = d.entries.filter(function (x) { return x.id === this.route.id; }, this)[0];
    if (!e) return '<div class="card"><div class="empty">القيد مش موجود.</div></div>';
    var dr = 0, cr = 0;
    e.lines.forEach(function (l) { dr += Number(l.dr) || 0; cr += Number(l.cr) || 0; });
    var manual = !e.src || e.src.type === 'manual';
    var docLink = '';
    if (e.src && e.src.type === 'invoice') {
      docLink = '<button class="btn sm ghost" data-act="go" data-view="invoice" data-id="' + esc(e.src.id) + '">افتح الفاتورة</button>';
    }
    return '' +
      '<div class="row no-print" style="margin-bottom:10px">' +
        '<button class="btn sm ghost" data-act="go" data-view="entries">‹ القيود</button>' +
        '<div class="grow"></div>' + docLink +
        (manual ? '<button class="btn sm danger" data-act="ent-del" data-id="' + esc(e.id) + '">حذف القيد</button>' : '') +
      '</div>' +
      '<div class="card">' +
        '<div class="card-h"><h3>قيد رقم ' + esc(e.no) + '</h3><span class="pill">' + esc(App.dateAr(e.date)) + '</span></div>' +
        '<div class="small">' + esc(e.memo || '') + '</div>' +
        '<div class="table-wrap" style="margin-top:10px"><table class="tbl">' +
          '<thead><tr><th>الحساب</th><th>البيان</th><th class="num">مدين</th><th class="num">دائن</th></tr></thead><tbody>' +
          e.lines.map(function (l) {
            var a = App.acc(d, l.acc);
            var p = l.p ? App.partner(d, l.p) : null;
            return '<tr><td>' + esc(a ? a.code + ' — ' + a.name : l.acc) + (p ? '<div class="tiny muted">' + esc(p.name) + '</div>' : '') + '</td>' +
              '<td>' + esc(l.desc || '') + '</td>' +
              '<td class="num">' + (l.dr ? App.money(l.dr) : '') + '</td>' +
              '<td class="num">' + (l.cr ? App.money(l.cr) : '') + '</td></tr>';
          }).join('') +
          '</tbody><tfoot><tr><td colspan="2">الإجمالي</td><td class="num">' + App.money(dr) + '</td><td class="num">' + App.money(cr) + '</td></tr></tfoot></table></div>' +
        '<div class="check ' + (Math.abs(dr - cr) < 0.005 ? 'ok' : 'bad') + '">' +
          (Math.abs(dr - cr) < 0.005 ? 'القيد متوازن ✓' : 'القيد غير متوازن: فرق ' + App.money(dr - cr)) + '</div>' +
      '</div>';
  };

  UI.mounts.entry = function () {
    var self = this;
    document.getElementById('page').addEventListener('click', function (e) {
      var el = e.target.closest('[data-act="ent-del"]');
      if (!el) return;
      var id = el.getAttribute('data-id');
      self.confirm('حذف القيد اليدوي؟', function () {
        App.deleteEntry(self.d, id);
        self.save(); self.toast('تم حذف القيد'); self.go('entries');
      });
    });
  };

  /* ----------------------------- محرر القيد ----------------------------- */

  UI.views['entry-edit'] = function () {
    var d = this.d;
    this._ed = {
      date: App.today(), memo: '', ref: '',
      lines: [{ acc: '', dr: 0, cr: 0, desc: '' }, { acc: '', dr: 0, cr: 0, desc: '' }]
    };
    return '' +
      '<div class="card">' +
        '<div class="card-h"><h3>قيد يومية يدوي</h3><span class="pill">رقم تلقائي</span></div>' +
        '<div class="grid2">' +
          '<div class="field"><label>التاريخ</label><input class="input" type="date" id="e-date" value="' + App.today() + '"></div>' +
          '<div class="field"><label>مرجع</label><input class="input" id="e-ref" placeholder="اختياري"></div>' +
        '</div>' +
        '<div class="field"><label>البيان</label><input class="input" id="e-memo" placeholder="مثال: تحويل من الخزينة للبنك"></div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-h"><h3>السطور</h3><button class="btn sm" id="btn-add-el" type="button">+ سطر</button></div>' +
        '<div id="el-lines"></div>' +
        '<div class="tot-box">' +
          '<div class="tr"><span>إجمالي المدين</span><span class="num" id="e-dr">0.00</span></div>' +
          '<div class="tr"><span>إجمالي الدائن</span><span class="num" id="e-cr">0.00</span></div>' +
          '<div class="tr big"><span>الفرق</span><span class="num" id="e-diff">0.00</span></div>' +
        '</div>' +
        '<div class="row" style="margin-top:12px">' +
          '<button class="btn grow" id="btn-save-entry">حفظ القيد</button>' +
          '<button class="btn ghost" data-act="go" data-view="entries">إلغاء</button>' +
        '</div>' +
      '</div>';
  };

  UI.mounts['entry-edit'] = function () {
    var self = this, d = self.d, ed = self._ed;
    var linesEl = document.getElementById('el-lines');
    var accs = d.accounts.slice().sort(function (a, b) { return a.code < b.code ? -1 : 1; });

    function accOptions(sel) {
      return '<option value="">— اختر الحساب —</option>' + accs.map(function (a) {
        return '<option value="' + esc(a.code) + '"' + (a.code === sel ? ' selected' : '') + '>' + esc(a.code + ' — ' + a.name) + '</option>';
      }).join('');
    }

    function lineHTML(l, i) {
      return '<div class="line-row" style="grid-template-columns:1.6fr .8fr .8fr 34px" data-i="' + i + '">' +
        '<div><span class="lbl">الحساب</span><select class="input" data-k="acc" data-i="' + i + '">' + accOptions(l.acc) + '</select></div>' +
        '<div><span class="lbl">مدين</span><input class="input num" type="number" step="0.01" min="0" data-k="dr" data-i="' + i + '" value="' + (l.dr || '') + '"></div>' +
        '<div><span class="lbl">دائن</span><input class="input num" type="number" step="0.01" min="0" data-k="cr" data-i="' + i + '" value="' + (l.cr || '') + '"></div>' +
        '<button class="del" type="button" data-act="el-del" data-i="' + i + '">×</button>' +
      '</div>';
    }

    function paint() {
      linesEl.innerHTML = ed.lines.map(lineHTML).join('');
      var dr = 0, cr = 0;
      ed.lines.forEach(function (l) { dr += Number(l.dr) || 0; cr += Number(l.cr) || 0; });
      document.getElementById('e-dr').textContent = App.money(dr);
      document.getElementById('e-cr').textContent = App.money(cr);
      var diffEl = document.getElementById('e-diff');
      diffEl.textContent = App.money(dr - cr);
      diffEl.style.color = Math.abs(dr - cr) < 0.005 ? 'var(--green)' : 'var(--red)';
    }
    paint();

    document.getElementById('btn-add-el').addEventListener('click', function () {
      ed.lines.push({ acc: '', dr: 0, cr: 0, desc: '' });
      paint();
    });
    linesEl.addEventListener('input', function (e) {
      var el = e.target, k = el.getAttribute('data-k'), i = Number(el.getAttribute('data-i'));
      if (!k || isNaN(i) || !ed.lines[i]) return;
      if (k === 'dr') { ed.lines[i].dr = Number(el.value) || 0; if (ed.lines[i].dr) ed.lines[i].cr = 0; }
      else if (k === 'cr') { ed.lines[i].cr = Number(el.value) || 0; if (ed.lines[i].cr) ed.lines[i].dr = 0; }
      var dr = 0, cr = 0;
      ed.lines.forEach(function (l) { dr += Number(l.dr) || 0; cr += Number(l.cr) || 0; });
      document.getElementById('e-dr').textContent = App.money(dr);
      document.getElementById('e-cr').textContent = App.money(cr);
      var diffEl = document.getElementById('e-diff');
      diffEl.textContent = App.money(dr - cr);
      diffEl.style.color = Math.abs(dr - cr) < 0.005 ? 'var(--green)' : 'var(--red)';
    });
    linesEl.addEventListener('change', function (e) {
      var el = e.target, k = el.getAttribute('data-k'), i = Number(el.getAttribute('data-i'));
      if (k === 'acc' && !isNaN(i) && ed.lines[i]) ed.lines[i].acc = el.value;
    });
    linesEl.addEventListener('click', function (e) {
      var el = e.target.closest('[data-act="el-del"]');
      if (!el) return;
      var i = Number(el.getAttribute('data-i'));
      ed.lines.splice(i, 1);
      if (!ed.lines.length) ed.lines.push({ acc: '', dr: 0, cr: 0, desc: '' });
      paint();
    });
    document.getElementById('e-date').addEventListener('change', function (e) { ed.date = e.target.value; });
    document.getElementById('e-memo').addEventListener('input', function (e) { ed.memo = e.target.value; });
    document.getElementById('e-ref').addEventListener('input', function (e) { ed.ref = e.target.value; });

    document.getElementById('btn-save-entry').addEventListener('click', function () {
      try {
        var lines = ed.lines.filter(function (l) { return l.acc && ((Number(l.dr) || 0) > 0 || (Number(l.cr) || 0) > 0); });
        if (lines.length < 2) throw new Error('القيد محتاج سطرين على الأقل بحساب ومبلغ');
        App.postEntry(d, { date: ed.date, memo: ed.memo, ref: ed.ref, lines: lines, src: { type: 'manual', id: null } });
        self.save();
        self.toast('تم حفظ القيد');
        self.go('entries');
      } catch (err) {
        self.toast(err.message || 'خطأ', true);
      }
    });
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = App;
})(typeof window !== 'undefined' ? window : globalThis);
