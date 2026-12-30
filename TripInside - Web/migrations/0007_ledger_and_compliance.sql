-- TripInside v7 Compliance, Immutable Ledger & Partner Schema
-- Zero fake transactions: ready for real Razorpay / agency accounting.

CREATE TABLE IF NOT EXISTS ledger_entries (
  id TEXT PRIMARY KEY,
  tx_group_id TEXT NOT NULL,
  booking_id TEXT REFERENCES bookings(id),
  account TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('DEBIT', 'CREDIT')),
  amount_minor INTEGER NOT NULL CHECK (amount_minor >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ledger_group ON ledger_entries(tx_group_id);
CREATE INDEX IF NOT EXISTS idx_ledger_booking ON ledger_entries(booking_id);

CREATE TABLE IF NOT EXISTS consent_records (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  policy_version TEXT NOT NULL,
  scope TEXT NOT NULL,
  granted INTEGER NOT NULL CHECK (granted IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_consent_user ON consent_records(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS partner_agreements (
  id TEXT PRIMARY KEY,
  partner_name TEXT NOT NULL,
  commission_bps INTEGER NOT NULL DEFAULT 500 CHECK (commission_bps BETWEEN 0 AND 5000),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'suspended')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
