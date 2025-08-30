const mongoose = require("mongoose");
const dotenv = require("dotenv");

dotenv.config();

const dbname = process.env.DB_NAME;
const dbURI =
  process.env.MONGO_URI ||
  `mongodb+srv://${process.env.MONGO_USER}:${process.env.MONGO_PASS}@${process.env.MONGO_CLUSTER}/${dbname}?retryWrites=true&w=majority`;

let retryCount = 0;
const MAX_RETRY_DELAY = 60000; // 60s cap

const connectDB = async () => {
  try {
    await mongoose.connect(dbURI, {
      dbName: dbname,
      serverSelectionTimeoutMS: 5000, // timeout if cannot connect
    });
    console.log("✅ MongoDB connected");
    retryCount = 0;
  } catch (error) {
    retryCount++;
    const retryDelay = Math.min(5000 * 2 ** (retryCount - 1), MAX_RETRY_DELAY);
    console.error(`❌ DB connection failed: ${error.message}`);
    setTimeout(connectDB, retryDelay);
  }
};

module.exports = connectDB;
