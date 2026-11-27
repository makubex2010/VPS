-- 開發展示商品資料；價格為範例，正式上線前須由管理後台核定。
INSERT INTO products (id,category,name,description,region,specifications_json) VALUES
('vps-basic','vps','VPS 入門型','適合網站、測試與輕量服務','台灣／依供應庫存','{"cpu":"2 vCPU","ram":"4 GB","storage":"60 GB SSD"}'),
('vps-pro','vps','VPS 進階型','適合中型網站與常駐應用','台灣／依供應庫存','{"cpu":"4 vCPU","ram":"8 GB","storage":"120 GB NVMe"}'),
('vps-performance','vps','VPS 高效型','適合高負載工作與大型應用','多地區／依供應庫存','{"cpu":"8 vCPU","ram":"16 GB","storage":"240 GB NVMe"}'),
('phone-standard','cloud_phone','雲手機標準型','適合日常 Android 應用','依供應商設備所在地','{"platform":"Android","tier":"standard"}'),
('phone-pro','cloud_phone','雲手機進階型','適合長時間與多工作階段使用','依供應商設備所在地','{"platform":"Android","tier":"pro"}');
INSERT INTO rental_plans (id,product_id,term_unit,term_count,price_twd) VALUES
('vps-basic-hour','vps-basic','hour',1,3),('vps-basic-day','vps-basic','day',1,45),('vps-basic-month','vps-basic','month',1,899),('vps-basic-quarter','vps-basic','quarter',1,2499),('vps-basic-year','vps-basic','year',1,8999),
('vps-pro-hour','vps-pro','hour',1,6),('vps-pro-day','vps-pro','day',1,89),('vps-pro-month','vps-pro','month',1,1699),('vps-pro-quarter','vps-pro','quarter',1,4799),('vps-pro-year','vps-pro','year',1,16999),
('vps-performance-hour','vps-performance','hour',1,12),('vps-performance-day','vps-performance','day',1,169),('vps-performance-month','vps-performance','month',1,3299),('vps-performance-quarter','vps-performance','quarter',1,9299),('vps-performance-year','vps-performance','year',1,32999),
('phone-standard-hour','phone-standard','hour',1,2),('phone-standard-day','phone-standard','day',1,29),('phone-standard-month','phone-standard','month',1,599),('phone-standard-quarter','phone-standard','quarter',1,1599),('phone-standard-year','phone-standard','year',1,5999),
('phone-pro-hour','phone-pro','hour',1,4),('phone-pro-day','phone-pro','day',1,55),('phone-pro-month','phone-pro','month',1,1099),('phone-pro-quarter','phone-pro','quarter',1,2999),('phone-pro-year','phone-pro','year',1,10999);
