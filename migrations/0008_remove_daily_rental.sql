-- Daily rental is no longer offered. Preserve historical order references.
UPDATE rental_plans SET active=0 WHERE term_unit='day';
