const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema({
  customerNumber: String,
  items: [{ name: String, price: Number }],
  total: Number,
  status: { type: String, default: "pending" },
  paystackRef: String,
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Order', orderSchema);