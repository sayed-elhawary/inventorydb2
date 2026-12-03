import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';
import {
  PackagePlus,
  Upload,
  X,
  ScanBarcode,
  ChevronDown,
} from 'lucide-react';
import toast from 'react-hot-toast';

const PACKAGING_OPTIONS = [
  'كرتونة',
  'علبة',
  'كيس',
  'زجاجة',
  'قطعة',
  'متر',
  'كيلو',
  'لتر',
  'صندوق',
  'شوال',
];

const NewProduct = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const barcodeRef = useRef(null);

  const [form, setForm] = useState({
    name: '',
    packagingType: '',
    customPackaging: '',
    subUnitName: '',
    subUnitsPerBase: '',
    thirdUnitName: '',
    thirdUnitsPerBase: '',
    openingBalance: '',
    purchasePrice: '',
    sellingPrice: '',
    barcode: '',
  });
  const [images, setImages] = useState([]); // File objects
  const [previews, setPreviews] = useState([]); // object URLs
  const [useCustomPack, setUseCustomPack] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showPackMenu, setShowPackMenu] = useState(false);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleImages = (e) => {
    const files = Array.from(e.target.files || []);
    if (images.length + files.length > 5) {
      toast.error('الحد الأقصى 5 صور');
      return;
    }
    const newPreviews = files.map((f) => URL.createObjectURL(f));
    setImages((prev) => [...prev, ...files]);
    setPreviews((prev) => [...prev, ...newPreviews]);
  };

  const removeImage = (index) => {
    URL.revokeObjectURL(previews[index]);
    setImages((prev) => prev.filter((_, i) => i !== index));
    setPreviews((prev) => prev.filter((_, i) => i !== index));
  };

  const selectPackaging = (opt) => {
    setForm({ ...form, packagingType: opt, customPackaging: '' });
    setUseCustomPack(false);
    setShowPackMenu(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const packaging = useCustomPack
      ? form.customPackaging.trim()
      : form.packagingType;

    if (!form.name.trim()) {
      toast.error('اسم الصنف مطلوب');
      return;
    }
    if (!packaging) {
      toast.error('نوع التعبئة مطلوب');
      return;
    }

    setLoading(true);
    try {
      const fd = new FormData();
      fd.append('name', form.name.trim());
      fd.append('packagingType', packaging);
      const units = [{ name: packaging, factor: 1 }];
      if (form.subUnitName.trim() && Number(form.subUnitsPerBase) > 0) {
        units.push({ name: form.subUnitName.trim(), factor: Number(form.subUnitsPerBase) });
      }
      if (form.thirdUnitName.trim() && Number(form.thirdUnitsPerBase) > 0) {
        units.push({ name: form.thirdUnitName.trim(), factor: Number(form.thirdUnitsPerBase) });
      }
      if ((form.subUnitName.trim() && !(Number(form.subUnitsPerBase) > 0)) ||
          (form.thirdUnitName.trim() && !(Number(form.thirdUnitsPerBase) > 0))) {
        toast.error('اكتب عدد الوحدات داخل العبوة بشكل صحيح');
        setLoading(false);
        return;
      }
      fd.append('units', JSON.stringify(units));
      fd.append('openingBalance', form.openingBalance || 0);
      fd.append('purchasePrice', form.purchasePrice || 0);
      fd.append('sellingPrice', form.sellingPrice || 0);
      fd.append('barcode', form.barcode.trim());
      images.forEach((img) => fd.append('images', img));

      const { data } = await api.post('/products', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      toast.success(`تم إنشاء الصنف ${data.serialNumber} بنجاح`);
      navigate('/products');
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        err.response?.data?.errors?.[0]?.msg ||
        'فشل حفظ الصنف';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  // Focus barcode input for scanner
  const focusBarcode = () => {
    barcodeRef.current?.focus();
    toast('جاهز لمسح الباركود — وجّه الماسح هنا', { icon: '📷' });
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <PackagePlus className="w-6 h-6 text-primary-600 dark:text-primary-400" />
          إنشاء كرت صنف جديد
        </h1>
        <p className="text-slate-500 dark:text-slate-400 mt-1">
          المسلسل يُنشأ تلقائياً • يمكنك رفع حتى 5 صور • الباركود يدعم الماسح الضوئي
        </p>
      </div>

      <form onSubmit={handleSubmit} className="card p-6 sm:p-8 space-y-6">
        {/* Name */}
        <div>
          <label className="label">اسم الصنف *</label>
          <input
            type="text"
            name="name"
            value={form.name}
            onChange={handleChange}
            className="input"
            placeholder="مثال: أرز بسمتي 5 كيلو"
            required
          />
        </div>

        {/* Packaging */}
        <div>
          <label className="label">نوع التعبئة *</label>
          <div className="relative">
            {!useCustomPack ? (
              <>
                <button
                  type="button"
                  onClick={() => setShowPackMenu(!showPackMenu)}
                  className="input flex items-center justify-between text-right"
                >
                  <span className={form.packagingType ? 'text-slate-800 dark:text-slate-100' : 'text-slate-400'}>
                    {form.packagingType || 'اختر نوع التعبئة...'}
                  </span>
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                </button>
                {showPackMenu && (
                  <div className="absolute z-20 mt-1 w-full bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg max-h-56 overflow-y-auto">
                    {PACKAGING_OPTIONS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => selectPackaging(opt)}
                        className="w-full text-right px-4 py-2.5 text-sm hover:bg-primary-50 dark:hover:bg-primary-900/30 hover:text-primary-700 dark:hover:text-primary-300 transition-colors"
                      >
                        {opt}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setUseCustomPack(true);
                        setShowPackMenu(false);
                        setForm({ ...form, packagingType: '' });
                      }}
                      className="w-full text-right px-4 py-2.5 text-sm text-primary-600 dark:text-primary-400 font-medium border-t border-slate-100 dark:border-slate-700 hover:bg-primary-50 dark:hover:bg-primary-900/30"
                    >
                      + كتابة نوع مخصص
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="flex gap-2">
                <input
                  type="text"
                  name="customPackaging"
                  value={form.customPackaging}
                  onChange={handleChange}
                  className="input flex-1"
                  placeholder="اكتب نوع التعبئة..."
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => {
                    setUseCustomPack(false);
                    setForm({ ...form, customPackaging: '' });
                  }}
                  className="btn-secondary px-3"
                >
                  اختيار
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Unit conversion */}
        <div className="rounded-xl border border-primary-100 dark:border-slate-700 bg-primary-50/40 dark:bg-slate-800/50 p-4 space-y-4">
          <div>
            <h3 className="font-semibold text-slate-800 dark:text-slate-100">تقسيم وحدة التعبئة</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              وحدة التعبئة المختارة هي وحدة الرصيد الأساسية. أضف الوحدات الأصغر وعددها داخل العبوة.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="label">الوحدة الأصغر (اختياري)</label>
              <input name="subUnitName" value={form.subUnitName} onChange={handleChange}
                className="input" placeholder="مثال: شريط" />
            </div>
            <div>
              <label className="label">عددها داخل {form.packagingType || form.customPackaging || 'وحدة التعبئة'}</label>
              <input name="subUnitsPerBase" type="number" min="0.000001" step="any"
                value={form.subUnitsPerBase} onChange={handleChange} className="input"
                placeholder="مثال: 4" />
            </div>
            <div>
              <label className="label">وحدة أصغر إضافية (اختياري)</label>
              <input name="thirdUnitName" value={form.thirdUnitName} onChange={handleChange}
                className="input" placeholder="مثال: قطعة" />
            </div>
            <div>
              <label className="label">عددها داخل {form.packagingType || form.customPackaging || 'وحدة التعبئة'}</label>
              <input name="thirdUnitsPerBase" type="number" min="0.000001" step="any"
                value={form.thirdUnitsPerBase} onChange={handleChange} className="input"
                placeholder="مثال: 40" />
            </div>
          </div>
          {(form.packagingType || form.customPackaging) && (
            <div className="text-sm text-primary-700 dark:text-primary-300 font-medium">
              {`1 ${form.packagingType || form.customPackaging}`}
              {form.subUnitName && Number(form.subUnitsPerBase) > 0 ? ` = ${form.subUnitsPerBase} ${form.subUnitName}` : ''}
              {form.thirdUnitName && Number(form.thirdUnitsPerBase) > 0 ? ` = ${form.thirdUnitsPerBase} ${form.thirdUnitName}` : ''}
            </div>
          )}
        </div>

        {/* Prices & Balance */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="label">الرصيد الافتتاحي بوحدة التعبئة *</label>
            <input
              type="number"
              name="openingBalance"
              value={form.openingBalance}
              onChange={handleChange}
              className="input"
              placeholder="0"
              min="0"
              step="any"
              required
            />
          </div>
          <div>
            <label className="label">سعر شراء وحدة التعبئة *</label>
            <input
              type="number"
              name="purchasePrice"
              value={form.purchasePrice}
              onChange={handleChange}
              className="input"
              placeholder="0.00"
              min="0"
              step="0.01"
              required
            />
          </div>
          <div>
            <label className="label">سعر بيع وحدة التعبئة *</label>
            <input
              type="number"
              name="sellingPrice"
              value={form.sellingPrice}
              onChange={handleChange}
              className="input"
              placeholder="0.00"
              min="0"
              step="0.01"
              required
            />
          </div>
        </div>

        {/* Barcode */}
        <div>
          <label className="label flex items-center justify-between">
            <span>الباركود</span>
            <button
              type="button"
              onClick={focusBarcode}
              className="text-xs text-primary-600 dark:text-primary-400 hover:text-primary-700 dark:hover:text-primary-300 flex items-center gap-1 font-medium"
            >
              <ScanBarcode className="w-3.5 h-3.5" />
              تفعيل الماسح
            </button>
          </label>
          <div className="relative">
            <input
              ref={barcodeRef}
              type="text"
              name="barcode"
              value={form.barcode}
              onChange={handleChange}
              className="input font-mono tracking-wider"
              placeholder="امسح الباركود أو اكتبه يدوياً..."
            />
            <ScanBarcode className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          </div>
          <p className="text-xs text-slate-400 mt-1.5">
            معظم ماسحات الباركود تعمل كلوحة مفاتيح — اضغط "تفعيل الماسح" ثم امسح
          </p>
        </div>

        {/* Images */}
        <div>
          <label className="label">صور الصنف (حتى 5 صور)</label>
          <div
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-xl p-6 text-center cursor-pointer hover:border-primary-400 hover:bg-primary-50/30 transition-colors"
          >
            <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <p className="text-sm text-slate-600 dark:text-slate-300 font-medium">اضغط لرفع الصور</p>
            <p className="text-xs text-slate-400 mt-1">PNG, JPG, WEBP — حتى 5 ميجا لكل صورة</p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              multiple
              onChange={handleImages}
              className="hidden"
            />
          </div>

          {previews.length > 0 && (
            <div className="mt-4 grid grid-cols-3 sm:grid-cols-5 gap-3">
              {previews.map((src, i) => (
                <div key={i} className="relative aspect-square rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 group">
                  <img src={src} alt="" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => removeImage(i)}
                    className="absolute top-1 left-1 w-6 h-6 rounded-full bg-red-500 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex flex-col-reverse sm:flex-row gap-3 pt-4 border-t border-slate-100 dark:border-slate-700">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="btn-secondary flex-1 sm:flex-none"
          >
            إلغاء
          </button>
          <button type="submit" disabled={loading} className="btn-primary flex-1">
            {loading ? (
              <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <PackagePlus className="w-4 h-4" />
                حفظ الصنف
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};

export default NewProduct;
