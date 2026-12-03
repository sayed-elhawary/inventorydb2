import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';
import ProductGrid from '../components/ProductGrid';
import { RotateCcw, Trash2 } from 'lucide-react';
import { formatMoney } from '../utils/date';
import toast from 'react-hot-toast';

const SaleReturn = () => {
  const navigate = useNavigate();
  const [clients, setClients] = useState([]);
  const [products, setProducts] = useState([]);
  const [clientId, setClientId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [items, setItems] = useState([]);
  const [refundAmount, setRefundAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [barcode, setBarcode] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    Promise.all([api.get('/clients'), api.get('/products')]).then(([c, p]) => {
      setClients(c.data);
      setProducts(p.data);
    });
  }, []);

  const addProduct = (product) => {
    setItems((prev) => {
      const ex = prev.find((i) => i.productId === product._id);
      if (ex) {
        return prev.map((i) =>
          i.productId === product._id
            ? { ...i, quantity: i.quantity + 1, total: (i.quantity + 1) * i.unitPrice }
            : i
        );
      }
      return [...prev, {
        productId: product._id, name: product.name,
        quantity: 1, unitPrice: product.sellingPrice || 0,
        total: product.sellingPrice || 0,
      }];
    });
  };

  const handleBarcode = (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const p = products.find((x) => x.barcode === barcode.trim() || x.serialNumber === barcode.trim());
    if (p) { addProduct(p); toast.success('تم إضافة: ' + p.name); setBarcode(''); }
    else toast.error('صنف غير موجود');
  };

  const updateItem = (idx, field, value) => {
    setItems((prev) => prev.map((item, i) => {
      if (i !== idx) return item;
      if (value === '' || /^\d*\.?\d*$/.test(value)) {
        const num = value === '' ? '' : parseFloat(value);
        const updated = { ...item, [field]: value === '' ? '' : num };
        updated.total = (Number(updated.quantity) || 0) * (Number(updated.unitPrice) || 0);
        return updated;
      }
      return item;
    }));
  };

  const total = items.reduce((s, i) => s + (Number(i.total) || 0), 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!items.length) return toast.error('أضف أصنافاً');
    setLoading(true);
    try {
      await api.post('/invoices/sale-return', {
        clientId: clientId || undefined,
        customerName: customerName || 'مرتجع',
        items: items.map((i) => ({ productId: i.productId, quantity: Number(i.quantity), unitPrice: Number(i.unitPrice) })),
        refundAmount: Number(refundAmount) || 0,
        notes,
      });
      toast.success('تم حفظ مرتجع البيع');
      navigate('/invoices');
    } catch (err) {
      toast.error(err.response?.data?.message || 'فشل الحفظ');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 mb-6">
        <RotateCcw className="w-6 h-6 text-primary-600 dark:text-primary-400" /> مرتجع بيع
      </h1>
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="card p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label">عميل مسجل (اختياري)</label>
            <select className="input" value={clientId} onChange={(e) => setClientId(e.target.value)}>
              <option value="">— بدون / نقدي —</option>
              {clients.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">اسم العميل</label>
            <input className="input" value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="اختياري" />
          </div>
        </div>
        <div className="card p-5">
          <label className="label">باركود</label>
          <input className="input font-mono mb-4" value={barcode} onChange={(e) => setBarcode(e.target.value)} onKeyDown={handleBarcode} placeholder="امسح واضغط Enter" />
          <ProductGrid products={products} onSelect={addProduct} showStock />
        </div>
        {items.length > 0 && (
          <div className="card overflow-hidden">
            <table className="w-full text-sm">
              <thead><tr className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                <th className="text-right px-4 py-2">الصنف</th>
                <th className="text-right px-4 py-2 w-24">كمية</th>
                <th className="text-right px-4 py-2 w-28">سعر</th>
                <th className="text-right px-4 py-2">إجمالي</th>
                <th className="w-10"></th>
              </tr></thead>
              <tbody className="divide-y">
                {items.map((item, idx) => (
                  <tr key={item.productId}>
                    <td className="px-4 py-2">{item.name}</td>
                    <td className="px-4 py-2"><input className="input py-1 text-center no-spinner" value={item.quantity} onChange={(e) => updateItem(idx, 'quantity', e.target.value)} /></td>
                    <td className="px-4 py-2"><input className="input py-1 text-center no-spinner" value={item.unitPrice} onChange={(e) => updateItem(idx, 'unitPrice', e.target.value)} /></td>
                    <td className="px-4 py-2 font-semibold">{formatMoney(item.total)}</td>
                    <td><button type="button" onClick={() => setItems((p) => p.filter((_, i) => i !== idx))} className="p-1 text-red-500"><Trash2 className="w-4 h-4" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="card p-5 flex flex-wrap gap-4 items-end">
          <div><label className="label">مبلغ مسترد للعميل</label><input className="input no-spinner" value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} placeholder="0" /></div>
          <div className="flex-1"><label className="label">ملاحظات</label><input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
          <div className="text-sm font-bold">الإجمالي: {formatMoney(total)}</div>
        </div>
        <button type="submit" disabled={loading} className="btn-primary w-full">{loading ? '...' : 'حفظ مرتجع البيع'}</button>
      </form>
    </div>
  );
};
export default SaleReturn;
