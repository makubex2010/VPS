-- Align legacy seeded catalogue with CloudNest's selected billing periods.
-- Hourly plans are retained for historical order references but are no longer purchasable.
UPDATE rental_plans SET active=0 WHERE term_unit='hour';
