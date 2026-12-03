import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api/axios';
import { Wallet } from 'lucide-react';
import { formatMoney } from '../utils/date';
import toast from 'react-hot-toast';

const PosHandover = () => {
  const navigate = useNavigate();
  const [session, setSession] = useState(null);
  const [closingCash, setClosingCash] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    api.get('/pos/current').then((r) => setSession(r.data));
  }, []);

  const handleClose = async () => {
    if (!session) return;
    setLoading(true);
    try {
      const { data } = await api.post('/pos/' + session._id + '/close', {
        closingCash: Number(closingCash) || 0,
        notes,
      });
      setResult(data);
      toast.success('تم إغلاق وتسليم الدرج');
    } catch (e) {
      toast.error(e.response?.data?.message || 'فشل الإغلاق');
    } finally {
      setLoading(false);
    }
  };

  if (result) {
    return (
      <div className="max-w-md mx-auto px-4 py-12">
        <div className="card p-6 space-y-3 text-center">
          <h1 className="text-xl font-bold text-emerald-600 dark:text-emerald-400">تم التسليم</h1>
          <p className="font-mono text-sm">{result.serialNumber}</p>
          <div className="text-sm space-y-1 text-right">
            <p>افتتاح: {formatMoney(result.openingCash)}</p>
            <p>مبيعات نقدية: {formatMoney(result.totalCashSales)}</p>
            <p>المتوقع: {formatMoney(result.expectedCash)}</p>
            <p>العد الفعلي: {formatMoney(result.closingCash)}</p>
            <p className={`font-bold ${result.difference === 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
              الفرق: {formatMoney(result.difference)}
            </p>
            <p>عدد الفواتير: {result.salesCount}</p>
          </div>
          <Link to="/pos/statement" className="btn-primary w-full">كشف التسليمات</Link>
          <button onClick={() => navigate('/pos')} className="btn-secondary w-full">فتح درج جديد</button>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center">
        <p className="text-slate-500 dark:text-slate-400 mb-4">لا توجد جلسة مفتوحة</p>
        <Link to="/pos" className="btn-primary">فتح الدرج</Link>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto px-4 py-8">
      <div className="card p-6 space-y-4">
        <h1 className="text-xl font-bold flex items-center gap-2">
          <Wallet className="w-5 h-5 text-primary-600 dark:text-primary-400" /> تسليم نقطة البيع / الدرج
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">{session.serialNumber}</p>
        <p className="text-sm">نقدية الافتتاح: <strong>{formatMoney(session.openingCash)}</strong></p>
        <div>
          <label className="label">عد النقدية الفعلي عند الإغلاق *</label>
          <input className="input no-spinner text-center text-lg" value={closingCash} onChange={(e) => setClosingCash(e.target.value)} placeholder="0" autoFocus />
        </div>
        <div>
          <label className="label">ملاحظات</label>
          <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        <button onClick={handleClose} disabled={loading} className="btn-primary w-full py-3">
          {loading ? '...' : 'إغلاق وتسليم'}
        </button>
      </div>
    </div>
  );
};
export default PosHandover;
