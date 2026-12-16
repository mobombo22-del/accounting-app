/* ==========================================================================
   برنامج المحاسبة — ui-reports.js
   التقارير: ميزان المراجعة، قائمة الدخل، الميزانية العمومية، دفتر الأستاذ،
   تقرير الضريبة، أعمار الديون، وتقرير المخزون.
   ========================================================================== */
(function (g) {
  'use strict';
  var App = g.App;
  var UI = App.UI;
  var esc = App.esc;

  var state = {
    tab: 'tb',
    asOf: null,
    from: null,
    to: null,
    acc: null
  };

  function ensureDates(self) {
    if (!state.asOf) state.asOf = App.today();
    if (!state.from) state.from = App.monthStart();
    if (!state.to) state.to = App.today();
    if (!state.acc) {
      var first = self.d.accounts.filter(function (a) { return a.type === 'asset' || a.type === 'liability'; })[0];
      state.acc = first ? first.code : (self.d.accounts[0] || {}).code;
    }
  }

  function dateBar(kind) {
    if (kind === 'range') {
      return '<div class="row" style="margin-bottom:8px">' +
        '<div class="grow"><label class="tiny muted">من</label><input class="input" type="date" id="rep-from" value="' + esc(state.from) + '"></div>' +
        '<div class="grow"><label class="tiny muted">إلى</label><input class="input" type="date" id="rep-to" value="' + esc(state.to) + '"></div>' +
      '</div>';
    }
    return '<div class="row" style="margin-bottom:8px">' +
      '<div class="grow"><label class="tiny muted">حتى تاريخ</label><input class="input" type="date" id="rep-asof" value="' + esc(state.asOf) + '"></div>' +
    '</div>';
  }

  function head(title, sub) {
    return '<div class="card tight">' +
      '<div class="row between"><div><div style="font-weight:800;font-size:1.05rem">' + esc(title) + '</div>' +
      '<div class="tiny muted">' + esc(sub || '') + '</div></div>' +
      '<button class="btn sm ghost no-print" data-act="rep-print">طباعة</button></div>' +
    '</div>';
  }

  function companyLine(self) {
    var c = self.d.company || {};
    return (c.name || '') + (c.phone ? ' — ' + c.phone : '');
  }

  UI.views.reports = function () {
    var self = this, d = self.d;
    ensureDates(self);
    var tabs = [
      { k: 'tb', t: 'ميزان المراجعة' },
      { k: 'pl', t: 'قائمة الدخل' },
      { k: 'bs', t: 'الميزانية العمومية' },
      { k: 'led', t: 'دفتر الأستاذ' },
      { k: 'vat', t: 'الضريبة' },
      { k: 'aging', t: 'أعمار الديون' },
      { k: 'stock', t: 'المخزون' }
    ];
    var tabHtml = '<div class="rep-tabs no-print">' + tabs.map(function (t) {
      return '<button class="rep-tab' + (state.tab === t.k ? ' on' : '') + '" data-act="rep-tab" data-id="' + t.k + '">' + esc(t.t) + '</button>';
    }).join('') + '</div>';

    var body = '';
    if (state.tab === 'tb') body = repTB(self);
    else if (state.tab === 'pl') body = repPL(self);
    else if (state.tab === 'bs') body = repBS(self);
    else if (state.tab === 'led') body = repLED(self);
    else if (state.tab === 'vat') body = repVAT(self);
    else if (state.tab === 'aging') body = repAging(self);
    else body = repStock(self);

    return tabHtml + '<div id="rep-body">' + body + '</div>';
  };

  function repTB(self) {
    var d = self.d;
    var tb = App.trialBalance(d, state.asOf);
    var body = tb.rows.length ? '<div class="table-wrap"><table class="tbl">' +
      '<thead><tr><th>الكود</th><th>الحساب</th><th class="num">مدين</th><th class="num">دائن</th><th class="num">رصيد مدين</th><th class="num">رصيد دائن</th></tr></thead><tbody>' +
      tb.rows.map(function (r) {
        return '<tr><td class="num">' + esc(r.code) + '</td><td>' + esc(r.name) + '</td>' +
          '<td class="num">' + App.money(r.dr) + '</td><td class="num">' + App.money(r.cr) + '</td>' +
          '<td class="num">' + (r.closeDr ? App.money(r.closeDr) : '') + '</td>' +
          '<td class="num">' + (r.closeCr ? App.money(r.closeCr) : '') + '</td></tr>';
      }).join('') +
      '</tbody><tfoot><tr><td colspan="2">الإجمالي</td>' +
      '<td class="num">' + App.money(tb.totals.dr) + '</td><td class="num">' + App.money(tb.totals.cr) + '</td>' +
      '<td class="num">' + App.money(tb.totals.closeDr) + '</td><td class="num">' + App.money(tb.totals.closeCr) + '</td></tr></tfoot></table></div>'
      : '<div class="empty">مفيش حركة لحد التاريخ ده.</div>';
    return head('ميزان المراجعة', companyLine(self) + ' · حتى ' + App.dateAr(state.asOf)) +
      '<div class="card">' + dateBar('asof') + body +
      '<div class="check ' + (tb.balanced ? 'ok' : 'bad') + '">' +
        (tb.balanced ? 'الميزان متوازن: المدين = الدائن = ' + App.money(tb.totals.dr) : 'الميزان غير متوازن! فرق ' + App.money(tb.totals.dr - tb.totals.cr)) +
      '</div></div>';
  }

  function repPL(self) {
    var d = self.d;
    var pl = App.incomeStatement(d, state.from, state.to);
    var revRows = pl.revenue.map(function (r) {
      return '<tr><td>' + esc(r.name) + '</td><td class="num">' + App.money(r.amount) + '</td></tr>';
    }).join('');
    var expRows = pl.expenses.map(function (r) {
      return '<tr><td>' + esc(r.name) + '</td><td class="num">' + App.money(r.amount) + '</td></tr>';
    }).join('');
    return head('قائمة الدخل', companyLine(self) + ' · من ' + App.dateAr(state.from) + ' إلى ' + App.dateAr(state.to)) +
      '<div class="card">' + dateBar('range') +
        '<div class="rep-section"><h4>الإيرادات</h4><div class="table-wrap"><table class="tbl">' +
          '<thead><tr><th>البند</th><th class="num">المبلغ</th></tr></thead><tbody>' +
          (revRows || '<tr><td colspan="2" class="muted">لا يوجد</td></tr>') +
          '</tbody><tfoot><tr><td>إجمالي الإيرادات</td><td class="num">' + App.money(pl.totalRevenue) + '</td></tr></tfoot></table></div></div>' +
        '<div class="rep-section"><h4>المصروفات</h4><div class="table-wrap"><table class="tbl">' +
          '<thead><tr><th>البند</th><th class="num">المبلغ</th></tr></thead><tbody>' +
          (expRows || '<tr><td colspan="2" class="muted">لا يوجد</td></tr>') +
          '</tbody><tfoot><tr><td>إجمالي المصروفات</td><td class="num">' + App.money(pl.totalExpenses) + '</td></tr></tfoot></table></div></div>' +
        '<div class="tot-box">' +
          '<div class="tr"><span>إجمالي الإيرادات</span><span class="num">' + App.money(pl.totalRevenue) + '</span></div>' +
          '<div class="tr"><span>تكلفة المبيعات</span><span class="num">-' + App.money(pl.cogs) + '</span></div>' +
          '<div class="tr"><span>مجمل الربح</span><span class="num">' + App.money(pl.grossProfit) + '</span></div>' +
          '<div class="tr"><span>المصروفات التشغيلية</span><span class="num">-' + App.money(App.r2(pl.totalExpenses - pl.cogs)) + '</span></div>' +
          '<div class="tr big"><span>صافي الربح</span><span class="num" style="color:' + (pl.netProfit >= 0 ? 'var(--green)' : 'var(--red)') + '">' + App.money(pl.netProfit) + '</span></div>' +
        '</div>' +
      '</div>';
  }

  function repBS(self) {
    var d = self.d;
    var bs = App.balanceSheet(d, state.asOf);
    var rowsOf = function (arr) {
      return arr.map(function (r) {
        return '<tr><td>' + esc(r.name) + '</td><td class="num">' + App.money(r.amount) + '</td></tr>';
      }).join('') || '<tr><td colspan="2" class="muted">لا يوجد</td></tr>';
    };
    return head('الميزانية العمومية', companyLine(self) + ' · في ' + App.dateAr(state.asOf)) +
      '<div class="card">' + dateBar('asof') +
        '<div class="rep-section"><h4>الأصول</h4><div class="table-wrap"><table class="tbl"><tbody>' + rowsOf(bs.assets) +
          '</tbody><tfoot><tr><td>إجمالي الأصول</td><td class="num">' + App.money(bs.totalAssets) + '</td></tr></tfoot></table></div></div>' +
        '<div class="rep-section"><h4>الالتزامات</h4><div class="table-wrap"><table class="tbl"><tbody>' + rowsOf(bs.liabilities) +
          '</tbody><tfoot><tr><td>إجمالي الالتزامات</td><td class="num">' + App.money(bs.totalLiabilities) + '</td></tr></tfoot></table></div></div>' +
        '<div class="rep-section"><h4>حقوق الملكية</h4><div class="table-wrap"><table class="tbl"><tbody>' + rowsOf(bs.equity) +
          '<tr><td>صافي ربح الفترة (غير مقفل)</td><td class="num">' + App.money(bs.netProfit) + '</td></tr>' +
          '</tbody><tfoot><tr><td>إجمالي حقوق الملكية</td><td class="num">' + App.money(bs.totalEquity) + '</td></tr></tfoot></table></div></div>' +
        '<div class="tot-box">' +
          '<div class="tr"><span>إجمالي الأصول</span><span class="num">' + App.money(bs.totalAssets) + '</span></div>' +
          '<div class="tr big"><span>الالتزامات + حقوق الملكية</span><span class="num">' + App.money(bs.totalLiabEquity) + '</span></div>' +
        '</div>' +
        '<div class="check ' + (Math.abs(bs.diff) < 0.01 ? 'ok' : 'bad') + '">' +
          (Math.abs(bs.diff) < 0.01 ? 'الميزانية متوازنة ✓ الأصول = الالتزامات + حقوق الملكية' : 'فرق في الميزانية: ' + App.money(bs.diff)) +
        '</div>' +
      '</div>';
  }

  function repLED(self) {
    var d = self.d;
    var opts = d.accounts.slice().sort(function (a, b) { return a.code < b.code ? -1 : 1; }).map(function (a) {
      return '<option value="' + esc(a.code) + '"' + (a.code === state.acc ? ' selected' : '') + '>' + esc(a.code + ' — ' + a.name) + '</option>';
    }).join('');
    var led = App.ledger(d, state.acc, state.from, state.to);
    var acc = App.acc(d, state.acc) || { name: '' };
    return head('دفتر الأستاذ — ' + acc.name, companyLine(self) + ' · من ' + App.dateAr(state.from) + ' إلى ' + App.dateAr(state.to)) +
      '<div class="card">' +
        '<div class="field no-print"><label>الحساب</label><select class="input" id="rep-acc">' + opts + '</select></div>' +
        dateBar('range') +
        '<div class="table-wrap"><table class="tbl">' +
          '<thead><tr><th>التاريخ</th><th>البيان</th><th class="num">مدين</th><th class="num">دائن</th><th class="num">الرصيد</th></tr></thead><tbody>' +
          '<tr><td colspan="4" class="muted">رصيد افتتاحي</td><td class="num">' + App.money(led.opening) + '</td></tr>' +
          (led.rows.map(function (r) {
            return '<tr><td>' + esc(App.dateAr(r.date)) + '</td><td>' + esc(r.memo || r.ref) + '</td>' +
              '<td class="num">' + (r.dr ? App.money(r.dr) : '') + '</td>' +
              '<td class="num">' + (r.cr ? App.money(r.cr) : '') + '</td>' +
              '<td class="num">' + App.money(r.balance) + '</td></tr>';
          }).join('') || '<tr><td colspan="5" class="muted">مفيش حركة في الفترة</td></tr>') +
          '</tbody><tfoot><tr><td colspan="4">الرصيد الختامي</td><td class="num">' + App.money(led.closing) + '</td></tr></tfoot></table></div>' +
      '</div>';
  }

  function repVAT(self) {
    var d = self.d;
    var v = App.vatReport(d, state.from, state.to);
    return head('تقرير ضريبة القيمة المضافة', companyLine(self) + ' · من ' + App.dateAr(state.from) + ' إلى ' + App.dateAr(state.to)) +
      '<div class="card">' + dateBar('range') +
        '<div class="tot-box">' +
          '<div class="tr"><span>ضريبة المبيعات (مستحقة)</span><span class="num">' + App.money(v.outputTax) + '</span></div>' +
          '<div class="tr"><span>ضريبة المشتريات (مدفوعة)</span><span class="num">-' + App.money(v.inputTax) + '</span></div>' +
          '<div class="tr big"><span>' + (v.net >= 0 ? 'صافي الضريبة المستحقة' : 'رصيد ضريبة لصالحك') + '</span><span class="num">' + App.money(Math.abs(v.net)) + '</span></div>' +
        '</div>' +
        '<div class="hint">لو مش مسجّل ضريبة سيبه صفر في الإعدادات، والأرقام هتطلع أصفار.</div>' +
      '</div>';
  }

  function repAging(self) {
    var d = self.d;
    var a = App.aging(d, state.asOf);
    var tbl = function (rows, totals, title) {
      return '<div class="rep-section"><h4>' + title + '</h4><div class="table-wrap"><table class="tbl">' +
        '<thead><tr><th>الاسم</th><th class="num">الإجمالي</th><th class="num">0-30</th><th class="num">31-60</th><th class="num">61-90</th><th class="num">+90</th></tr></thead><tbody>' +
        (rows.map(function (r) {
          return '<tr><td>' + esc(r.name) + '</td><td class="num">' + App.money(r.total) + '</td>' +
            '<td class="num">' + (r.d0 ? App.money(r.d0) : '') + '</td>' +
            '<td class="num">' + (r.d30 ? App.money(r.d30) : '') + '</td>' +
            '<td class="num">' + (r.d60 ? App.money(r.d60) : '') + '</td>' +
            '<td class="num">' + (r.d90 ? App.money(r.d90) : '') + '</td></tr>';
        }).join('') || '<tr><td colspan="6" class="muted">لا يوجد</td></tr>') +
        '</tbody><tfoot><tr><td>الإجمالي</td><td class="num">' + App.money(totals.total) + '</td>' +
        '<td class="num">' + App.money(totals.d0) + '</td><td class="num">' + App.money(totals.d30) + '</td>' +
        '<td class="num">' + App.money(totals.d60) + '</td><td class="num">' + App.money(totals.d90) + '</td></tr></tfoot></table></div></div>';
    };
    return head('أعمار الديون', companyLine(self) + ' · في ' + App.dateAr(state.asOf)) +
      '<div class="card">' + dateBar('asof') +
        tbl(a.customers, a.customerTotals, 'مستحق لك (عملاء)') +
        tbl(a.suppliers, a.supplierTotals, 'مستحق عليك (موردون)') +
        '<div class="hint">كل رصيد موزَّع على فواتيره من الأقدم للأحدث. الإجمالي = رصيد حساب العملاء/الموردين في الميزانية.</div>' +
      '</div>';
  }

  function repStock(self) {
    var d = self.d;
    var rows = App.stock(d).sort(function (a, b) { return a.item.name < b.item.name ? -1 : 1; });
    var tv = 0;
    rows.forEach(function (r) { tv = App.r2(tv + r.value); });
    return head('تقرير المخزون', companyLine(self) + ' · في ' + App.dateAr(App.today())) +
      '<div class="card">' +
        '<div class="table-wrap"><table class="tbl">' +
          '<thead><tr><th>الصنف</th><th class="num">افتتاحي</th><th class="num">مشتريات</th><th class="num">مبيعات</th><th class="num">المتاح</th><th class="num">القيمة</th></tr></thead><tbody>' +
          (rows.map(function (r) {
            return '<tr><td>' + esc(r.item.name) + '</td>' +
              '<td class="num">' + App.qty(r.open) + '</td>' +
              '<td class="num">' + App.qty(r.inQty) + '</td>' +
              '<td class="num">' + App.qty(r.outQty) + '</td>' +
              '<td class="num">' + App.qty(r.qty) + '</td>' +
              '<td class="num">' + App.money(r.value) + '</td></tr>';
          }).join('') || '<tr><td colspan="6" class="muted">مفيش أصناف</td></tr>') +
          '</tbody><tfoot><tr><td colspan="5">إجمالي قيمة المخزون</td><td class="num">' + App.money(tv) + '</td></tr></tfoot></table></div>' +
      '</div>';
  }

  UI.mounts.reports = function () {
    var self = this;
    document.getElementById('page').addEventListener('click', function (e) {
      var el = e.target.closest('[data-act]');
      if (!el) return;
      var act = el.getAttribute('data-act');
      if (act === 'rep-tab') { state.tab = el.getAttribute('data-id'); self.render(); }
      if (act === 'rep-print') window.print();
    });
    document.getElementById('page').addEventListener('change', function (e) {
      var id = e.target.id;
      if (id === 'rep-asof') { state.asOf = e.target.value; self.render(); }
      if (id === 'rep-from') { state.from = e.target.value; self.render(); }
      if (id === 'rep-to') { state.to = e.target.value; self.render(); }
      if (id === 'rep-acc') { state.acc = e.target.value; self.render(); }
    });
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = App;
})(typeof window !== 'undefined' ? window : globalThis);
