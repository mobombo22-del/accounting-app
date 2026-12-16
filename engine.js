/* ==========================================================================
   برنامج المحاسبة — engine.js
   القيد المزدوج: ترحيل تلقائي من الفواتير والمصروفات والسندات، ثم التقارير.
   كل المبالغ بالجنيه وتُقرَّب لخانتين عشريتين.
   ========================================================================== */
(function (g) {
  'use strict';
  var App = g.App = g.App || {};
  var r2 = App.r2;

  /* ============================ الترحيل ============================ */

  // إنشاء قيد يومية متوازن. يرمي خطأ لو القيد غير متوازن.
  App.postEntry = function (d, e) {
    var lines = (e.lines || []).filter(function (l) {
      return l && l.acc && (Math.abs(Number(l.dr) || 0) > 0.0001 || Math.abs(Number(l.cr) || 0) > 0.0001);
    }).map(function (l) {
      return {
        acc: l.acc,
        p: l.p || null,
        dr: r2(l.dr),
        cr: r2(l.cr),
        desc: l.desc || ''
      };
    });
    var dr = 0, cr = 0;
    lines.forEach(function (l) { dr += l.dr; cr += l.cr; });
    dr = r2(dr); cr = r2(cr);
    if (!lines.length) throw new Error('القيد بدون سطور');
    if (Math.abs(dr - cr) > 0.005) throw new Error('القيد غير متوازن: مدين ' + App.money(dr) + ' / دائن ' + App.money(cr));
    var entry = {
      id: App.uid('e'),
      no: App.nextNo(d, 'entry'),
      date: e.date || App.today(),
      memo: e.memo || '',
      ref: e.ref || '',
      lines: lines,
      src: e.src || { type: 'manual', id: null }
    };
    d.entries.push(entry);
    return entry;
  };

  // حذف كل قيود مستند معيّن (فاتورة، مصروف، سند، صنف)
  App.removeEntries = function (d, srcType, srcId) {
    d.entries = d.entries.filter(function (e) {
      return !(e.src && e.src.type === srcType && String(e.src.id) === String(srcId));
    });
  };

  // إجماليات فاتورة (بيع أو شراء)
  App.invTotals = function (inv) {
    var sub = 0, cost = 0;
    (inv.lines || []).forEach(function (l) {
      var q = Number(l.qty) || 0, pr = Number(l.price) || 0;
      sub += q * pr;
      cost += q * (Number(l.cost) || 0);
    });
    sub = r2(sub);
    cost = r2(cost);
    var pct = Number(inv.discountPct) || 0;
    var disc = pct > 0 ? r2(Math.min(sub * pct / 100, sub)) : r2(Math.min(Number(inv.discount) || 0, sub));
    var net = r2(sub - disc);
    var rate = Number(inv.taxRate) || 0;
    var tax = rate > 0 ? r2(net * rate / 100) : 0;
    var total = r2(net + tax);
    var paid = r2(Number(inv.paid) || 0);
    return {
      subtotal: sub,
      discount: disc,
      net: net,
      taxRate: rate,
      tax: tax,
      total: total,
      paid: paid,
      remaining: r2(total - paid),
      cost: cost
    };
  };

  // حفظ فاتورة بيع/شراء: يحذف قيودها القديمة ثم يرحّل من جديد
  App.saveInvoice = function (d, inv) {
    var t = App.invTotals(inv);
    if (!inv.id) inv.id = App.uid('inv');
    if (!inv.no) inv.no = App.nextNo(d, inv.type === 'sale' ? 'inv' : 'pur');
    App.removeEntries(d, 'invoice', inv.id);

    var isSale = inv.type === 'sale';
    var side = isSale ? App.SYS.ar : App.SYS.ap;
    var label = isSale ? 'فاتورة بيع' : 'فاتورة شراء';
    var lines = [];

    if (isSale) {
      lines.push({ acc: side, p: inv.partnerId, dr: t.total, cr: 0, desc: label + ' رقم ' + inv.no });
      lines.push({ acc: App.SYS.sales, dr: 0, cr: t.net, desc: 'مبيعات ' + label + ' رقم ' + inv.no });
      if (t.tax > 0) lines.push({ acc: App.SYS.vatOut, dr: 0, cr: t.tax, desc: 'ضريبة مبيعات ' + inv.no });
      if (t.paid > 0) {
        lines.push({ acc: inv.account || App.SYS.cash, dr: t.paid, cr: 0, desc: 'تحصيل مع ' + label + ' ' + inv.no });
        lines.push({ acc: side, p: inv.partnerId, dr: 0, cr: t.paid, desc: 'تحصيل مع ' + label + ' ' + inv.no });
      }
      if (t.cost > 0) {
        lines.push({ acc: App.SYS.cogs, dr: t.cost, cr: 0, desc: 'تكلفة مبيعات ' + inv.no });
        lines.push({ acc: App.SYS.stock, dr: 0, cr: t.cost, desc: 'تكلفة مبيعات ' + inv.no });
      }
    } else {
      lines.push({ acc: App.SYS.stock, dr: t.net, cr: 0, desc: 'مشتريات ' + label + ' رقم ' + inv.no });
      if (t.tax > 0) lines.push({ acc: App.SYS.vatIn, dr: t.tax, cr: 0, desc: 'ضريبة مشتريات ' + inv.no });
      lines.push({ acc: side, p: inv.partnerId, dr: 0, cr: t.total, desc: label + ' رقم ' + inv.no });
      if (t.paid > 0) {
        lines.push({ acc: side, p: inv.partnerId, dr: t.paid, cr: 0, desc: 'دفعة مع ' + label + ' ' + inv.no });
        lines.push({ acc: inv.account || App.SYS.cash, dr: 0, cr: t.paid, desc: 'دفعة مع ' + label + ' ' + inv.no });
      }
    }

    var entry = App.postEntry(d, {
      date: inv.date,
      memo: label + ' رقم ' + inv.no + (App.partner(d, inv.partnerId) ? ' — ' + App.partner(d, inv.partnerId).name : ''),
      ref: label + ' ' + inv.no,
      lines: lines,
      src: { type: 'invoice', id: inv.id }
    });
    inv.entryId = entry.id;

    var idx = d.invoices.findIndex(function (x) { return x.id === inv.id; });
    if (idx >= 0) d.invoices[idx] = inv; else d.invoices.push(inv);
    return inv;
  };

  App.deleteInvoice = function (d, id) {
    App.removeEntries(d, 'invoice', id);
    d.invoices = d.invoices.filter(function (x) { return x.id !== id; });
  };

  // مصروف
  App.saveExpense = function (d, exp) {
    if (!exp.id) exp.id = App.uid('exp');
    if (!exp.no) exp.no = App.nextNo(d, 'exp');
    App.removeEntries(d, 'expense', exp.id);
    var entry = App.postEntry(d, {
      date: exp.date,
      memo: 'مصروف: ' + (exp.description || ''),
      ref: 'مصروف ' + exp.no,
      lines: [
        { acc: exp.account, dr: Number(exp.amount) || 0, cr: 0, desc: exp.description || '' },
        { acc: exp.paidFrom || App.SYS.cash, dr: 0, cr: Number(exp.amount) || 0, desc: 'دفع مصروف ' + exp.no }
      ],
      src: { type: 'expense', id: exp.id }
    });
    exp.entryId = entry.id;
    var idx = d.expenses.findIndex(function (x) { return x.id === exp.id; });
    if (idx >= 0) d.expenses[idx] = exp; else d.expenses.push(exp);
    return exp;
  };

  App.deleteExpense = function (d, id) {
    App.removeEntries(d, 'expense', id);
    d.expenses = d.expenses.filter(function (x) { return x.id !== id; });
  };

  // سند قبض (kind=receipt من عميل) أو سند صرف (kind=payment لمورد)
  App.savePayment = function (d, pay) {
    if (!pay.id) pay.id = App.uid('pay');
    if (!pay.no) pay.no = App.nextNo(d, 'pay');
    App.removeEntries(d, 'payment', pay.id);
    var amt = Number(pay.amount) || 0;
    var isReceipt = pay.kind === 'receipt';
    var label = isReceipt ? 'سند قبض' : 'سند صرف';
    var lines = isReceipt
      ? [
          { acc: pay.account || App.SYS.cash, dr: amt, cr: 0, desc: label + ' ' + pay.no },
          { acc: App.SYS.ar, p: pay.partnerId, dr: 0, cr: amt, desc: label + ' ' + pay.no }
        ]
      : [
          { acc: App.SYS.ap, p: pay.partnerId, dr: amt, cr: 0, desc: label + ' ' + pay.no },
          { acc: pay.account || App.SYS.cash, dr: 0, cr: amt, desc: label + ' ' + pay.no }
        ];
    var entry = App.postEntry(d, {
      date: pay.date,
      memo: label + (App.partner(d, pay.partnerId) ? ' — ' + App.partner(d, pay.partnerId).name : ''),
      ref: label + ' ' + pay.no,
      lines: lines,
      src: { type: 'payment', id: pay.id }
    });
    pay.entryId = entry.id;
    var idx = d.payments.findIndex(function (x) { return x.id === pay.id; });
    if (idx >= 0) d.payments[idx] = pay; else d.payments.push(pay);
    return pay;
  };

  App.deletePayment = function (d, id) {
    App.removeEntries(d, 'payment', id);
    d.payments = d.payments.filter(function (x) { return x.id !== id; });
  };

  // رصيد افتتاحي للصنف: قيد مدين مخزون / دائن رأس المال
  App.saveItem = function (d, it) {
    if (!it.id) it.id = App.uid('itm');
    App.removeEntries(d, 'item', it.id);
    var q = Number(it.openingQty) || 0;
    var c = Number(it.purchasePrice) || 0;
    if (q > 0 && c > 0) {
      App.postEntry(d, {
        date: it.openingDate || App.yearStart(),
        memo: 'رصيد افتتاحي للصنف: ' + it.name,
        ref: 'افتتاحي',
        lines: [
          { acc: App.SYS.stock, dr: r2(q * c), cr: 0, desc: 'رصيد افتتاحي ' + it.name },
          { acc: App.SYS.capital, dr: 0, cr: r2(q * c), desc: 'رصيد افتتاحي مخزون' }
        ],
        src: { type: 'item', id: it.id }
      });
    }
    var idx = d.items.findIndex(function (x) { return x.id === it.id; });
    if (idx >= 0) d.items[idx] = it; else d.items.push(it);
    return it;
  };

  App.deleteItem = function (d, id) {
    App.removeEntries(d, 'item', id);
    d.items = d.items.filter(function (x) { return x.id !== id; });
  };

  // حذف قيد يدوي (قيود المستندات تُحذف من المستند نفسه)
  App.deleteEntry = function (d, id) {
    d.entries = d.entries.filter(function (e) { return e.id !== id; });
  };

  /* ============================ أرصدة وحركة ============================ */

  App.sortedEntries = function (d) {
    return d.entries.slice().sort(function (a, b) {
      if (a.date === b.date) return (a.no || 0) - (b.no || 0);
      return a.date < b.date ? -1 : 1;
    });
  };

  // أرصدة كل الحسابات حتى تاريخ: bal = مدين - دائن
  App.balances = function (d, asOf) {
    var m = {};
    d.accounts.forEach(function (a) { m[a.code] = { dr: 0, cr: 0, bal: 0 }; });
    App.sortedEntries(d).forEach(function (e) {
      if (asOf && e.date > asOf) return;
      e.lines.forEach(function (l) {
        if (!m[l.acc]) m[l.acc] = { dr: 0, cr: 0, bal: 0 };
        m[l.acc].dr = r2(m[l.acc].dr + (Number(l.dr) || 0));
        m[l.acc].cr = r2(m[l.acc].cr + (Number(l.cr) || 0));
        m[l.acc].bal = r2(m[l.acc].dr - m[l.acc].cr);
      });
    });
    return m;
  };

  // حركة حساب بين تاريخين (بدون الرصيد الافتتاحي)
  App.moves = function (d, code, from, to) {
    var rows = [];
    App.sortedEntries(d).forEach(function (e) {
      if (from && e.date < from) return;
      if (to && e.date > to) return;
      e.lines.forEach(function (l) {
        if (l.acc !== code) return;
        rows.push({ date: e.date, no: e.no, ref: e.ref, memo: l.desc || e.memo, dr: Number(l.dr) || 0, cr: Number(l.cr) || 0 });
      });
    });
    return rows;
  };

  App.accountTotal = function (d, code, from, to) {
    var dr = 0, cr = 0;
    App.moves(d, code, from, to).forEach(function (r) { dr += r.dr; cr += r.cr; });
    return { dr: r2(dr), cr: r2(cr), bal: r2(dr - cr) };
  };

  /* ============================== التقارير ============================== */

  // ميزان المراجعة
  App.trialBalance = function (d, asOf) {
    var bal = App.balances(d, asOf);
    var rows = [];
    d.accounts.forEach(function (a) {
      var b = bal[a.code] || { dr: 0, cr: 0, bal: 0 };
      if (Math.abs(b.dr) < 0.005 && Math.abs(b.cr) < 0.005) return;
      var closeDr = b.bal > 0 ? b.bal : 0;
      var closeCr = b.bal < 0 ? -b.bal : 0;
      rows.push({
        code: a.code, name: a.name, type: a.type,
        dr: r2(b.dr), cr: r2(b.cr),
        closeDr: r2(closeDr), closeCr: r2(closeCr)
      });
    });
    var t = { dr: 0, cr: 0, closeDr: 0, closeCr: 0 };
    rows.forEach(function (r) {
      t.dr = r2(t.dr + r.dr); t.cr = r2(t.cr + r.cr);
      t.closeDr = r2(t.closeDr + r.closeDr); t.closeCr = r2(t.closeCr + r.closeCr);
    });
    return { rows: rows, totals: t, balanced: Math.abs(t.dr - t.cr) < 0.01 && Math.abs(t.closeDr - t.closeCr) < 0.01 };
  };

  // قائمة الدخل
  App.incomeStatement = function (d, from, to) {
    var rev = [], exp = [];
    d.accounts.forEach(function (a) {
      if (a.type !== 'revenue' && a.type !== 'expense') return;
      var tot = App.accountTotal(d, a.code, from, to);
      var amount = a.type === 'revenue' ? r2(tot.cr - tot.dr) : r2(tot.dr - tot.cr);
      if (Math.abs(amount) < 0.005) return;
      var row = { code: a.code, name: a.name, amount: amount };
      if (a.type === 'revenue') rev.push(row); else exp.push(row);
    });
    var totalRevenue = 0, totalExpenses = 0, cogs = 0;
    rev.forEach(function (r) { totalRevenue = r2(totalRevenue + r.amount); });
    exp.forEach(function (r) {
      totalExpenses = r2(totalExpenses + r.amount);
      if (r.code === App.SYS.cogs) cogs = r.amount;
    });
    return {
      revenue: rev, expenses: exp,
      totalRevenue: totalRevenue,
      totalExpenses: totalExpenses,
      cogs: cogs,
      grossProfit: r2(totalRevenue - cogs),
      netProfit: r2(totalRevenue - totalExpenses)
    };
  };

  // الميزانية العمومية
  App.balanceSheet = function (d, asOf) {
    var bal = App.balances(d, asOf);
    var assets = [], liabilities = [], equity = [];
    d.accounts.forEach(function (a) {
      var b = bal[a.code] || { bal: 0 };
      if (a.type === 'asset' && Math.abs(b.bal) > 0.005) {
        assets.push({ code: a.code, name: a.name, amount: b.bal });
      } else if (a.type === 'liability' && Math.abs(b.bal) > 0.005) {
        liabilities.push({ code: a.code, name: a.name, amount: r2(-b.bal) });
      } else if (a.type === 'equity' && Math.abs(b.bal) > 0.005) {
        equity.push({ code: a.code, name: a.name, amount: r2(-b.bal) });
      }
    });
    var pl = App.incomeStatement(d, null, asOf);
    var totalAssets = 0, totalLiab = 0, totalEquity = 0;
    assets.forEach(function (r) { totalAssets = r2(totalAssets + r.amount); });
    liabilities.forEach(function (r) { totalLiab = r2(totalLiab + r.amount); });
    equity.forEach(function (r) { totalEquity = r2(totalEquity + r.amount); });
    totalEquity = r2(totalEquity + pl.netProfit);
    return {
      assets: assets, liabilities: liabilities, equity: equity,
      netProfit: pl.netProfit,
      totalAssets: totalAssets, totalLiabilities: totalLiab, totalEquity: totalEquity,
      totalLiabEquity: r2(totalLiab + totalEquity),
      diff: r2(totalAssets - (totalLiab + totalEquity))
    };
  };

  // دفتر الأستاذ
  App.ledger = function (d, code, from, to) {
    var opening = 0;
    if (from) {
      var b = App.balances(d, App.shiftDay(from, -1));
      opening = (b[code] || { bal: 0 }).bal;
    }
    var rows = App.moves(d, code, from, to);
    var run = opening;
    rows.forEach(function (r) { run = r2(run + r.dr - r.cr); r.balance = run; });
    return { opening: r2(opening), rows: rows, closing: r2(run) };
  };

  App.shiftDay = function (iso, days) {
    var p = String(iso).split('-');
    var dt = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    dt.setDate(dt.getDate() + days);
    return dt.getFullYear() + '-' + App.pad(dt.getMonth() + 1) + '-' + App.pad(dt.getDate());
  };

  // تقرير الضريبة
  App.vatReport = function (d, from, to) {
    var out = App.accountTotal(d, App.SYS.vatOut, from, to);
    var inp = App.accountTotal(d, App.SYS.vatIn, from, to);
    var outputTax = r2(out.cr - out.dr);
    var inputTax = r2(inp.dr - inp.cr);
    return { outputTax: outputTax, inputTax: inputTax, net: r2(outputTax - inputTax) };
  };

  // رصيد عميل/مورد من القيود
  App.partnerBalance = function (d, partnerId, asOf) {
    var p = App.partner(d, partnerId);
    if (!p) return 0;
    var code = p.type === 'supplier' ? App.SYS.ap : App.SYS.ar;
    var bal = 0;
    App.sortedEntries(d).forEach(function (e) {
      if (asOf && e.date > asOf) return;
      e.lines.forEach(function (l) {
        if (l.acc === code && String(l.p) === String(partnerId)) bal += (Number(l.dr) || 0) - (Number(l.cr) || 0);
      });
    });
    bal = r2(bal);
    return p.type === 'supplier' ? r2(-bal) : bal;
  };

  // أعمار الديون: توزيع رصيد كل عميل/مورد على فواتيره من الأقدم للأحدث
  App.aging = function (d, asOf) {
    asOf = asOf || App.today();
    var cust = [], supp = [];
    d.partners.forEach(function (p) {
      var bal = App.partnerBalance(d, p.id, asOf);
      if (Math.abs(bal) < 0.005) return;
      var invs = d.invoices.filter(function (x) {
        return String(x.partnerId) === String(p.id) && x.type === (p.type === 'supplier' ? 'purchase' : 'sale') && x.date <= asOf;
      }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
      var left = bal;
      var row = { id: p.id, name: p.name, total: bal, d0: 0, d30: 0, d60: 0, d90: 0 };
      invs.forEach(function (inv) {
        if (left <= 0.005) return;
        var t = App.invTotals(inv);
        var open = r2(t.total - t.paid);
        if (open <= 0.005) return;
        var take = Math.min(open, left);
        var age = App.daysBetween(inv.date, asOf);
        if (age <= 30) row.d0 = r2(row.d0 + take);
        else if (age <= 60) row.d30 = r2(row.d30 + take);
        else if (age <= 90) row.d60 = r2(row.d60 + take);
        else row.d90 = r2(row.d90 + take);
        left = r2(left - take);
      });
      if (left > 0.005) row.d90 = r2(row.d90 + left); // رصيد قديم بدون فاتورة
      if (p.type === 'supplier') supp.push(row); else cust.push(row);
    });
    function sum(rows, k) { var s = 0; rows.forEach(function (r) { s = r2(s + r[k]); }); return s; }
    var keys = ['total', 'd0', 'd30', 'd60', 'd90'];
    var ct = {}, st = {};
    keys.forEach(function (k) { ct[k] = sum(cust, k); st[k] = sum(supp, k); });

    // أرصدة على حسابي العملاء/الموردين بدون طرف محدد (فواتير نقدية بدون اسم)
    var all = App.balances(d, asOf);
    var arRes = r2((all[App.SYS.ar] || { bal: 0 }).bal - ct.total);
    var apRes = r2(-(all[App.SYS.ap] || { bal: 0 }).bal - st.total);
    if (Math.abs(arRes) > 0.005) {
      cust.push({ id: null, name: 'بدون طرف محدد', total: arRes, d0: 0, d30: 0, d60: 0, d90: arRes, unassigned: true });
      ct.total = r2(ct.total + arRes); ct.d90 = r2(ct.d90 + arRes);
    }
    if (Math.abs(apRes) > 0.005) {
      supp.push({ id: null, name: 'بدون طرف محدد', total: apRes, d0: 0, d30: 0, d60: 0, d90: apRes, unassigned: true });
      st.total = r2(st.total + apRes); st.d90 = r2(st.d90 + apRes);
    }
    return { customers: cust, suppliers: supp, customerTotals: ct, supplierTotals: st };
  };

  // المخزون: كمية وقيمة
  App.stock = function (d) {
    var m = {};
    d.items.forEach(function (it) {
      m[it.id] = { id: it.id, item: it, open: Number(it.openingQty) || 0, inQty: 0, outQty: 0, sold: 0, soldValue: 0 };
    });
    d.invoices.forEach(function (inv) {
      (inv.lines || []).forEach(function (l) {
        var row = m[l.itemId];
        if (!row) return;
        var q = Number(l.qty) || 0;
        if (inv.type === 'purchase') row.inQty += q;
        else { row.outQty += q; row.sold += q; row.soldValue += q * (Number(l.price) || 0); }
      });
    });
    var rows = [];
    Object.keys(m).forEach(function (k) {
      var r = m[k];
      r.qty = r2(r.open + r.inQty - r.outQty);
      r.cost = Number(r.item.purchasePrice) || 0;
      r.value = r2(r.qty * r.cost);
      r.soldValue = r2(r.soldValue);
      rows.push(r);
    });
    return rows;
  };

  // كشف حساب عميل/مورد
  App.statement = function (d, partnerId, from, to) {
    var p = App.partner(d, partnerId);
    var code = p && p.type === 'supplier' ? App.SYS.ap : App.SYS.ar;
    var opening = 0;
    if (from) {
      var b = App.balances(d, App.shiftDay(from, -1));
      App.sortedEntries(d).forEach(function (e) {
        if (e.date > App.shiftDay(from, -1)) return;
        e.lines.forEach(function (l) {
          if (l.acc === code && String(l.p) === String(partnerId)) opening += (Number(l.dr) || 0) - (Number(l.cr) || 0);
        });
      });
    }
    var rows = [];
    App.sortedEntries(d).forEach(function (e) {
      if (from && e.date < from) return;
      if (to && e.date > to) return;
      e.lines.forEach(function (l) {
        if (l.acc !== code || String(l.p) !== String(partnerId)) return;
        rows.push({ date: e.date, ref: e.ref, memo: l.desc || e.memo, dr: Number(l.dr) || 0, cr: Number(l.cr) || 0 });
      });
    });
    var run = r2(opening);
    rows.forEach(function (r) { run = r2(run + r.dr - r.cr); r.balance = run; });
    return { opening: r2(opening), rows: rows, closing: r2(run) };
  };

  // ملخص الصفحة الرئيسية
  App.summary = function (d) {
    var bal = App.balances(d, null);
    var cash = 0, bank = 0;
    App.cashAccounts(d).forEach(function (a) {
      var b = bal[a.code] || { bal: 0 };
      if (a.sub === 'bank') bank = r2(bank + b.bal); else cash = r2(cash + b.bal);
    });
    var ar = r2((bal[App.SYS.ar] || { bal: 0 }).bal);
    var ap = r2(-(bal[App.SYS.ap] || { bal: 0 }).bal);
    var stockValue = 0;
    App.stock(d).forEach(function (r) { stockValue = r2(stockValue + r.value); });
    var from = App.monthStart(), to = App.today();
    var pl = App.incomeStatement(d, from, to);
    var monthSales = 0, monthPurchases = 0;
    d.invoices.forEach(function (inv) {
      if (inv.date < from || inv.date > to) return;
      var t = App.invTotals(inv);
      if (inv.type === 'sale') monthSales = r2(monthSales + t.net);
      else monthPurchases = r2(monthPurchases + t.net);
    });
    return {
      cash: cash, bank: bank, cashTotal: r2(cash + bank),
      receivable: ar, payable: ap, stockValue: stockValue,
      monthSales: monthSales, monthPurchases: monthPurchases,
      monthExpenses: pl.totalExpenses, monthProfit: pl.netProfit
    };
  };

  /* ============================ بيانات تجريبية ============================ */

  // تُنشئ بيانات وهمية كاملة (أصناف، عملاء، فواتير، مصروفات) موسومة كتجريبية.
  App.buildSample = function (d) {
    d.company = { name: 'moragab', phone: '0100 000 0000', address: 'القاهرة — بيانات تجريبية' };
    d.settings.sample = true;
    d.settings.taxEnabled = false;
    d.settings.taxRate = 14;
    d.seq = { inv: 0, pur: 0, exp: 0, pay: 0, entry: 0, item: 0, partner: 0 };

    // رأس المال الافتتاحي نقدية
    App.postEntry(d, {
      date: App.yearStart(),
      memo: 'رصيد افتتاحي — نقدية برأس المال',
      ref: 'افتتاحي',
      lines: [
        { acc: App.SYS.cash, dr: 20000, cr: 0, desc: 'رصيد افتتاحي' },
        { acc: App.SYS.capital, dr: 0, cr: 20000, desc: 'رأس المال' }
      ],
      src: { type: 'opening', id: 'open-1' }
    });

    var c1 = { id: App.uid('prt'), type: 'customer', name: 'عميل تجريبي 1', phone: '0111 111 1111' };
    var c2 = { id: App.uid('prt'), type: 'customer', name: 'عميل تجريبي 2', phone: '0122 222 2222' };
    var s1 = { id: App.uid('prt'), type: 'supplier', name: 'مورد تجريبي 1', phone: '0100 111 2222' };
    d.partners = [c1, c2, s1];

    var a = App.saveItem(d, { code: 'SKU-001', name: 'صنف تجريبي أ', unit: 'قطعة', purchasePrice: 100, salePrice: 150, openingQty: 20, openingDate: App.yearStart() });
    var b = App.saveItem(d, { code: 'SKU-002', name: 'صنف تجريبي ب', unit: 'قطعة', purchasePrice: 200, salePrice: 300, openingQty: 10, openingDate: App.yearStart() });
    var c = App.saveItem(d, { code: 'SKU-003', name: 'صنف تجريبي ج', unit: 'قطعة', purchasePrice: 50, salePrice: 80, openingQty: 40, openingDate: App.yearStart() });

    // فاتورة شراء (مدفوعة جزئياً)
    App.saveInvoice(d, {
      type: 'purchase', date: App.shiftDays(-7), partnerId: s1.id, paid: 1500, account: App.SYS.cash, discount: 0, taxRate: 0,
      notes: 'بيانات تجريبية',
      lines: [
        { itemId: a.id, name: a.name, qty: 30, price: 100, cost: 100 },
        { itemId: c.id, name: c.name, qty: 20, price: 50, cost: 50 }
      ]
    });

    // فاتورة بيع قديمة (مدفوعة جزئياً + تحصيل لاحق)
    App.saveInvoice(d, {
      type: 'sale', date: App.shiftDays(-35), partnerId: c1.id, paid: 500, account: App.SYS.cash, discount: 50, taxRate: 0,
      notes: 'بيانات تجريبية',
      lines: [
        { itemId: a.id, name: a.name, qty: 5, price: 150, cost: 100 },
        { itemId: b.id, name: b.name, qty: 2, price: 300, cost: 200 }
      ]
    });
    App.savePayment(d, { kind: 'receipt', date: App.shiftDays(-2), partnerId: c1.id, amount: 200, account: App.SYS.cash, note: 'تحصيل تجريبي' });

    // فاتورة بيع مدفوعة بالكامل
    App.saveInvoice(d, {
      type: 'sale', date: App.shiftDays(-5), partnerId: c2.id, paid: 3960, account: App.SYS.cash, discount: 0, taxRate: 0,
      notes: 'بيانات تجريبية',
      lines: [
        { itemId: a.id, name: a.name, qty: 20, price: 150, cost: 100 },
        { itemId: c.id, name: c.name, qty: 12, price: 80, cost: 50 }
      ]
    });

    // فاتورة بيع غير مدفوعة
    App.saveInvoice(d, {
      type: 'sale', date: App.shiftDays(-1), partnerId: c2.id, paid: 0, account: App.SYS.cash, discount: 0, taxRate: 0,
      notes: 'بيانات تجريبية',
      lines: [{ itemId: b.id, name: b.name, qty: 4, price: 300, cost: 200 }]
    });

    App.saveExpense(d, { date: App.shiftDays(-3), description: 'إيجار المحل (تجريبي)', account: '5110', amount: 1200, paidFrom: App.SYS.cash });
    App.saveExpense(d, { date: App.shiftDays(-1), description: 'فاتورة كهرباء (تجريبي)', account: '5130', amount: 350, paidFrom: App.SYS.cash });
    return d;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = App;
})(typeof window !== 'undefined' ? window : globalThis);
