const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const { protect } = require('../middleware/auth');

const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE || '7d',
  });
};

const formatUser = (user) => {
  const company = user.company
    ? {
        _id: user.company._id || user.company,
        name: user.company.name || '',
        logo: user.company.logo || '',
        slug: user.company.slug || '',
      }
    : null;

  return {
    _id: user._id,
    username: user.username,
    name: user.name,
    role: user.role,
    permissions: user.permissions || [],
    company,
    token: generateToken(user._id),
  };
};

// @route   POST /api/auth/login
router.post(
  '/login',
  [
    body('username').notEmpty().withMessage('اسم المستخدم مطلوب'),
    body('password').notEmpty().withMessage('كلمة المرور مطلوبة'),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    try {
      const { username, password } = req.body;
      const user = await User.findOne({ username }).populate('company', 'name logo slug isActive');

      if (user && (await user.matchPassword(password))) {
        if (!user.isActive) {
          return res.status(401).json({ message: 'الحساب معطل' });
        }
        if (user.role !== 'superadmin' && user.company && user.company.isActive === false) {
          return res.status(401).json({ message: 'الشركة معطلّة، تواصل مع الدعم' });
        }
        res.json(formatUser(user));
      } else {
        res.status(401).json({ message: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
      }
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  }
);

// @route   GET /api/auth/me
router.get('/me', protect, async (req, res) => {
  res.json({
    _id: req.user._id,
    username: req.user.username,
    name: req.user.name,
    role: req.user.role,
    permissions: req.user.permissions || [],
    company: req.user.company
      ? {
          _id: req.user.company._id,
          name: req.user.company.name,
          logo: req.user.company.logo,
          slug: req.user.company.slug,
        }
      : null,
  });
});

/**
 * إنشاء أول Super Admin مرة واحدة فقط (عند عدم وجود أي مستخدم)
 * يُستخدم في الإعداد الأولي فقط — بعد كده يُقفل تلقائياً
 */
router.post(
  '/setup-superadmin',
  [
    body('username').trim().isLength({ min: 3 }).withMessage('اسم المستخدم 3 أحرف على الأقل'),
    body('password').isLength({ min: 6 }).withMessage('كلمة المرور 6 أحرف على الأقل'),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    try {
      const count = await User.countDocuments();
      if (count > 0) {
        return res.status(403).json({
          message: 'تم إعداد النظام مسبقاً. لا يمكن إنشاء مشرف عام جديد من هنا.',
        });
      }

      const { username, password, name } = req.body;
      const user = await User.create({
        username,
        password,
        name: name || 'المشرف العام',
        role: 'superadmin',
        company: null,
        permissions: [],
      });

      res.status(201).json(formatUser(user));
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  }
);

// التحقق هل النظام جاهز (هل فيه مشرف عام؟)
router.get('/setup-status', async (req, res) => {
  try {
    const count = await User.countDocuments({ role: 'superadmin' });
    res.json({ needsSetup: count === 0 });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;
