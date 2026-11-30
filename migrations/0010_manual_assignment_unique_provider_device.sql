-- Prevent the same provider device from being assigned to multiple CloudNest rentals.
CREATE UNIQUE INDEX IF NOT EXISTS idx_rental_provider_instance_unique
ON rental_instances(provider_id, provider_instance_id)
WHERE provider_instance_id IS NOT NULL;
