import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import {
  Calculator,
  ShoppingCart,
  Receipt,
  Users,
  Truck,
  TrendingUp,
  TrendingDown,
  Banknote,
  CreditCard,
  Percent,
  AlertCircle,
  BarChart3,
} from 'lucide-react';
import toast from 'react-hot-toast';

const Accounts = () => {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/invoices/stats')
      .then((res) => setStats(res.data))
      .catch(() => toast.error('فشل تحميل الحسابات'))
      .finally(() => setLoading(false));
  }, []);

  const formatMoney = (n) =>
    new Intl.NumberFormat('ar-EG', {
      style: 'currency',
      currency: 'EGP',
      maximumFractionDigits: 0,
    }).format(n || 0);

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <div className="w-10 h-10 border-4 border-primary-200 dark:border-primary-800 border-t-primary-600 rounded-full animate-spin" />
      </div>
    );
  }

  const s = stats || {};
  const profit = s.profit || {};
  const cash = s.cashSales || {};
  const credit = s.creditSales || {};
  const sales = s.sales || {};
  const purchases = s.purchases || {};
  const ind = s.indicators || {};

  // Simple net: sales total - purchases total (high-level)
  const netSalesPurchases = (sales.total || 0) - (purchases.total || 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <Calculator className="w-6 h-6 text-primary-600 dark:text-primary-400" />
          الحسابات — تحليل كامل
        </h1>
        <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
          تحليل المشتريات والمبيعات النقدية والآجلة والأرباح والديون والمؤشرات
        </p>
      </div>

      {/* Top KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="card p-5">
          <div className="flex items-start justify-between mb-3">
            <p className="text-sm text-slate-500 dark:text-slate-400">إجمالي المبيعات</p>
            <div className="w-10 h-10 rounded-xl bg-violet-100 dark:bg-violet-900/40 flex items-center justify-center">
              <Receipt className="w-5 h-5 text-violet-600 dark:text-violet-400" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 mb-1">{formatMoney(sales.total)}</p>
          <p className="text-xs text-slate-400">
            {sales.count || 0} فاتورة · محصّل {formatMoney(sales.paid)} · متبقي {formatMoney(sales.remaining)}
          </p>
        </div>

        <div className="card p-5">
          <div className="flex items-start justify-between mb-3">
            <p className="text-sm text-slate-500 dark:text-slate-400">إجمالي المشتريات</p>
            <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center">
              <ShoppingCart className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 mb-1">{formatMoney(purchases.total)}</p>
          <p className="text-xs text-slate-400">
            {purchases.count || 0} فاتورة · مدفوع {formatMoney(purchases.paid)} · متبقي {formatMoney(purchases.remaining)}
          </p>
        </div>

        <div className="card p-5">
          <div className="flex items-start justify-between mb-3">
            <p className="text-sm text-slate-500 dark:text-slate-400">ديون العملاء (عليهم)</p>
            <div className="w-10 h-10 rounded-xl bg-red-100 dark:bg-red-900/40 flex items-center justify-center">
              <Users className="w-5 h-5 text-red-600 dark:text-red-400" />
            </div>
          </div>
          <p className="text-2xl font-bold text-red-600 dark:text-red-400 mb-1">{formatMoney(s.clientsDebt)}</p>
          <p className="text-xs text-slate-400">إجمالي ما على العملاء من فواتير آجلة</p>
        </div>

        <div className="card p-5">
          <div className="flex items-start justify-between mb-3">
            <p className="text-sm text-slate-500 dark:text-slate-400">ديون الموردين (عليّا)</p>
            <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/40 flex items-center justify-center">
              <Truck className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            </div>
          </div>
          <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 mb-1">{formatMoney(s.suppliersDebt)}</p>
          <p className="text-xs text-slate-400">إجمالي ما عليّ للموردين</p>
        </div>
      </div>

      {/* Cash vs Credit detailed */}
      <h2 className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-2">
        <BarChart3 className="w-4 h-4" />
        تفصيل المبيعات: نقدي vs أجل
      </h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
        <div className="card p-6 border-t-4 border-t-emerald-500">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center">
              <Banknote className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-slate-100">المبيعات النقدية</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">بيع بدون عميل مسجل / نقدي كامل</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">إجمالي القيمة</p>
              <p className="text-xl font-bold text-emerald-700 dark:text-emerald-300">{formatMoney(cash.total)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">عدد الفواتير</p>
              <p className="text-xl font-bold text-slate-900 dark:text-slate-100">{cash.count || 0}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">المحصّل</p>
              <p className="text-lg font-semibold text-slate-800 dark:text-slate-100">{formatMoney(cash.paid)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">الخصومات</p>
              <p className="text-lg font-semibold text-slate-800 dark:text-slate-100">{formatMoney(cash.discount)}</p>
            </div>
          </div>
        </div>

        <div className="card p-6 border-t-4 border-t-amber-500">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 rounded-xl bg-amber-100 dark:bg-amber-900/40 flex items-center justify-center">
              <CreditCard className="w-6 h-6 text-amber-600 dark:text-amber-400" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-slate-100">المبيعات الآجلة</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">بيع لعميل مسجل (ممكن دفع جزئي)</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">إجمالي القيمة</p>
              <p className="text-xl font-bold text-amber-700 dark:text-amber-300">{formatMoney(credit.total)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">عدد الفواتير</p>
              <p className="text-xl font-bold text-slate-900 dark:text-slate-100">{credit.count || 0}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">المحصّل</p>
              <p className="text-lg font-semibold text-slate-800 dark:text-slate-100">{formatMoney(credit.paid)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">المتبقي (دين)</p>
              <p className="text-lg font-semibold text-red-600 dark:text-red-400">{formatMoney(credit.remaining)}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Profits section */}
      <h2 className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-2">
        <TrendingUp className="w-4 h-4" />
        الأرباح (تقريبي حسب سعر الشراء وقت البيع)
      </h2>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <div className="card p-6">
          <div className="flex items-center gap-2 mb-2">
            <Banknote className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <h3 className="font-semibold text-slate-900 dark:text-slate-100">أرباحي بدون الأجل (نقدي)</h3>
          </div>
          <p className={`text-3xl font-bold mb-1 ${(profit.cash || 0) >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
            {formatMoney(profit.cash)}
          </p>
          <p className="text-xs text-slate-400">ربح المبيعات النقدية فقط بعد خصم تكلفة البضاعة والخصومات</p>
        </div>
        <div className="card p-6">
          <div className="flex items-center gap-2 mb-2">
            <CreditCard className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <h3 className="font-semibold text-slate-900 dark:text-slate-100">أرباحي بالأجل</h3>
          </div>
          <p className={`text-3xl font-bold mb-1 ${(profit.credit || 0) >= 0 ? 'text-amber-600 dark:text-amber-400' : 'text-red-600 dark:text-red-400'}`}>
            {formatMoney(profit.credit)}
          </p>
          <p className="text-xs text-slate-400">ربح المبيعات الآجلة (قد يكون جزء منها لم يُحصّل بعد)</p>
        </div>
        <div className="card p-6 bg-slate-50 dark:bg-slate-800">
          <div className="flex items-center gap-2 mb-2">
            {(profit.gross || 0) >= 0 ? (
              <TrendingUp className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <TrendingDown className="w-5 h-5 text-red-600 dark:text-red-400" />
            )}
            <h3 className="font-semibold text-slate-900 dark:text-slate-100">إجمالي الربح الإجمالي</h3>
          </div>
          <p className={`text-3xl font-bold mb-1 ${(profit.gross || 0) >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
            {formatMoney(profit.gross)}
          </p>
          <p className="text-xs text-slate-400">
            إيراد أصناف {formatMoney(profit.revenue)} − تكلفة {formatMoney(profit.cogs)} − خصومات
          </p>
        </div>
      </div>

      {/* Indicators */}
      <h2 className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-2">
        <Percent className="w-4 h-4" />
        مؤشرات أداء
      </h2>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <div className="card p-4 text-center">
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">نسبة التحصيل</p>
          <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{ind.collectionRate ?? 0}%</p>
          <p className="text-[11px] text-slate-400 mt-1">محصّل / إجمالي المبيعات</p>
        </div>
        <div className="card p-4 text-center">
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">نسبة البيع الآجل</p>
          <p className="text-2xl font-bold text-amber-600 dark:text-amber-400">{ind.creditRatio ?? 0}%</p>
          <p className="text-[11px] text-slate-400 mt-1">آجل / إجمالي المبيعات</p>
        </div>
        <div className="card p-4 text-center">
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">أصناف نفدت</p>
          <p className="text-2xl font-bold text-red-600 dark:text-red-400">{ind.zeroStock ?? 0}</p>
          <p className="text-[11px] text-slate-400 mt-1">رصيد صفر أو أقل</p>
        </div>
        <div className="card p-4 text-center">
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">أصناف منخفضة</p>
          <p className="text-2xl font-bold text-amber-600 dark:text-amber-400">{ind.lowStock ?? 0}</p>
          <p className="text-[11px] text-slate-400 mt-1">رصيد من 1 إلى 5</p>
        </div>
      </div>

      {/* Net overview */}
      <div className="card p-6 mb-8">
        <div className="flex items-center gap-3 mb-2">
          {netSalesPurchases >= 0 ? (
            <TrendingUp className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <TrendingDown className="w-6 h-6 text-red-600 dark:text-red-400" />
          )}
          <h2 className="font-semibold text-slate-900 dark:text-slate-100">صافي المبيعات − المشتريات (مؤشر تقريبي)</h2>
        </div>
        <p className={`text-3xl font-bold ${netSalesPurchases >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
          {formatMoney(netSalesPurchases)}
        </p>
        <p className="text-sm text-slate-400 mt-1 flex items-center gap-1">
          <AlertCircle className="w-4 h-4" />
          لا يشمل قيمة المخزون المتبقي — استخدم قسم الأرباح أعلاه لتقدير أدق يعتمد على تكلفة البضاعة المباعة
        </p>
      </div>

      {/* Links */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Link to="/invoices?type=sale" className="card p-5 hover:shadow-soft transition-shadow flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-violet-100 dark:bg-violet-900/40 flex items-center justify-center">
            <Receipt className="w-6 h-6 text-violet-600 dark:text-violet-400" />
          </div>
          <div>
            <p className="font-semibold text-slate-900 dark:text-slate-100">فواتير البيع</p>
            <p className="text-sm text-slate-500 dark:text-slate-400">عرض كل فواتير البيع (نقدي + أجل)</p>
          </div>
        </Link>
        <Link to="/invoices?type=purchase" className="card p-5 hover:shadow-soft transition-shadow flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center">
            <ShoppingCart className="w-6 h-6 text-blue-600 dark:text-blue-400" />
          </div>
          <div>
            <p className="font-semibold text-slate-900 dark:text-slate-100">فواتير الشراء</p>
            <p className="text-sm text-slate-500 dark:text-slate-400">عرض كل فواتير الشراء</p>
          </div>
        </Link>
      </div>
    </div>
  );
};

export default Accounts;
