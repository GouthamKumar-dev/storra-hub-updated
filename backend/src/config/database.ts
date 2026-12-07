import "dotenv/config";
import mongoose from "mongoose";
import logger from "../utils/logger";

export const connectDB = async (): Promise<void> => {
  try {
    // MONGO_URL only — no longer falls back to DATABASE_URL, which used to
    // make it ambiguous which var was actually authoritative for the Mongo
    // connection whenever both happened to be set.
    const url = process.env.MONGO_URL;

    if (!url) {
      logger.error("❌ MONGO_URL is missing in .env");
      throw new Error("MONGO_URL environment variable is required");
    }

    const maxPoolSize = Number(process.env.MONGO_MAX_POOL_SIZE || 10);
    const minPoolSize = Number(process.env.MONGO_MIN_POOL_SIZE || 2);

    await mongoose.connect(url, {
      maxPoolSize,
      minPoolSize,
      serverSelectionTimeoutMS: 10000,
    });
    logger.info(`✅ MongoDB connected to DB: ${mongoose.connection.name} (pool: min ${minPoolSize}, max ${maxPoolSize})`);
  } catch (err) {
    logger.error("❌ Database connection failed", err);
    process.exit(1);
  }
};

export const disconnectDB = async (): Promise<void> => {
  await mongoose.disconnect();
};


