import mongoose from 'mongoose';

const DEV_DB_NAME = 'locodrop_dev';

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI);
    const dbName = conn.connection.name;
    const host   = conn.connection.host;

    console.log(`✅ MongoDB Connected: ${host} → database: "${dbName}"`);

    // ── Development isolation guard ───────────────────────────────────────────
    // In any non-production environment we refuse to run against a database
    // whose name is not "locodrop_dev".  This prevents accidental reads/writes
    // to production data when running locally or in CI.
    //
    // To satisfy this check, ensure MONGO_URI in server/.env ends with:
    //   /locodrop_dev   (e.g. mongodb+srv://user:pass@cluster.net/locodrop_dev)
    //
    // To bypass on purpose (e.g. staging with a different name), set:
    //   NODE_ENV=production  in your environment.
    // ─────────────────────────────────────────────────────────────────────────
    if (process.env.NODE_ENV !== 'production') {
      if (dbName !== DEV_DB_NAME) {
        console.error(
          `\n🚨  DATABASE ISOLATION GUARD TRIGGERED\n` +
          `    Connected database : "${dbName}"\n` +
          `    Expected for dev   : "${DEV_DB_NAME}"\n\n` +
          `    To fix: update MONGO_URI in server/.env so the path ends with\n` +
          `    /${DEV_DB_NAME}  e.g.:\n` +
          `      MONGO_URI=mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/${DEV_DB_NAME}\n\n` +
          `    If you intentionally need a different DB for local dev, rename it\n` +
          `    to "${DEV_DB_NAME}" or set NODE_ENV=production in server/.env.\n` +
          `    The server will not start until this is resolved.\n`
        );
        process.exit(1);
      }
      console.log(`✅ Dev database isolation confirmed: "${dbName}"`);
    }
  } catch (err) {
    console.error('❌ MongoDB connection error:', err.message);
    process.exit(1);
  }
};

export default connectDB;

