/* ==========================================================================
   برنامج المحاسبة — ui-data.js
   المخزون والأصناف، الخزينة والبنك والسندات، العملاء والموردين وكشف الحساب.
   ========================================================================== */
(function (g) {
  'use strict';
  var App = g.App;
  var UI = App.UI;
  var esc = App.esc;

  /* -------------------------------- المخزون -------------------------------- */

  UI.views.items = function () {
    var d = this.d;
    var rows = App.stock(d).sort(function (a, b) { return a.item.name < b.item.name ? -1 : 1; });
    var totalValue = 0, totalQty = 0;
    rows.forEach(function (r) { totalValue = App.r2(totalValue + r.value); totalQty = App.r2(totalQty + r.qty); });
    return '' +
      '<div class="card tight">' +
        '<div class="row between" style="margin-bottom:8px">' +
          '<h3 style="margin:0">المخزون</h3>' +
          '<div class="actions">' +
            '<button class="btn sm ghost" data-act="price-import" aria-label="استيراد ملف قائمة الأسعار بصيغة JSON">استيراد قائمة الأسعار</button>' +
            '<button class="btn sm" data-act="item-new">+ صنف</button>' +
          '</div>' +
        '</div>' +
        '<div class="grid2">' +
          '<div class="kpi"><div class="k">عدد القطع</div><div class="v">' + App.qty(totalQty) + '</div></div>' +
          '<div class="kpi"><div class="k">قيمة المخزون بسعر الشراء</div><div class="v">' + App.money(totalValue) + '</div></div>' +
        '</div>' +
      '</div>' +
      '<div class="hint" style="margin:-2px 0 10px">استورد ملف قائمة الأسعار بصيغة JSON. على الهاتف اختر الملف من مجلد «التنزيلات». بعد الاستيراد تُحفظ التعديلات في متصفح هذا الجهاز.</div>' +
      '<div class="card">' +
        (rows.length ? '<div class="table-wrap"><table class="tbl">' +
          '<thead><tr><th>الصنف</th><th class="num">شراء</th><th class="num">بيع</th><th class="num">المتاح</th><th class="num">القيمة</th><th></th></tr></thead>' +
          '<tbody>' + rows.map(function (r) {
            var it = r.item;
            return '<tr>' +
              '<td><div style="font-weight:600">' + App.itemNameHTML(it.name, it.size) + '</div><div class="tiny muted">' + esc(it.code || '') + (it.unit ? ' · ' + esc(it.unit) : '') + '</div></td>' +
              '<td class="num">' + App.money(it.purchasePrice) + '</td>' +
              '<td class="num">' + App.money(it.salePrice) + '</td>' +
              '<td class="num">' + (r.qty < 0 ? '<span class="pill bad">' + App.qty(r.qty) + '</span>' : App.qty(r.qty)) + '</td>' +
              '<td class="num">' + App.money(r.value) + '</td>' +
              '<td><div class="actions">' +
                '<button class="icon-btn" data-act="item-edit" data-id="' + esc(it.id) + '">✎</button>' +
                '<button class="icon-btn danger" data-act="item-del" data-id="' + esc(it.id) + '">×</button>' +
              '</div></td></tr>';
          }).join('') + '</tbody></table></div>'
          : '<div class="empty">مفيش أصناف. اضغط «+ صنف» وابدأ.</div>') +
        '<div class="hint">المتاح = رصيد افتتاحي + مشتريات − مبيعات. القيمة بسعر الشراء الحالي.</div>' +
      '</div>';
  };

  UI.mounts.items = function () {
    var self = this, d = self.d;
    document.getElementById('page').addEventListener('click', function (e) {
      var el = e.target.closest('[data-act]');
      if (!el) return;
      var act = el.getAttribute('data-act'), id = el.getAttribute('data-id');
      if (act === 'item-new') self.itemForm(null);
      if (act === 'price-import') self.importPriceList();
      if (act === 'item-edit') self.itemForm(App.item(d, id));
      if (act === 'item-del') {
        var used = d.invoices.some(function (inv) {
          return (inv.lines || []).some(function (l) { return l.itemId === id; });
        });
        if (used) { self.toast('الصنف مستخدم في فواتير، مينفعش يتمسح', true); return; }
        self.confirm('حذف الصنف؟', function () {
          App.deleteItem(d, id);
          self.save(); self.toast('تم حذف الصنف'); self.render();
        });
      }
    });
  };

  // ---------- استيراد قائمة أسعار من ملف JSON (أسعار المورد تفضل على جهازه) ----------
  function priceRow(r) {
    if (!r || typeof r !== 'object') return null;
    var name = String(r.name || '').trim();
    if (!name) return null;
    var sale = Number(r.salePrice) || 0;
    var buy = Number(r.purchasePrice) || 0;
    if (!sale && !buy) return null;
    return {
      name: name,
      code: String(r.code || '').trim(),
      unit: String(r.unit || 'قطعة').trim() || 'قطعة',
      salePrice: sale,
      purchasePrice: buy,
      line: String(r.line || '').trim(),
      size: String(r.size || '').trim(),
      height: Number(r.height) || 0
    };
  }

  function itemByCode(d, code) {
    if (!code) return null;
    return d.items.filter(function (x) { return String(x.code || '') === String(code); })[0] || null;
  }

  UI.importPriceList = function () {
    var self = this;
    var input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.setAttribute('aria-label', 'اختيار ملف قائمة الأسعار بصيغة JSON');
    input.setAttribute('title', 'اختَر ملف JSON من مجلد التنزيلات');
    input.style.position = 'fixed';
    input.style.left = '-9999px';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.addEventListener('change', function () {
      var f = input.files && input.files[0];
      if (!f) { input.remove(); return; }
      var reader = new FileReader();
      reader.onload = function () {
        input.remove();
        var parsed = null;
        try { parsed = JSON.parse(String(reader.result)); }
        catch (e) { self.toast('الملف غير صالح. اختَر ملف JSON لقائمة الأسعار من مجلد التنزيلات.', true); return; }
        var list = Array.isArray(parsed) ? parsed
          : (parsed && Array.isArray(parsed.items) ? parsed.items : null);
        if (!list) { self.toast('محتوى الملف غير صحيح. اختَر ملف قائمة أسعار بصيغة JSON.', true); return; }
        var rows = list.map(priceRow).filter(Boolean);
        if (!list.length || rows.length !== list.length) { self.toast('قائمة الأسعار غير مكتملة أو غير صالحة. تأكد من وجود كود واسم وسعر لكل صنف.', true); return; }
        var existing = 0;
        rows.forEach(function (r) { if (itemByCode(self.d, r.code)) existing++; });
        var msg = 'هيتضاف ' + (rows.length - existing) + ' صنف جديد' +
          (existing ? '، وهيتحدّث سعر ' + existing + ' صنف موجود' : '') +
          '. الأسعار هتتسجّل كأسعار بيع، وأسعار الشراء تفضل زي ما هي. متأكد؟';
        self.confirm(msg, function () {
          var added = 0, updated = 0;
          rows.forEach(function (r) {
            var it = itemByCode(self.d, r.code);
            if (it) {
              it.name = r.name;
              it.unit = r.unit;
              if (r.salePrice != null) it.salePrice = r.salePrice;
              if (r.purchasePrice) it.purchasePrice = r.purchasePrice;
              if (r.line) it.line = r.line;
              if (r.size) it.size = r.size;
              if (r.height) it.height = r.height;
              updated++;
            } else {
              App.saveItem(self.d, {
                code: r.code, name: r.name, unit: r.unit,
                salePrice: r.salePrice, purchasePrice: r.purchasePrice, line: r.line, size: r.size, height: r.height, openingQty: 0
              });
              added++;
            }
          });
          self.save();
          self.render();
          self.sheet({
            title: 'تم استيراد قائمة الأسعار',
            html: '<p>أُضيف <strong>' + added + '</strong> صنف، وتم تحديث <strong>' + updated + '</strong> صنف.</p>',
            submit: 'تم',
            onSubmit: function () {}
          });
        }, 'نعم، استورد');
      };
      reader.onerror = function () { input.remove(); self.toast('تعذّرت قراءة الملف. جرّب اختيار ملف JSON من مجلد التنزيلات مرة أخرى.', true); };
      reader.readAsText(f, 'UTF-8');
    });
    input.click();
  };

  UI.itemForm = function (it) {
    var self = this, d = self.d;
    self.sheet({
      title: it ? 'تعديل صنف' : 'صنف جديد',
      fields: [
        { k: 'name', label: 'اسم الصنف', req: true, def: it ? it.name : '' },
        { k: 'code', label: 'الكود / الموديل', def: it ? (it.code || '') : '' },
        { k: 'unit', label: 'الوحدة', def: it ? (it.unit || 'قطعة') : 'قطعة' },
        { k: 'purchasePrice', label: 'سعر الشراء', type: 'number', def: it ? it.purchasePrice : 0 },
        { k: 'salePrice', label: 'سعر البيع', type: 'number', def: it ? it.salePrice : 0 },
        { k: 'openingQty', label: 'رصيد افتتاحي (كمية)', type: 'number', step: '0.01', def: it ? (it.openingQty || 0) : 0, hint: 'الكمية اللي عندك قبل ما تبدأ تسجّل فواتير. تُسجَّل بقيد افتتاحي على المخزون.' },
        { k: 'openingDate', label: 'تاريخ الرصيد الافتتاحي', type: 'date', def: it ? (it.openingDate || App.yearStart()) : App.yearStart() }
      ],
      onSubmit: function (v) {
        var obj = it || {};
        obj.name = String(v.name).trim();
        if (!obj.name) throw new Error('اكتب اسم الصنف');
        obj.code = String(v.code).trim();
        obj.unit = String(v.unit).trim() || 'قطعة';
        obj.purchasePrice = Number(v.purchasePrice) || 0;
        obj.salePrice = Number(v.salePrice) || 0;
        obj.openingQty = Number(v.openingQty) || 0;
        obj.openingDate = v.openingDate || App.yearStart();
        App.saveItem(d, obj);
        self.save();
        self.toast('تم حفظ الصنف');
        self.render();
      }
    });
  };

  /* --------------------------- الخزينة والبنك --------------------------- */

  UI.views.cash = function () {
    var d = this.d;
    var cash = App.cashAccounts(d);
    var bal = App.balances(d, null);
    var sel = this.route.id && App.acc(d, this.route.id) ? this.route.id : (cash[0] ? cash[0].code : null);
    var total = 0;
    cash.forEach(function (a) { total = App.r2(total + (bal[a.code] || { bal: 0 }).bal); });

    var accCards = cash.map(function (a) {
      var b = (bal[a.code] || { bal: 0 }).bal;
      return '<div class="list-item" data-act="go" data-view="cash" data-id="' + esc(a.code) + '">' +
        '<div class="li-main"><div class="li-title">' + esc(a.name) + (a.code === sel ? ' <span class="pill">معروض</span>' : '') + '</div>' +
        '<div class="li-sub">' + (a.sub === 'bank' ? 'بنك' : 'نقدية') + ' · كود ' + esc(a.code) + '</div></div>' +
        '<div class="li-amt">' + App.money(b) + '</div></div>';
    }).join('');

    var led = sel ? App.ledger(d, sel, null, null) : { rows: [], closing: 0 };
    var rows = led.rows.slice().reverse().slice(0, 40);
    var accName = sel && App.acc(d, sel) ? App.acc(d, sel).name : '';

    return '' +
      '<div class="card tight">' +
        '<div class="row between" style="margin-bottom:8px"><h3 style="margin:0">الخزينة والبنك</h3>' +
          '<span class="pill">الإجمالي ' + App.money(total) + '</span></div>' +
        '<div class="row" style="margin-bottom:8px">' +
          '<button class="btn sm" data-act="pay-new" data-id="receipt">+ سند قبض</button>' +
          '<button class="btn sm ghost" data-act="pay-new" data-id="payment">+ سند صرف</button>' +
        '</div>' +
        '<div class="list">' + (accCards || '<div class="empty">مفيش حسابات خزينة. ضيفها من دليل الحسابات.</div>') + '</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-h"><h3>حركة ' + esc(accName) + '</h3><span class="pill">الرصيد ' + App.money(led.closing) + '</span></div>' +
        (rows.length ? '<div class="table-wrap"><table class="tbl">' +
          '<thead><tr><th>التاريخ</th><th>البيان</th><th class="num">وارد</th><th class="num">صادر</th><th class="num">الرصيد</th></tr></thead><tbody>' +
          rows.map(function (r) {
            return '<tr><td>' + esc(App.dateAr(r.date)) + '</td><td>' + esc(r.memo || r.ref) + '</td>' +
              '<td class="num">' + (r.dr ? App.money(r.dr) : '') + '</td>' +
              '<td class="num">' + (r.cr ? App.money(r.cr) : '') + '</td>' +
              '<td class="num">' + App.money(r.balance) + '</td></tr>';
          }).join('') + '</tbody></table></div>'
          : '<div class="empty">مفيش حركة على الحساب ده.</div>') +
        '<div class="hint">بيظهر آخر 40 حركة. التفاصيل الكاملة في دفتر الأستاذ من التقارير.</div>' +
      '</div>';
  };

  UI.mounts.cash = function () {
    var self = this;
    document.getElementById('page').addEventListener('click', function (e) {
      var el = e.target.closest('[data-act="pay-new"]');
      if (!el) return;
      self.paymentForm(el.getAttribute('data-id') === 'payment' ? 'payment' : 'receipt');
    });
  };

  UI.views['payment-new'] = function () { return UI.views.cash.call(this); };
  UI.mounts['payment-new'] = function () {
    UI.mounts.cash.call(this);
    this.paymentForm(this.route.id === 'payment' ? 'payment' : 'receipt');
  };

  UI.paymentForm = function (kind) {
    var self = this, d = self.d;
    var isReceipt = kind === 'receipt';
    var partners = d.partners.filter(function (p) { return p.type === (isReceipt ? 'customer' : 'supplier'); });
    var cash = App.cashAccounts(d);
    self.sheet({
      title: isReceipt ? 'سند قبض من عميل' : 'سند صرف لمورد',
      fields: [
        { k: 'date', label: 'التاريخ', type: 'date', def: App.today(), req: true },
        {
          k: 'partnerId', label: isReceipt ? 'العميل' : 'المورد', type: 'select',
          options: [{ v: '', t: '— بدون طرف —' }].concat(partners.map(function (p) { return { v: p.id, t: p.name + ' (رصيد ' + App.money(App.partnerBalance(d, p.id)) + ')' }; }))
        },
        { k: 'amount', label: 'المبلغ', type: 'number', req: true, def: '' },
        { k: 'account', label: isReceipt ? 'يُضاف إلى' : 'يُخصم من', type: 'select', options: cash.map(function (a) { return { v: a.code, t: a.name }; }) },
        { k: 'note', label: 'ملاحظات', def: '' }
      ],
      onSubmit: function (v) {
        var amt = Number(v.amount) || 0;
        if (amt <= 0) throw new Error('اكتب مبلغ أكبر من صفر');
        App.savePayment(d, {
          kind: kind, date: v.date || App.today(), partnerId: v.partnerId || null,
          amount: amt, account: v.account, note: v.note
        });
        self.save();
        self.toast(isReceipt ? 'تم تسجيل سند القبض' : 'تم تسجيل سند الصرف');
        self.render();
      }
    });
  };

  /* ------------------------- العملاء والموردون ------------------------- */

  var partnerTab = 'customer';

  UI.views.partners = function () {
    var d = this.d;
    var list = d.partners.filter(function (p) { return p.type === partnerTab; });
    var rows = list.map(function (p) {
      var b = App.partnerBalance(d, p.id);
      return '<div class="list-item">' +
        '<div class="li-main" data-act="go" data-view="partner" data-id="' + esc(p.id) + '">' +
          '<div class="li-title">' + esc(p.name) + '</div>' +
          '<div class="li-sub">' + esc(p.phone || 'بدون تليفون') + ' · كشف حساب ›</div>' +
        '</div>' +
        '<div class="li-amt">' + App.money(b) + '</div>' +
        '<button class="icon-btn" data-act="prt-edit" data-id="' + esc(p.id) + '">✎</button>' +
      '</div>';
    }).join('');
    var tot = 0;
    list.forEach(function (p) { tot = App.r2(tot + App.partnerBalance(d, p.id)); });
    return '' +
      '<div class="card tight">' +
        '<div class="row between" style="margin-bottom:8px">' +
          '<div class="rep-tabs" style="margin:0">' +
            '<button class="rep-tab' + (partnerTab === 'customer' ? ' on' : '') + '" data-act="prt-tab" data-id="customer">عملاء</button>' +
            '<button class="rep-tab' + (partnerTab === 'supplier' ? ' on' : '') + '" data-act="prt-tab" data-id="supplier">موردون</button>' +
          '</div>' +
          '<button class="btn sm" data-act="prt-new">+ جديد</button>' +
        '</div>' +
        '<div class="kpi"><div class="k">' + (partnerTab === 'customer' ? 'إجمالي المستحق لك' : 'إجمالي المستحق عليك') + '</div>' +
          '<div class="v">' + App.money(tot) + '</div></div>' +
      '</div>' +
      '<div class="card">' +
        (rows ? '<div class="list">' + rows + '</div>' : '<div class="empty">مفيش ' + (partnerTab === 'customer' ? 'عملاء' : 'موردين') + ' لسه.</div>') +
      '</div>';
  };

  UI.mounts.partners = function () {
    var self = this, d = self.d;
    document.getElementById('page').addEventListener('click', function (e) {
      var el = e.target.closest('[data-act]');
      if (!el) return;
      var act = el.getAttribute('data-act'), id = el.getAttribute('data-id');
      if (act === 'prt-tab') { partnerTab = id; self.render(); }
      if (act === 'prt-new') self.partnerForm(partnerTab, function () { self.render(); });
      if (act === 'prt-edit') self.partnerForm(partnerTab, function () { self.render(); }, App.partner(d, id));
    });
  };

  UI.partnerForm = function (type, done, existing) {
    var self = this, d = self.d;
    var p = existing || null;
    self.sheet({
      title: p ? 'تعديل بيانات' : (type === 'customer' ? 'عميل جديد' : 'مورد جديد'),
      fields: [
        { k: 'name', label: 'الاسم', req: true, def: p ? p.name : '' },
        { k: 'phone', label: 'التليفون', def: p ? (p.phone || '') : '' },
        { k: 'note', label: 'ملاحظات', def: p ? (p.note || '') : '' }
      ],
      onSubmit: function (v) {
        var name = String(v.name).trim();
        if (!name) throw new Error('اكتب الاسم');
        var obj = p || { id: App.uid('prt'), type: type };
        obj.name = name;
        obj.phone = String(v.phone).trim();
        obj.note = String(v.note).trim();
        if (!p) d.partners.push(obj);
        self.save();
        self.toast('تم الحفظ');
        if (done) done(obj); else self.render();
      }
    });
  };

  UI.views.partner = function () {
    var d = this.d;
    var p = App.partner(d, this.route.id);
    if (!p) return '<div class="card"><div class="empty">الطرف مش موجود.</div></div>';
    var st = App.statement(d, p.id, null, App.today());
    var rows = st.rows.slice().reverse();
    return '' +
      '<div class="row no-print" style="margin-bottom:10px">' +
        '<button class="btn sm ghost" data-act="go" data-view="partners">‹ رجوع</button>' +
        '<div class="grow"></div>' +
        '<button class="btn sm ghost" data-act="prt-stmt-print">طباعة</button>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-h"><h3>' + esc(p.name) + '</h3><span class="pill">' + (p.type === 'supplier' ? 'مورد' : 'عميل') + '</span></div>' +
        '<div class="tiny muted">' + esc(p.phone || '') + '</div>' +
        '<div class="kpis" style="margin-top:10px">' +
          '<div class="kpi"><div class="k">الرصيد الحالي</div><div class="v">' + App.money(App.partnerBalance(d, p.id)) + '</div></div>' +
          '<div class="kpi"><div class="k">عدد الحركات</div><div class="v">' + rows.length + '</div></div>' +
        '</div>' +
      '</div>' +
      '<div class="card">' +
        '<h3>كشف حساب</h3>' +
        (rows.length ? '<div class="table-wrap"><table class="tbl">' +
          '<thead><tr><th>التاريخ</th><th>البيان</th><th class="num">مدين</th><th class="num">دائن</th><th class="num">الرصيد</th></tr></thead><tbody>' +
          rows.map(function (r) {
            return '<tr><td>' + esc(App.dateAr(r.date)) + '</td><td>' + esc(r.memo || r.ref) + '</td>' +
              '<td class="num">' + (r.dr ? App.money(r.dr) : '') + '</td>' +
              '<td class="num">' + (r.cr ? App.money(r.cr) : '') + '</td>' +
              '<td class="num">' + App.money(r.balance) + '</td></tr>';
          }).join('') + '</tbody></table></div>' : '<div class="empty">مفيش حركات.</div>') +
      '</div>';
  };

  UI.mounts.partner = function () {
    var self = this;
    document.getElementById('page').addEventListener('click', function (e) {
      if (e.target.closest('[data-act="prt-stmt-print"]')) window.print();
    });
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = App;
})(typeof window !== 'undefined' ? window : globalThis);
