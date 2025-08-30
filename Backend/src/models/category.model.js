const mongoose = require("mongoose");
const categorySchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    maxlength: 50,
  },
  type: {
    type: String,
    enum: ["income", "expense"],
    default: "expense",
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User", // categories can be user-specific
    required: true,
  },
}, { timestamps: true });

module.exports = mongoose.model("Category", categorySchema);
