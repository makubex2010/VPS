-- 租期調整：平台不再提供時租，既有時租方案一律停用並移除展示資料。
DELETE FROM rental_plans WHERE term_unit = 'hour';

-- VPS 可選作業系統；實際開通版本仍須以供應商映像檔庫存及授權為準。
UPDATE products
SET specifications_json = '{"cpu":"2 vCPU","ram":"4 GB","storage":"60 GB SSD","os_options":["Ubuntu 22.04 LTS","Ubuntu 24.04 LTS","Debian 12","Debian 13","AlmaLinux 9","Rocky Linux 9","Windows Server 2019","Windows Server 2022","Windows Server 2025"]}'
WHERE id = 'vps-basic';

UPDATE products
SET specifications_json = '{"cpu":"4 vCPU","ram":"8 GB","storage":"120 GB NVMe","os_options":["Ubuntu 22.04 LTS","Ubuntu 24.04 LTS","Debian 12","Debian 13","AlmaLinux 9","Rocky Linux 9","Windows Server 2019","Windows Server 2022","Windows Server 2025"]}'
WHERE id = 'vps-pro';

UPDATE products
SET specifications_json = '{"cpu":"8 vCPU","ram":"16 GB","storage":"240 GB NVMe","os_options":["Ubuntu 22.04 LTS","Ubuntu 24.04 LTS","Debian 12","Debian 13","AlmaLinux 9","Rocky Linux 9","Windows Server 2019","Windows Server 2022","Windows Server 2025"]}'
WHERE id = 'vps-performance';
