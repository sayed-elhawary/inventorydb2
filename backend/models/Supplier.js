const mongoose = require('mongoose');

const supplierSchema = new mongoose.Schema(
  {
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    serialNumber: {
      type: String,
      required: true,
    },
    name: {
      type: String,
      required: [true, 'اسم المورد مطلوب'],
      trim: true,
    },
    phone: {
      type: String,
      required: [true, 'رقم التليفون مطلوب'],
      trim: true,
    },
    phone2: {
      type: String,
      trim: true,
      default: '',
    },
    address: {
      type: String,
      trim: true,
      default: '',
    },
    // الرصيد الحالي (موجب = علينا فلوس للمورد)
    currentBalance: {
      type: Number,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true }
);

supplierSchema.index({ company: 1, serialNumber: 1 }, { unique: true });

supplierSchema.pre('validate', async function (next) {
  if (this.isNew && !this.serialNumber) {
    const count = await mongoose.model('Supplier').countDocuments({ company: this.company });
    const year = new Date().getFullYear().toString().slice(-2);
    this.serialNumber = `SP-${year}-${String(count + 1).padStart(5, '0')}`;
  }
  next();
});

module.exports = mongoose.model('Supplier', supplierSchema);
