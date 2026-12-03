export const todayStr = () => {
  const d = new Date();
  return d.toISOString().slice(0, 10);
};

export const formatMoney = (n) =>
  new Intl.NumberFormat('ar-EG', {
    style: 'currency',
    currency: 'EGP',
    maximumFractionDigits: 2,
  }).format(n || 0);

export const imgUrl = (filename) =>
  filename
    ? `${import.meta.env.VITE_API_URL?.replace('/api', '') || 'http://localhost:5000'}/uploads/${filename}`
    : null;

/**
 * جلب الوقت والتاريخ من الإنترنت (توقيت القاهرة)
 * يستخدم worldtimeapi.org
 */
export async function fetchInternetTime() {
  try {
    const res = await fetch('https://worldtimeapi.org/api/timezone/Africa/Cairo', {
      cache: 'no-store',
    });
    if (!res.ok) throw new Error('time api failed');
    const data = await res.json();
    // data.datetime مثل: 2026-12-02T11:53:00.123456+02:00
    const dt = new Date(data.datetime);
    return {
      date: dt.toLocaleDateString('ar-EG', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        timeZone: 'Africa/Cairo',
      }),
      time: dt.toLocaleTimeString('ar-EG', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
        timeZone: 'Africa/Cairo',
      }),
      iso: data.datetime,
      raw: dt,
    };
  } catch (err) {
    // fallback محلي لو النت فشل
    const dt = new Date();
    return {
      date: dt.toLocaleDateString('ar-EG', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }),
      time: dt.toLocaleTimeString('ar-EG', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      }),
      iso: dt.toISOString(),
      raw: dt,
      offline: true,
    };
  }
}
