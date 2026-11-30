-- VMOS device inventory and auditable manual assignment.
CREATE TABLE provider_devices (
 id TEXT PRIMARY KEY,
 provider_id TEXT NOT NULL REFERENCES providers(id),
 equipment_id TEXT NOT NULL,
 pad_code TEXT NOT NULL,
 pad_name TEXT,
 good_id TEXT,
 good_name TEXT,
 android_version TEXT,
 provider_status INTEGER,
 cvm_status INTEGER,
 sign_expiration_time TEXT,
 raw_json TEXT NOT NULL DEFAULT '{}',
 synced_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 assigned_user_id TEXT REFERENCES users(id),
 assigned_at TEXT,
 rental_instance_id TEXT REFERENCES rental_instances(id),
 UNIQUE(provider_id,equipment_id),
 UNIQUE(provider_id,pad_code)
);
CREATE INDEX idx_provider_devices_assignment ON provider_devices(provider_id,assigned_user_id,synced_at);
CREATE TABLE provider_device_assignment_logs (
 id TEXT PRIMARY KEY,
 provider_device_id TEXT NOT NULL REFERENCES provider_devices(id),
 user_id TEXT NOT NULL REFERENCES users(id),
 rental_instance_id TEXT NOT NULL REFERENCES rental_instances(id),
 assigned_by TEXT NOT NULL REFERENCES users(id),
 action TEXT NOT NULL CHECK(action IN ('assigned','released')),
 note TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_provider_device_assignment_logs_device ON provider_device_assignment_logs(provider_device_id,created_at);
