const mongoose = require('mongoose');

const clientSchema = new mongoose.Schema(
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
      required: [true, 'اسم العميل مطلوب'],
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
    invoiceLimit: {
      type: Number,
      required: [true, 'حد الفواتير مطلوب'],
      min: 0,
      default: 0,
    },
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

clientSchema.index({ company: 1, serialNumber: 1 }, { unique: true });

clientSchema.pre('validate', async function (next) {
  if (this.isNew && !this.serialNumber) {
    const count = await mongoose.model('Client').countDocuments({ company: this.company });
    const year = new Date().getFullYear().toString().slice(-2);
    this.serialNumber = `CL-${year}-${String(count + 1).padStart(5, '0')}`;
  }
  next();
});

module.exports = mongoose.model('Client', clientSchema);
