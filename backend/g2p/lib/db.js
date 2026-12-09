const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://placeholder_user:placeholder_password@placeholder_host:5432/placeholder_db'
});

// Idempotent startup schema checks so code deploys never crash on missing columns
const STARTUP_MIGRATIONS = [
  `ALTER TABLE vendors ADD COLUMN IF NOT EXISTS vendor_setup_completed BOOLEAN DEFAULT false;`,
  `ALTER TABLE vendors ADD COLUMN IF NOT EXISTS print_agent_token UUID UNIQUE DEFAULT gen_random_uuid();`,
  `ALTER TABLE printshop_settings ADD COLUMN IF NOT EXISTS qr_fg_color TEXT DEFAULT '#000000';`,
  `ALTER TABLE printshop_settings ADD COLUMN IF NOT EXISTS qr_bg_color TEXT DEFAULT '#ffffff';`,
  `ALTER TABLE printshop_settings ADD COLUMN IF NOT EXISTS qr_logo_url TEXT;`,
  `ALTER TABLE printshop_jobs ADD COLUMN IF NOT EXISTS allow_download BOOLEAN DEFAULT true;`,
  `ALTER TABLE printshop_jobs ADD COLUMN IF NOT EXISTS batch_id UUID;`,
  `ALTER TABLE printshop_jobs ADD COLUMN IF NOT EXISTS razorpay_order_id TEXT;`,
  `ALTER TABLE vendor_otps ADD COLUMN IF NOT EXISTS attempts INTEGER DEFAULT 0;`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'g2p_event_type') THEN CREATE TYPE g2p_event_type AS ENUM ('page_view', 'upload_received', 'file_downloaded', 'file_previewed'); END IF; END$$;`,
  `CREATE TABLE IF NOT EXISTS g2p_analytics_events (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), vendor_id TEXT NOT NULL, sender_name TEXT, event_type g2p_event_type NOT NULL, file_size_bytes BIGINT DEFAULT 0, file_type TEXT, user_agent TEXT, file_name TEXT, created_at TIMESTAMPTZ DEFAULT NOW());`,
  `ALTER TABLE g2p_analytics_events ADD COLUMN IF NOT EXISTS file_name TEXT;`,
  `CREATE INDEX IF NOT EXISTS idx_g2p_analytics_vendor ON g2p_analytics_events(vendor_id, created_at DESC);`,
];

let schemaReadyPromise = null;
function ensureSchema() {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      for (const sql of STARTUP_MIGRATIONS) {
        try {
          await pool.query(sql);
        } catch (err) {
          console.warn('[DB] Startup migration skipped/failed:', sql, err.message);
        }
      }
    })();
  }
  return schemaReadyPromise;
}

ensureSchema();

// Helper to get a client for transactions
async function getTransactionClient() {
  await ensureSchema();
  const client = await pool.connect();
  return client;
}

module.exports = {
  pool,
  query: async (text, params) => {
    await ensureSchema();
    return pool.query(text, params);
  },
  getTransactionClient,
};
