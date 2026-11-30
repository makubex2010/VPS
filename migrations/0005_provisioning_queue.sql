-- Durable, idempotent equipment provisioning queue. No provider credentials or secrets are stored here.
CREATE TABLE provisioning_jobs (
 id TEXT PRIMARY KEY,
 order_id TEXT NOT NULL UNIQUE REFERENCES orders(id),
 rental_instance_id TEXT NOT NULL REFERENCES rental_instances(id),
 status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','processing','succeeded','failed','manual_review')),
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts>=0),
 max_attempts INTEGER NOT NULL DEFAULT 5 CHECK(max_attempts BETWEEN 1 AND 20),
 available_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 locked_at TEXT,
 last_error TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_provisioning_jobs_ready ON provisioning_jobs(status,available_at,created_at);
CREATE INDEX idx_provisioning_jobs_rental ON provisioning_jobs(rental_instance_id,status);
