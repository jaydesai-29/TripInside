-- TripInside Social OAuth Migration (Google, Meta, Apple)
ALTER TABLE users ADD COLUMN auth_provider TEXT NOT NULL DEFAULT 'password';
ALTER TABLE users ADD COLUMN provider_subject TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_provider_sub
  ON users(auth_provider, provider_subject)
  WHERE provider_subject IS NOT NULL;
