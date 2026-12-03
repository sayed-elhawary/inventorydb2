const mongoose = require('mongoose');

const posSessionSchema = new mongoose.Schema(
  {
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    serialNumber: { type: String, required: true },
    openedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    closedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    openingCash: { type: Number, default: 0 },
    closingCash: { type: Number, default: 0 },
    expectedCash: { type: Number, default: 0 },
    difference: { type: Number, default: 0 },
    totalSales: { type: Number, default: 0 },
    totalCashSales: { type: Number, default: 0 },
    salesCount: { type: Number, default: 0 },
    status: { type: String, enum: ['open', 'closed'], default: 'open' },
    notes: { type: String, default: '' },
    openedAt: { type: Date, default: Date.now },
    closedAt: { type: Date },
  },
  { timestamps: true }
);

posSessionSchema.index({ company: 1, serialNumber: 1 }, { unique: true });

posSessionSchema.pre('validate', async function (next) {
  if (this.isNew && !this.serialNumber) {
    const count = await mongoose.model('PosSession').countDocuments({ company: this.company });
    const year = new Date().getFullYear().toString().slice(-2);
    this.serialNumber = `POS-${year}-${String(count + 1).padStart(5, '0')}`;
  }
  next();
});

module.exports = mongoose.model('PosSession', posSessionSchema);
