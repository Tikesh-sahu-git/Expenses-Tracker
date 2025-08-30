const mongoose = require("mongoose");

const expenseSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true, // remove extra spaces
  },
  amount: {
    type: Number,
    required: true,
    min: 0,
  },
  category: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Category", // linked to Category schema
    required: true,
  },
  paymentMethod: {
    type: String,
    enum: ["cash", "credit_card", "debit_card", "upi", "bank_transfer", "other"],
    default: "cash",
  },
  date: {
    type: Date,
    default: Date.now,
  },
  notes: {
    type: String,
    maxlength: 200,
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User", // the user who created this expense
    required: true,
  },
}, { timestamps: true });

module.exports = mongoose.model("Expense", expenseSchema);
