import { useEffect, useState } from 'react';
import api from '../api/axios';
import DateRangeFilter from '../components/DateRangeFilter';
import { todayStr, formatMoney } from '../utils/date';
import { ClipboardList } from 'lucide-react';
import toast from 'react-hot-toast';

const PosStatement = () => {
  const [from, setFrom] = useState(todayStr());
  const [to, setTo] = useState(todayStr());
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/pos/sessions', { params: { from, to } });
      setSessions(data);
    } catch {
      toast.error('فشل التحميل');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      <h1 className="text-2xl font-bold flex items-center gap-2 mb-6">
        <ClipboardList className="w-6 h-6 text-primary-600 dark:text-primary-400" />
        كشف تسليم نقطة البيع / الدرج
      </h1>
      <div className="card p-4 mb-6">
        <DateRangeFilter from={from} to={to} onFrom={setFrom} onTo={setTo} onApply={load} />
      </div>
      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-10 h-10 border-4 border-primary-200 dark:border-primary-800 border-t-primary-600 rounded-full animate-spin" />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                <th className="text-right px-4 py-3">المسلسل</th>
                <th className="text-right px-4 py-3">الحالة</th>
                <th className="text-right px-4 py-3">فتح</th>
                <th className="text-right px-4 py-3">إغلاق</th>
                <th className="text-right px-4 py-3">افتتاح</th>
                <th className="text-right px-4 py-3">مبيعات نقدية</th>
                <th className="text-right px-4 py-3">متوقع</th>
                <th className="text-right px-4 py-3">فعلي</th>
                <th className="text-right px-4 py-3">الفرق</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {sessions.length === 0 ? (
                <tr><td colSpan={9} className="text-center py-12 text-slate-400">لا توجد جلسات</td></tr>
              ) : sessions.map((s) => (
                <tr key={s._id}>
                  <td className="px-4 py-3 font-mono text-xs">{s.serialNumber}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-md ${s.status === 'open' ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300' : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'}`}>
                      {s.status === 'open' ? 'مفتوحة' : 'مغلقة'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs">{new Date(s.openedAt).toLocaleString('ar-EG')}</td>
                  <td className="px-4 py-3 text-xs">{s.closedAt ? new Date(s.closedAt).toLocaleString('ar-EG') : '—'}</td>
                  <td className="px-4 py-3">{formatMoney(s.openingCash)}</td>
                  <td className="px-4 py-3">{formatMoney(s.totalCashSales)}</td>
                  <td className="px-4 py-3">{formatMoney(s.expectedCash)}</td>
                  <td className="px-4 py-3">{formatMoney(s.closingCash)}</td>
                  <td className={`px-4 py-3 font-semibold ${s.difference === 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                    {s.status === 'closed' ? formatMoney(s.difference) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
export default PosStatement;
