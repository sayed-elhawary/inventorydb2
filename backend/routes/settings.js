const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const mongoose = require('mongoose');
const { protect, tenantFilter, getCompanyId, authorizePermission } = require('../middleware/auth');
const Company = require('../models/Company');

const uploadDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.png';
    cb(null, 'company-logo' + ext);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (/jpeg|jpg|png|webp|svg|gif/.test(file.mimetype) || /\.(jpe?g|png|webp|svg|gif)$/i.test(file.originalname)) {
      cb(null, true);
    } else cb(new Error('صورة فقط'));
  },
});

// Memory upload for backup restore (JSON)
const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
});

// Public settings (no auth needed for branding on login)
router.get('/', (req, res) => {
  const logoFile = process.env.COMPANY_LOGO || findLogoFile();
  res.json({
    companyName: process.env.COMPANY_NAME || 'مخزني',
    logo: logoFile ? '/uploads/' + logoFile : null,
  });
});

function findLogoFile() {
  if (!fs.existsSync(uploadDir)) return null;
  const files = fs.readdirSync(uploadDir);
  const logo = files.find((f) => f.startsWith('company-logo'));
  return logo || null;
}

// Update company name (admin)
router.put('/company', protect, authorizePermission, (req, res) => {
  const { companyName } = req.body;
  if (!companyName || !companyName.trim()) {
    return res.status(400).json({ message: 'اسم الشركة مطلوب' });
  }
  process.env.COMPANY_NAME = companyName.trim();

  try {
    const envPath = path.join(__dirname, '../.env');
    let envContent = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';
    if (/^COMPANY_NAME=.*/m.test(envContent)) {
      envContent = envContent.replace(/^COMPANY_NAME=.*/m, 'COMPANY_NAME=' + companyName.trim());
    } else {
      envContent += '\nCOMPANY_NAME=' + companyName.trim() + '\n';
    }
    fs.writeFileSync(envPath, envContent);
  } catch (e) {
    console.error('Could not write .env:', e.message);
  }

  res.json({
    companyName: process.env.COMPANY_NAME,
    logo: findLogoFile() ? '/uploads/' + findLogoFile() : null,
  });
});

// Upload logo
router.post('/logo', protect, authorizePermission, upload.single('logo'), (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'ارفع صورة' });
  process.env.COMPANY_LOGO = req.file.filename;
  try {
    const envPath = path.join(__dirname, '../.env');
    let envContent = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';
    if (/^COMPANY_LOGO=.*/m.test(envContent)) {
      envContent = envContent.replace(/^COMPANY_LOGO=.*/m, 'COMPANY_LOGO=' + req.file.filename);
    } else {
      envContent += '\nCOMPANY_LOGO=' + req.file.filename + '\n';
    }
    fs.writeFileSync(envPath, envContent);
  } catch (e) {
    console.error(e.message);
  }
  res.json({
    companyName: process.env.COMPANY_NAME || 'مخزني',
    logo: '/uploads/' + req.file.filename,
  });
});

// ——— Backup / Restore / Wipe ———

const COLLECTION_MODELS = {
  users: require('../models/User'),
  products: require('../models/Product'),
  clients: require('../models/Client'),
  suppliers: require('../models/Supplier'),
  invoices: require('../models/Invoice'),
  transactions: require('../models/Transaction'),
  stockmovements: require('../models/StockMovement'),
  possessions: require('../models/PosSession'),
};

// Download full backup as JSON
router.get('/backup', protect, authorizePermission, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'للمدير فقط' });
    }
    const data = {
      meta: {
        version: 1,
        exportedAt: new Date().toISOString(),
        companyName: process.env.COMPANY_NAME || 'مخزني',
      },
      collections: {},
    };

    for (const [name, Model] of Object.entries(COLLECTION_MODELS)) {
      let q = {};
      if (name !== 'users' && req.user.role !== 'superadmin') {
        q = { company: getCompanyId(req) };
      } else if (name === 'users' && req.user.role !== 'superadmin') {
        q = { company: getCompanyId(req) };
      }
      const docs = await Model.find(q).lean();
      data.collections[name] = docs;
    }

    const filename = `backup-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(JSON.stringify(data, null, 2));
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: e.message || 'فشل النسخ الاحتياطي' });
  }
});

// Restore from uploaded JSON backup
router.post('/restore', protect, authorizePermission, memoryUpload.single('backup'), async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'للمدير فقط' });
    }
    if (!req.file) {
      return res.status(400).json({ message: 'ارفع ملف النسخة الاحتياطية' });
    }

    let payload;
    try {
      payload = JSON.parse(req.file.buffer.toString('utf8'));
    } catch {
      return res.status(400).json({ message: 'ملف غير صالح — يجب أن يكون JSON' });
    }

    if (!payload.collections || typeof payload.collections !== 'object') {
      return res.status(400).json({ message: 'صيغة النسخة الاحتياطية غير معروفة' });
    }

    const summary = {};
    for (const [name, Model] of Object.entries(COLLECTION_MODELS)) {
      const docs = payload.collections[name];
      if (!Array.isArray(docs)) continue;

      await Model.deleteMany({});
      if (docs.length > 0) {
        // Preserve _id from backup
        await Model.insertMany(docs, { ordered: false });
      }
      summary[name] = docs.length;
    }

    res.json({
      message: 'تم استعادة النسخة الاحتياطية بنجاح',
      summary,
      exportedAt: payload.meta?.exportedAt || null,
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: e.message || 'فشل الاستعادة' });
  }
});

// Wipe business data (keep users by default, or wipe all if confirmed)
router.post('/wipe', protect, authorizePermission, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'للمدير فقط' });
    }

    const { confirm, keepUsers } = req.body;
    if (confirm !== 'DELETE_ALL_DATA') {
      return res.status(400).json({
        message: 'للتأكيد أرسل confirm: "DELETE_ALL_DATA"',
      });
    }

    const summary = {};
    for (const [name, Model] of Object.entries(COLLECTION_MODELS)) {
      if (keepUsers !== false && name === 'users') {
        summary[name] = 'تم الإبقاء على المستخدمين';
        continue;
      }
      const result = await Model.deleteMany({});
      summary[name] = result.deletedCount;
    }

    res.json({
      message: 'تم حذف البيانات',
      summary,
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: e.message || 'فشل الحذف' });
  }
});

module.exports = router;
