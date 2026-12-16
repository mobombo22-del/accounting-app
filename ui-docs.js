/* ==========================================================================
   برنامج المحاسبة — ui-docs.js
   الفواتير: القائمة، شاشة الفاتورة (طباعة/واتساب)، ومحرر الفاتورة.
   ========================================================================== */
(function (g) {
  'use strict';
  var App = g.App;
  var UI = App.UI;
  var esc = App.esc;
  var invFilter = 'all';

  /* ------------------------------ قائمة الفواتير ------------------------------ */

  UI.views.invoices = function () {
    var d = this.d;
    var rows = d.invoices.slice().sort(function (a, b) {
      if (a.date === b.date) return (b.no || 0) - (a.no || 0);
      return a.date < b.date ? 1 : -1;
    });
    if (invFilter !== 'all') rows = rows.filter(function (x) { return x.type === invFilter; });
    var totalSale = 0, totalPur = 0;
    d.invoices.forEach(function (i) {
      var t = App.invTotals(i);
      if (i.type === 'sale') totalSale = App.r2(totalSale + t.total); else totalPur = App.r2(totalPur + t.total);
    });
    var fbtn = function (v, t) {
      return '<button class="rep-tab' + (invFilter === v ? ' on' : '') + '" data-act="inv-filter" data-id="' + v + '">' + t + '</button>';
    };
    return '' +
      '<div class="card tight">' +
        '<div class="row between" style="margin-bottom:8px">' +
          '<button class="btn sm" data-act="go" data-view="invoice-edit" data-id="new-sale">+ فاتورة بيع</button>' +
          '<button class="btn sm ghost" data-act="go" data-view="invoice-edit" data-id="new-purchase">+ فاتورة شراء</button>' +
        '</div>' +
        '<div class="grid2">' +
          '<div class="kpi"><div class="k">إجمالي المبيعات</div><div class="v">' + App.money(totalSale) + '</div></div>' +
          '<div class="kpi"><div class="k">إجمالي المشتريات</div><div class="v">' + App.money(totalPur) + '</div></div>' +
        '</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="rep-tabs">' + fbtn('all', 'الكل') + fbtn('sale', 'بيع') + fbtn('purchase', 'شراء') + '</div>' +
        (rows.length ? '<div class="list">' + rows.map(function (inv) {
          var t = App.invTotals(inv);
          var p = App.partner(d, inv.partnerId);
          var pill = t.remaining > 0.005
            ? '<span class="pill warn">متبقي ' + App.money(t.remaining) + '</span>'
            : '<span class="pill ok">مدفوعة</span>';
          return '<div class="list-item">' +
            '<div class="li-main" data-act="go" data-view="invoice" data-id="' + esc(inv.id) + '">' +
              '<div class="li-title">' + (inv.type === 'sale' ? 'بيع' : 'شراء') + ' ' + esc(inv.no) + ' — ' + esc(p ? p.name : 'بدون طرف') + '</div>' +
              '<div class="li-sub">' + esc(App.dateAr(inv.date)) + ' · ' + pill + '</div>' +
            '</div>' +
            '<div class="li-amt">' + App.money(t.total) + '</div>' +
          '</div>';
        }).join('') + '</div>' : '<div class="empty">مفيش فواتير. اضغط «فاتورة بيع» وابدأ.</div>') +
      '</div>';
  };

  UI.mounts.invoices = function () {
    var self = this;
    document.getElementById('page').addEventListener('click', function (e) {
      var el = e.target.closest('[data-act="inv-filter"]');
      if (!el) return;
      invFilter = el.getAttribute('data-id');
      self.render();
    });
  };

  /* ------------------------------ شاشة الفاتورة ------------------------------ */

  UI.invText = function (inv) {
    var d = this.d;
    var t = App.invTotals(inv);
    var p = App.partner(d, inv.partnerId);
    var L = [];
    L.push((inv.type === 'sale' ? 'فاتورة بيع' : 'فاتورة شراء') + ' رقم ' + inv.no);
    if (d.company && d.company.name) L.push(d.company.name);
    L.push('التاريخ: ' + App.dateAr(inv.date));
    L.push((inv.type === 'sale' ? 'العميل: ' : 'المورد: ') + (p ? p.name : 'بدون طرف'));
    if (p && p.phone) L.push('تليفون: ' + p.phone);
    L.push('------------------------');
    inv.lines.forEach(function (l, i) {
      L.push((i + 1) + ') ' + l.name + ' — ' + App.qty(l.qty) + ' × ' + App.money(l.price) + ' = ' + App.money((Number(l.qty) || 0) * (Number(l.price) || 0)));
    });
    L.push('------------------------');
    L.push('الإجمالي قبل الخصم: ' + App.money(t.subtotal));
    if (t.discount) L.push('الخصم' + (Number(inv.discountPct) > 0 ? ' ' + Number(inv.discountPct) + '%' : '') + ': ' + App.money(t.discount));
    if (t.tax) L.push('ضريبة ' + t.taxRate + '%: ' + App.money(t.tax));
    L.push('الإجمالي: ' + App.money(t.total) + ' ' + (d.settings.currency || ''));
    if (t.paid) {
      L.push('المدفوع: ' + App.money(t.paid));
      L.push('المتبقي: ' + App.money(t.remaining));
    }
    if (inv.notes) L.push('ملاحظات: ' + inv.notes);
    return L.join('\n');
  };

  UI.views.invoice = function () {
    var d = this.d;
    var inv = d.invoices.filter(function (x) { return x.id === this.route.id; }, this)[0];
    if (!inv) return '<div class="card"><div class="empty">الفاتورة مش موجودة. <button class="link-btn" data-act="go" data-view="invoices">رجوع للفواتير</button></div></div>';
    var t = App.invTotals(inv);
    var p = App.partner(d, inv.partnerId);
    var title = inv.type === 'sale' ? 'فاتورة بيع' : 'فاتورة شراء';
    var docNo = (inv.type === 'sale' ? d.settings.salePrefix : d.settings.purPrefix) + inv.no;
    var rows = inv.lines.map(function (l, i) {
      return '<tr><td class="num" style="vertical-align:top">' + (i + 1) + '</td><td>' + App.itemNameHTML(l.name, (App.item(d, l.itemId) || {}).size) + '</td>' +
        '<td class="num">' + App.qty(l.qty) + '</td>' +
        '<td class="num">' + App.money(l.price) + '</td>' +
        '<td class="num">' + App.money((Number(l.qty) || 0) * (Number(l.price) || 0)) + '</td></tr>';
    }).join('');
    return '' +
      '<div class="row no-print" style="margin-bottom:10px">' +
        '<button class="btn sm ghost" data-act="go" data-view="invoices">‹ الفواتير</button>' +
        '<div class="grow"></div>' +
        '<button class="btn sm ghost" data-act="go" data-view="invoice-edit" data-id="' + esc(inv.id) + '">تعديل</button>' +
        '<button class="btn sm danger" data-act="inv-del" data-id="' + esc(inv.id) + '">حذف</button>' +
      '</div>' +
      '<div class="doc">' +
        '<div class="doc-head">' +
          '<div><div class="doc-title">' + title + '</div><div class="small muted">رقم ' + esc(docNo) + '</div></div>' +
          '<div class="doc-meta">' +
            '<div style="font-weight:700;color:var(--ink)">' + esc(d.company.name || 'five stars company') + '</div>' +
            (d.company.phone ? '<div>' + esc(d.company.phone) + '</div>' : '') +
            (d.company.address ? '<div>' + esc(d.company.address) + '</div>' : '') +
            '<div>' + esc(App.dateAr(inv.date)) + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="doc-parties">' +
          '<div><div class="lbl">' + (inv.type === 'sale' ? 'العميل' : 'المورد') + '</div>' +
            '<div>' + esc(p ? p.name : 'بدون طرف') + '</div>' +
            (p && p.phone ? '<div class="tiny muted">' + esc(p.phone) + '</div>' : '') + '</div>' +
          '<div><div class="lbl">الحالة</div><div>' +
            (t.remaining > 0.005 ? 'متبقي ' + App.money(t.remaining) : 'مدفوعة بالكامل') + '</div></div>' +
        '</div>' +
        '<div class="table-wrap"><table class="tbl">' +
          '<thead><tr><th>#</th><th>الصنف</th><th class="num">الكمية</th><th class="num">السعر</th><th class="num">الإجمالي</th></tr></thead>' +
          '<tbody>' + rows + '</tbody></table></div>' +
        '<div class="doc-totals">' +
          '<div class="tr"><span>الإجمالي قبل الخصم</span><span class="num">' + App.money(t.subtotal) + '</span></div>' +
          (t.discount ? '<div class="tr"><span>الخصم' + (Number(inv.discountPct) > 0 ? ' ' + Number(inv.discountPct) + '%' : '') + '</span><span class="num">-' + App.money(t.discount) + '</span></div>' : '') +
          (t.tax ? '<div class="tr"><span>ضريبة ' + t.taxRate + '%</span><span class="num">' + App.money(t.tax) + '</span></div>' : '') +
          '<div class="tr total"><span>الإجمالي</span><span class="num">' + App.money(t.total) + ' ' + esc(d.settings.currency || '') + '</span></div>' +
          (t.paid ? '<div class="tr"><span>المدفوع</span><span class="num">' + App.money(t.paid) + '</span></div>' : '') +
          (t.paid ? '<div class="tr"><span>المتبقي</span><span class="num">' + App.money(t.remaining) + '</span></div>' : '') +
        '</div>' +
        (inv.notes ? '<div class="doc-note">' + esc(inv.notes) + '</div>' : '') +
        '<div class="doc-sign"><span>توقيع البائع</span><span>توقيع ' + (inv.type === 'sale' ? 'العميل' : 'المورد') + '</span></div>' +
      '</div>' +
      '<div class="card no-print" style="margin-top:12px">' +
        '<div class="row">' +
          '<button class="btn grow wa-send-button" data-act="share-wa" data-src="doc-text">إرسال الفاتورة على واتساب</button>' +
          '<button class="btn ghost grow" data-act="print">طباعة / PDF</button>' +
          '<button class="btn ghost grow" data-act="copy" data-src="doc-text">نسخ النص</button>' +
        '</div>' +
        '<div class="hint">يفتح واتساب ونص الفاتورة جاهز. اختَر جهة الاتصال واضغط إرسال. لن تُرسل الفاتورة تلقائيًا.</div>' +
        '<div class="hint">الطباعة من المتصفح تطلع الفاتورة على ورقة نضيفة، وتقدر تحفظها PDF من نافذة الطباعة.</div>' +
      '</div>' +
      '<textarea id="doc-text" class="hidden">' + esc(this.invText(inv)) + '</textarea>';
  };

  UI.mounts.invoice = function () {
    var self = this;
    document.getElementById('page').addEventListener('click', function (e) {
      var el = e.target.closest('[data-act="inv-del"]');
      if (!el) return;
      var id = el.getAttribute('data-id');
      self.confirm('حذف الفاتورة وكل قيودها؟', function () {
        App.deleteInvoice(self.d, id);
        self.save();
        self.toast('تم حذف الفاتورة');
        self.go('invoices');
      });
    });
  };

  /* ------------------------------ محرر الفاتورة ------------------------------ */

  UI.newLine = function (type) {
    return { itemId: '', name: '', qty: 1, price: 0, cost: 0, desc: '' };
  };

  UI.views['invoice-edit'] = function () {
    var d = this.d;
    var id = this.route.id;
    var src = null;
    if (id && id !== 'new-sale' && id !== 'new-purchase') {
      src = d.invoices.filter(function (x) { return x.id === id; })[0] || null;
    }
    if (src) {
      this._draft = JSON.parse(JSON.stringify(src));
      this._isEdit = true;
    } else {
      var type = id === 'new-purchase' ? 'purchase' : 'sale';
      this._draft = {
        id: null, type: type, date: App.today(), partnerId: '',
        lines: [], discount: 0, discountPct: 0,
        taxRate: d.settings.taxEnabled ? (Number(d.settings.taxRate) || 0) : 0,
        paid: 0, account: App.SYS.cash, notes: ''
      };
      this._isEdit = false;
    }
    var draft = this._draft;
    if (!draft.lines.length) draft.lines.push(this.newLine(draft.type));

    var isSale = draft.type === 'sale';
    var pType = isSale ? 'customer' : 'supplier';
    var partners = d.partners.filter(function (p) { return p.type === pType; });
    var cash = App.cashAccounts(d);
    var partnerOpts = '<option value="">— بدون طرف (نقدي) —</option>' + partners.map(function (p) {
      return '<option value="' + esc(p.id) + '"' + (String(p.id) === String(draft.partnerId) ? ' selected' : '') + '>' + esc(p.name) + '</option>';
    }).join('');
    var cashOpts = cash.map(function (a) {
      return '<option value="' + esc(a.code) + '"' + (a.code === draft.account ? ' selected' : '') + '>' + esc(a.name) + '</option>';
    }).join('');

    return '' +
      '<div class="card">' +
        '<div class="card-h"><h3>' + (this._isEdit ? 'تعديل ' : '') + (isSale ? 'فاتورة بيع' : 'فاتورة شراء') + '</h3>' +
          '<span class="pill">' + (this._isEdit ? 'رقم ' + esc(draft.no) : 'رقم تلقائي') + '</span></div>' +
        '<div class="field"><label>' + (isSale ? 'العميل' : 'المورد') + '</label>' +
          '<div class="row"><select class="input grow" id="f-partner">' + partnerOpts + '</select>' +
          '<button class="btn sm ghost" id="btn-add-partner" type="button">+ جديد</button></div>' +
        '</div>' +
        '<div class="grid2">' +
          '<div class="field"><label>التاريخ</label><input class="input" type="date" id="f-date" value="' + esc(draft.date) + '"></div>' +
          '<div class="field"><label>' + (isSale ? 'التحصيل في' : 'الدفع من') + '</label><select class="input" id="f-account">' + cashOpts + '</select></div>' +
        '</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-h"><h3>البنود</h3><button class="btn sm" id="btn-add-line" type="button">+ بند</button></div>' +
        '<div id="lines"></div>' +
        (d.items.length ? '' : '<div class="hint">مفيش أصناف في المخزون. <button class="link-btn" data-act="go" data-view="items">أضف أصناف الأول</button> — أو استخدم «سطر حر».</div>') +
      '</div>' +
      '<div class="card">' +
        '<div class="tot-box" id="inv-totals">' +
          '<div class="tr"><span>الإجمالي قبل الخصم</span><span class="num" id="t-sub">0.00</span></div>' +
          '<div class="tr"><span>خصم الفاتورة (مبلغ)</span><span style="width:110px"><input class="input num" type="number" step="0.01" min="0" id="f-discount" value="' + esc(draft.discount || 0) + '"></span></div>' +
          (isSale ? '<div class="tr"><span>خصم بالنسبة %</span><span style="width:110px"><input class="input num" type="number" step="0.01" min="0" max="100" id="f-discount-pct" placeholder="0" value="' + esc(draft.discountPct || '') + '"></span></div>' : '') +
          '<div class="tr"><span>نسبة الضريبة %</span><span style="width:110px"><input class="input num" type="number" step="0.01" min="0" id="f-taxrate" value="' + esc(draft.taxRate || 0) + '"></span></div>' +
          '<div class="tr"><span>قيمة الضريبة</span><span class="num" id="t-tax">0.00</span></div>' +
          '<div class="tr big"><span>الإجمالي</span><span class="num" id="t-total">0.00</span></div>' +
          '<div class="tr"><span>المدفوع</span><span style="width:110px"><input class="input num" type="number" step="0.01" min="0" id="f-paid" value="' + esc(draft.paid || 0) + '"></span></div>' +
          '<div class="tr"><span>المتبقي</span><span class="num" id="t-rem">0.00</span></div>' +
        '</div>' +
        '<div class="field" style="margin-top:10px"><label>ملاحظات (تظهر في الفاتورة)</label>' +
          '<textarea class="input" id="f-notes" rows="2">' + esc(draft.notes || '') + '</textarea></div>' +
        '<div class="row" style="margin-top:10px">' +
          '<button class="btn grow" id="btn-save-inv">حفظ الفاتورة</button>' +
          '<button class="btn ghost" data-act="back">إلغاء</button>' +
        '</div>' +
      '</div>';
  };

  UI.mounts['invoice-edit'] = function () {
    var self = this, d = self.d, draft = self._draft;
    var linesEl = document.getElementById('lines');
    var isSale = draft.type === 'sale';
    var stockMap = {};
    App.stock(d).forEach(function (r) { stockMap[r.id] = r.qty; });

    var itemQueries = {};
    var itemFilters = {};

    function normalizeSearch(value) {
      return String(value || '').toLowerCase()
        .replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); })
        .replace(/[۰-۹]/g, function (d) { return String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)); })
        .replace(/[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '')
        .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
        .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
        .replace(/\s+/g, ' ').trim();
    }

    function filterFor(i) {
      if (!itemFilters[i]) itemFilters[i] = { line: '', size: '', height: '' };
      return itemFilters[i];
    }

    function filterOptions(key, i) {
      var values = {};
      var filters = filterFor(i);
      var order = ['line', 'size', 'height'];
      var keyIndex = order.indexOf(key);
      d.items.forEach(function (it) {
        for (var j = 0; j < keyIndex; j++) {
          var prior = order[j];
          if (filters[prior] && normalizeSearch(it[prior]) !== normalizeSearch(filters[prior])) return;
        }
        var value = it[key];
        if (value !== null && value !== undefined && String(value).trim()) values[String(value)] = true;
      });
      return Object.keys(values).sort(function (a, b) {
        var an = Number(a), bn = Number(b);
        if (isFinite(an) && isFinite(bn)) return an - bn;
        return a.localeCompare(b, 'ar');
      });
    }

    function filterSelectHTML(i, key, label) {
      var filters = filterFor(i);
      var options = filterOptions(key, i);
      var direction = key === 'size' ? 'ltr' : 'rtl';
      return '<select class="input item-filter" data-k="itemFilter" data-i="' + i + '" data-filter="' + key + '" aria-label="' + label + '" dir="' + direction + '">' +
        '<option value="">' + label + '</option>' + options.map(function (value) {
          return '<option value="' + esc(value) + '"' + (String(filters[key]) === value ? ' selected' : '') + '>' + esc(value) + '</option>';
        }).join('') + '</select>';
    }

    function refreshFilterRow(i, changedKey) {
      var order = ['line', 'size', 'height'];
      var filters = filterFor(i);
      for (var j = order.indexOf(changedKey) + 1; j < order.length; j++) filters[order[j]] = '';
      var row = linesEl.querySelector('.line-row[data-i="' + i + '"] .item-filter-row');
      if (row) row.innerHTML = filterSelectHTML(i, 'line', 'النوع') + filterSelectHTML(i, 'size', 'المقاس') + filterSelectHTML(i, 'height', 'الارتفاع');
    }

    function matchingItems(query, i) {
      var tokens = normalizeSearch(query).split(' ').filter(Boolean);
      var filters = filterFor(i);
      if (!tokens.length && !filters.line && !filters.size && !filters.height) return [];
      return d.items.filter(function (it) {
        if (filters.line && normalizeSearch(it.line) !== normalizeSearch(filters.line)) return false;
        if (filters.size && normalizeSearch(it.size) !== normalizeSearch(filters.size)) return false;
        if (filters.height && normalizeSearch(it.height) !== normalizeSearch(filters.height)) return false;
        var size = String(it.size || '');
        var searchFields = [it.name, it.code, size, it.line, it.height];
        if (/\/2$/.test(size)) {
          var width = size.match(/^(\d{2,3})\*/);
          searchFields.push(size.replace(/\/2$/, '/200'));
          if (width) searchFields.push(width[1] + '*200');
        }
        var fields = searchFields.map(normalizeSearch);
        return tokens.every(function (token) {
          return fields.some(function (field) { return field.indexOf(token) >= 0; });
        });
      }).sort(function (a, b) { return a.name < b.name ? -1 : (a.name > b.name ? 1 : 0); });
    }

    function itemMatchesHTML(i, query) {
      var filters = filterFor(i);
      var active = !!normalizeSearch(query) || !!filters.line || !!filters.size || !!filters.height;
      if (!active) return '';
      var matches = matchingItems(query, i);
      if (!matches.length) return '<div class="item-search-empty">مفيش أصناف مطابقة. جرّب تغيير البحث أو الفلاتر.</div>';
      var shown = matches.slice(0, 12);
      return '<div class="item-search-list" role="listbox" aria-label="نتائج البحث عن الأصناف">' +
        shown.map(function (it) {
          var details = [it.size ? '<bdi dir="ltr" class="size-ltr">' + esc(it.size) + '</bdi>' : '', it.height ? esc(it.height) + ' سم' : ''].filter(Boolean).join(' · ');
          var priceLabel = isSale ? 'بيع ' + App.money(it.salePrice) : 'شراء ' + App.money(it.purchasePrice);
          return '<button class="item-match" type="button" role="option" data-act="item-pick" data-i="' + i + '" data-item-id="' + esc(it.id) + '">' +
            '<span class="item-match-main"><strong>' + App.itemNameHTML(it.name, it.size) + '</strong>' +
              '<span class="tiny muted">' + details + '</span></span>' +
            '<span class="item-match-prices"><span>' + priceLabel + '</span></span>' +
          '</button>';
        }).join('') +
        (matches.length > shown.length ? '<div class="item-search-more">أول ' + shown.length + ' من ' + matches.length + ' نتيجة. ضيّق البحث أو استخدم الفلاتر.</div>' : '') +
      '</div>';
    }

    function selectedItemHTML(l, i) {
      if (!l.itemId) return '';
      var it = App.item(d, l.itemId);
      if (!it) return '';
      return '<div class="item-selected"><strong>' + App.itemNameHTML(it.name, it.size) + '</strong>' +
        '<span class="tiny muted">' + '<bdi dir="ltr">' + esc([it.code, it.size].filter(Boolean).join(' · ')) + '</bdi>' + '</span>' +
        '<button class="link-btn" type="button" data-act="line-item-clear" data-i="' + i + '">إزالة الصنف</button></div>';
    }

    function lineHTML(l, i) {
      var query = itemQueries[i] || '';
      return '<div class="line-row" data-i="' + i + '">' +
        '<div class="item-picker"><span class="lbl">الصنف</span>' + selectedItemHTML(l, i) +
          '<div class="item-filter-row">' + filterSelectHTML(i, 'line', 'النوع') + filterSelectHTML(i, 'size', 'المقاس') + filterSelectHTML(i, 'height', 'الارتفاع') + '</div>' +
          '<input class="input" type="search" inputmode="search" enterkeyhint="search" autocomplete="off" data-k="itemSearch" data-i="' + i + '" ' +
            'aria-label="ابحث عن الصنف بالاسم أو الكود أو المقاس" placeholder="' + (l.itemId ? 'ابحث لتغيير الصنف' : 'اكتب الاسم أو الكود أو المقاس') + '" value="' + esc(query) + '">' +
          '<div id="item-matches-' + i + '" class="item-search-results">' + itemMatchesHTML(i, query) + '</div>' +
          (l.itemId ? '' : '<input class="input" style="margin-top:4px" data-k="desc" data-i="' + i + '" placeholder="أو اكتب وصف بند حر" value="' + esc(l.desc || '') + '">') +
        '</div>' +
        '<div><span class="lbl">الكمية</span><input class="input num" type="number" step="0.01" min="0" data-k="qty" data-i="' + i + '" value="' + esc(l.qty) + '"></div>' +
        '<div><span class="lbl">السعر</span><input class="input num" type="number" step="0.01" min="0" data-k="price" data-i="' + i + '" value="' + esc(l.price) + '"></div>' +
        '<div><span class="lbl">الإجمالي</span><div class="input num" id="lt-' + i + '" style="background:var(--soft)">' + App.money((Number(l.qty) || 0) * (Number(l.price) || 0)) + '</div></div>' +
        '<button class="del" type="button" data-act="line-del" data-i="' + i + '">×</button>' +
      '</div>';
    }

    function updateItemMatches(i, query) {
      var results = document.getElementById('item-matches-' + i);
      if (results) results.innerHTML = itemMatchesHTML(i, query);
    }

    function chooseItem(i, itemId) {
      var it = App.item(d, itemId);
      var l = draft.lines[i];
      if (!it || !l) return;
      l.itemId = itemId;
      l.name = it.name;
      l.price = isSale ? (Number(it.salePrice) || 0) : (Number(it.purchasePrice) || 0);
      l.cost = Number(it.purchasePrice) || 0;
      if (!l.qty) l.qty = 1;
      itemQueries[i] = '';
      paintLines();
      var qty = linesEl.querySelector('[data-k="qty"][data-i="' + i + '"]');
      if (qty) qty.focus();
    }

    function paintLines() {
      linesEl.innerHTML = draft.lines.map(lineHTML).join('') +
        (draft.lines.length ? '' : '<div class="empty">ضيف بند بالزر فوق</div>');
      paintTotals();
    }

    function paintTotals() {
      var t = App.invTotals(draft);
      document.getElementById('t-sub').textContent = App.money(t.subtotal);
      document.getElementById('t-tax').textContent = App.money(t.tax);
      document.getElementById('t-total').textContent = App.money(t.total);
      document.getElementById('t-rem').textContent = App.money(t.remaining);
      // مزامنة خانة الخصم: النسبة هي الأصل لو مستخدمة، وإلا المبلغ هو الأصل
      var amtEl = document.getElementById('f-discount');
      var pctEl = document.getElementById('f-discount-pct');
      if (amtEl && document.activeElement !== amtEl) amtEl.value = t.discount ? t.discount : '';
      if (pctEl && document.activeElement !== pctEl) {
        var p = Number(draft.discountPct) > 0 ? Number(draft.discountPct)
          : (t.subtotal > 0 && t.discount > 0 ? App.r2(t.discount / t.subtotal * 100) : 0);
        pctEl.value = p ? p : '';
      }
    }

    function updateRowTotal(i) {
      var el = document.getElementById('lt-' + i);
      if (!el) return;
      var l = draft.lines[i];
      el.textContent = App.money((Number(l.qty) || 0) * (Number(l.price) || 0));
    }

    paintLines();

    document.getElementById('btn-add-line').addEventListener('click', function () {
      draft.lines.push(self.newLine(draft.type));
      paintLines();
      var inputs = linesEl.querySelectorAll('[data-k="qty"]');
      if (inputs.length) inputs[inputs.length - 1].focus();
    });

    linesEl.addEventListener('input', function (e) {
      var el = e.target;
      var k = el.getAttribute('data-k'), i = Number(el.getAttribute('data-i'));
      if (!k || isNaN(i) || !draft.lines[i]) return;
      if (k === 'itemSearch') {
        itemQueries[i] = el.value;
        updateItemMatches(i, el.value);
      } else if (k === 'qty' || k === 'price') {
        draft.lines[i][k] = Number(el.value) || 0;
        updateRowTotal(i);
        paintTotals();
      } else if (k === 'desc') {
        draft.lines[i].desc = el.value;
      }
    });

    linesEl.addEventListener('change', function (e) {
      var el = e.target;
      if (el.getAttribute('data-k') !== 'itemFilter') return;
      var i = Number(el.getAttribute('data-i'));
      var key = el.getAttribute('data-filter');
      if (isNaN(i) || !key || !draft.lines[i]) return;
      filterFor(i)[key] = el.value;
      refreshFilterRow(i, key);
      updateItemMatches(i, itemQueries[i] || '');
    });

    linesEl.addEventListener('click', function (e) {
      var el = e.target.closest('[data-act]');
      if (!el) return;
      var act = el.getAttribute('data-act');
      var i = Number(el.getAttribute('data-i'));
      if (act === 'item-pick' && !isNaN(i)) {
        chooseItem(i, el.getAttribute('data-item-id'));
        return;
      }
      if (act === 'line-item-clear' && !isNaN(i) && draft.lines[i]) {
        draft.lines[i].itemId = '';
        draft.lines[i].name = '';
        draft.lines[i].cost = 0;
        draft.lines[i].price = 0;
        itemQueries[i] = '';
        paintLines();
        var search = linesEl.querySelector('[data-k="itemSearch"][data-i="' + i + '"]');
        if (search) search.focus();
        return;
      }
      if (act === 'line-del' && !isNaN(i)) {
        draft.lines.splice(i, 1);
        itemQueries = {};
        if (!draft.lines.length) draft.lines.push(self.newLine(draft.type));
        paintLines();
      }
    });

    document.getElementById('f-partner').addEventListener('change', function (e) {
      draft.partnerId = e.target.value;
    });
    document.getElementById('f-date').addEventListener('change', function (e) {
      draft.date = e.target.value || App.today();
    });
    document.getElementById('f-account').addEventListener('change', function (e) {
      draft.account = e.target.value;
    });
    document.getElementById('f-notes').addEventListener('input', function (e) {
      draft.notes = e.target.value;
    });
    document.getElementById('f-discount').addEventListener('input', function (e) {
      draft.discountPct = 0;
      draft.discount = Number(e.target.value) || 0;
      paintTotals();
    });
    var pctEl = document.getElementById('f-discount-pct');
    if (pctEl) {
      pctEl.addEventListener('input', function (e) {
        var v = Number(e.target.value) || 0;
        if (v < 0) v = 0;
        if (v > 100) v = 100;
        draft.discountPct = v;
        draft.discount = 0;
        paintTotals();
      });
    }
    document.getElementById('f-taxrate').addEventListener('input', function (e) {
      draft.taxRate = Number(e.target.value) || 0;
      paintTotals();
    });
    document.getElementById('f-paid').addEventListener('input', function (e) {
      draft.paid = Number(e.target.value) || 0;
      paintTotals();
    });

    document.getElementById('btn-add-partner').addEventListener('click', function () {
      UI.partnerForm(isSale ? 'customer' : 'supplier', function (p) {
        draft.partnerId = p.id;
        self.render();
      });
    });

    document.getElementById('btn-save-inv').addEventListener('click', function () {
      try {
        var t = App.invTotals(draft);
        var valid = draft.lines.filter(function (l) {
          var nm = l.itemId ? (App.item(d, l.itemId) || {}).name : l.desc;
          return nm && (Number(l.qty) || 0) > 0;
        });
        if (!valid.length) throw new Error('ضيف بند واحد على الأقل بكمية وسعر');
        valid.forEach(function (l) {
          if (!l.itemId) l.name = l.desc || 'بند حر';
          if (!l.name) l.name = (App.item(d, l.itemId) || {}).name || 'بند';
        });
        draft.lines = valid;
        t = App.invTotals(draft);
        if (t.paid > t.total + 0.005) throw new Error('المدفوع أكبر من إجمالي الفاتورة');
        if (!draft.date) throw new Error('اختار التاريخ');

        // تنبيه لو الكمية أكبر من المخزون
        var short = [];
        if (isSale) {
          draft.lines.forEach(function (l) {
            if (!l.itemId) return;
            var avail = stockMap[l.itemId];
            if (avail == null) avail = 0;
            var oldQty = 0;
            if (self._isEdit) {
              var old = d.invoices.filter(function (x) { return x.id === draft.id; })[0];
              if (old) old.lines.forEach(function (ol) { if (ol.itemId === l.itemId) oldQty += Number(ol.qty) || 0; });
            }
            if ((Number(l.qty) || 0) > avail + oldQty + 0.0001) short.push(l.name + ': متاح ' + App.qty(avail + oldQty));
          });
        }
        var doSave = function () {
          App.saveInvoice(d, draft);
          self.save();
          self.toast('تم حفظ الفاتورة');
          self.go('invoice', draft.id);
        };
        if (short.length) {
          self.confirm('الكمية أكبر من المتاح في المخزون:\n' + short.join('\n') + '\n\nتحفظ برضه؟', doSave, 'نعم، احفظ');
        } else doSave();
      } catch (err) {
        self.toast(err.message || 'خطأ', true);
      }
    });
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = App;
})(typeof window !== 'undefined' ? window : globalThis);
