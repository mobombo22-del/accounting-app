/* ==========================================================================
   برنامج المحاسبة — core.js
   الأساس: أدوات مساعدة، الإعدادات الافتراضية، دليل الحسابات، التخزين.
   لا يوجد أي خادم: كل البيانات تُحفظ في متصفح الجهاز فقط.
   ========================================================================== */
(function (g) {
  'use strict';
  var App = g.App = g.App || {};

  App.KEY = 'acc_app_v1';
  App.VERSION = 1;

  /* ---------------------------- أدوات مساعدة ---------------------------- */

  // تقريب الفلوس لخانتين عشريتين
  App.r2 = function (n) {
    n = Number(n);
    if (!isFinite(n)) n = 0;
    return Math.round((n + Number.EPSILON) * 100) / 100;
  };

  // تنسيق المبلغ: 1,234.50
  App.money = function (n) {
    var v = App.r2(n);
    var neg = v < 0;
    var s = Math.abs(v).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + s;
  };

  // تنسيق الكميات بدون أصفار زائدة
  App.qty = function (n) {
    var v = Math.round((Number(n) || 0) * 1000) / 1000;
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  };

  App.pad = function (n) { return String(n).padStart(2, '0'); };

  App.today = function () {
    var d = new Date();
    return d.getFullYear() + '-' + App.pad(d.getMonth() + 1) + '-' + App.pad(d.getDate());
  };

  App.shiftDays = function (days) {
    var d = new Date();
    d.setDate(d.getDate() + (days || 0));
    return d.getFullYear() + '-' + App.pad(d.getMonth() + 1) + '-' + App.pad(d.getDate());
  };

  App.monthStart = function () {
    var d = new Date();
    return d.getFullYear() + '-' + App.pad(d.getMonth() + 1) + '-01';
  };

  App.yearStart = function () {
    var d = new Date();
    return d.getFullYear() + '-01-01';
  };

  App.dateAr = function (iso) {
    if (!iso) return '';
    var p = String(iso).split('-');
    if (p.length !== 3) return iso;
    return p[2] + '/' + p[1] + '/' + p[0];
  };

  App.daysBetween = function (a, b) {
    var A = new Date(a + 'T00:00:00'), B = new Date(b + 'T00:00:00');
    return Math.round((B - A) / 86400000);
  };

  App.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  App.uid = function (prefix) {
    return (prefix || 'id') + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  };

  /* ------------------------- الحسابات والأنواع ------------------------- */

  App.types = {
    asset: 'أصول',
    liability: 'التزامات',
    equity: 'حقوق ملكية',
    revenue: 'إيرادات',
    expense: 'مصروفات'
  };

  // 1 = طبيعتها مدينة، -1 = طبيعتها دائنة
  App.normalSide = function (type) {
    return (type === 'asset' || type === 'expense') ? 1 : -1;
  };

  App.defaultAccounts = function () {
    return [
      { code: '1100', name: 'الخزينة (نقدية)', type: 'asset', sub: 'cash' },
      { code: '1110', name: 'البنك', type: 'asset', sub: 'bank' },
      { code: '1200', name: 'العملاء (مدينون)', type: 'asset' },
      { code: '1300', name: 'المخزون', type: 'asset' },
      { code: '1400', name: 'ضريبة مشتريات (مدفوعة)', type: 'asset' },
      { code: '2100', name: 'الموردون (دائنون)', type: 'liability' },
      { code: '2200', name: 'ضريبة مبيعات (مستحقة)', type: 'liability' },
      { code: '3000', name: 'رأس المال', type: 'equity' },
      { code: '3100', name: 'مسحوبات المالك', type: 'equity' },
      { code: '4000', name: 'المبيعات', type: 'revenue' },
      { code: '5000', name: 'تكلفة المبيعات', type: 'expense' },
      { code: '5110', name: 'إيجار', type: 'expense' },
      { code: '5120', name: 'رواتب وأجور', type: 'expense' },
      { code: '5130', name: 'كهرباء ومياه', type: 'expense' },
      { code: '5140', name: 'نقل وشحن', type: 'expense' },
      { code: '5190', name: 'مصاريف أخرى', type: 'expense' }
    ];
  };

  // الحسابات الافتراضية المستخدمة في الترحيل التلقائي
  App.SYS = {
    cash: '1100',
    bank: '1110',
    ar: '1200',
    stock: '1300',
    vatIn: '1400',
    ap: '2100',
    vatOut: '2200',
    capital: '3000',
    sales: '4000',
    cogs: '5000'
  };

  /* ------------------------------ التخزين ------------------------------ */

  App.blank = function () {
    return {
      v: App.VERSION,
      company: { name: 'moragab', phone: '', address: '' },
      settings: {
        currency: 'ج.م',
        taxEnabled: false,
        taxRate: 14,
        sample: true,
        salePrefix: 'ب-',
        purPrefix: 'ش-',
        expPrefix: 'م-',
        payPrefix: 'س-',
        entryPrefix: 'ق-'
      },
      accounts: App.defaultAccounts(),
      items: [],
      partners: [],
      invoices: [],
      expenses: [],
      payments: [],
      entries: [],
      seq: { inv: 0, pur: 0, exp: 0, pay: 0, entry: 0, item: 0, partner: 0 }
    };
  };

  App.migrate = function (d) {
    var b = App.blank();
    if (!d || typeof d !== 'object') return b;
    ['company', 'settings', 'accounts', 'items', 'partners', 'invoices', 'expenses', 'payments', 'entries', 'seq'].forEach(function (k) {
      if (d[k] == null) d[k] = b[k];
    });
    Object.keys(b.settings).forEach(function (k) { if (d.settings[k] === undefined) d.settings[k] = b.settings[k]; });
    Object.keys(b.seq).forEach(function (k) { if (typeof d.seq[k] !== 'number') d.seq[k] = 0; });
    if (!Array.isArray(d.accounts) || !d.accounts.length) d.accounts = b.accounts;
    d.v = App.VERSION;
    return d;
  };

  App.load = function () {
    var raw = null;
    try { raw = g.localStorage && g.localStorage.getItem(App.KEY); } catch (e) { raw = null; }
    if (raw) {
      try { return App.migrate(JSON.parse(raw)); } catch (e) { /* بيانات تالفة: نبدأ من جديد */ }
    }
    var fresh = App.blank();
    if (App.buildSample) App.buildSample(fresh);
    return fresh;
  };

  App.save = function (d) {
    try {
      g.localStorage.setItem(App.KEY, JSON.stringify(d));
      return true;
    } catch (e) {
      return false;
    }
  };

  App.clearAll = function () {
    try { g.localStorage.removeItem(App.KEY); } catch (e) { /* ignore */ }
  };

  /* ------------------------------ بحث سريع ------------------------------ */

  App.acc = function (d, code) {
    for (var i = 0; i < d.accounts.length; i++) if (d.accounts[i].code === code) return d.accounts[i];
    return null;
  };

  App.item = function (d, id) {
    for (var i = 0; i < d.items.length; i++) if (d.items[i].id === id) return d.items[i];
    return null;
  };

  App.partner = function (d, id) {
    for (var i = 0; i < d.partners.length; i++) if (d.partners[i].id === id) return d.partners[i];
    return null;
  };

  App.cashAccounts = function (d) {
    return d.accounts.filter(function (a) { return a.sub === 'cash' || a.sub === 'bank'; });
  };

  App.nextNo = function (d, kind) {
    d.seq[kind] = (d.seq[kind] || 0) + 1;
    return d.seq[kind];
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = App;
})(typeof window !== 'undefined' ? window : globalThis);
