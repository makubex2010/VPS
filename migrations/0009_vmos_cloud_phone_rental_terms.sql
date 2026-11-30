-- Align CloudNest cloud-phone subscription terms with VMOS Cloud's published 30 / 90 / 365 day plans.
-- Preserve VPS month / quarter / year plans and historical order snapshots.
-- Carry forward the existing CloudNest prices from equivalent month / quarter / year plans.
INSERT INTO rental_plans (id,product_id,term_unit,term_count,price_twd,active)
SELECT lower(hex(randomblob(16))),p.id,'day',30,month_plan.price_twd,1
FROM products p
JOIN rental_plans month_plan ON month_plan.product_id=p.id AND month_plan.term_unit='month' AND month_plan.term_count=1
WHERE p.category='cloud_phone'
AND NOT EXISTS (SELECT 1 FROM rental_plans x WHERE x.product_id=p.id AND x.term_unit='day' AND x.term_count=30);
INSERT INTO rental_plans (id,product_id,term_unit,term_count,price_twd,active)
SELECT lower(hex(randomblob(16))),p.id,'day',90,quarter_plan.price_twd,1
FROM products p
JOIN rental_plans quarter_plan ON quarter_plan.product_id=p.id AND quarter_plan.term_unit='quarter' AND quarter_plan.term_count=1
WHERE p.category='cloud_phone'
AND NOT EXISTS (SELECT 1 FROM rental_plans x WHERE x.product_id=p.id AND x.term_unit='day' AND x.term_count=90);
INSERT INTO rental_plans (id,product_id,term_unit,term_count,price_twd,active)
SELECT lower(hex(randomblob(16))),p.id,'day',365,year_plan.price_twd,1
FROM products p
JOIN rental_plans year_plan ON year_plan.product_id=p.id AND year_plan.term_unit='year' AND year_plan.term_count=1
WHERE p.category='cloud_phone'
AND NOT EXISTS (SELECT 1 FROM rental_plans x WHERE x.product_id=p.id AND x.term_unit='day' AND x.term_count=365);
UPDATE rental_plans SET active=0
WHERE product_id IN (SELECT id FROM products WHERE category='cloud_phone')
AND term_unit IN ('month','quarter','year');
UPDATE rental_plans SET active=1
WHERE product_id IN (SELECT id FROM products WHERE category='cloud_phone')
AND term_unit='day' AND term_count IN (30,90,365);
