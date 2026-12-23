-- 유종(휘발유·고급 휘발유·경유·LPG). 차량은 새 기록의 기본값, 기록은 그때 넣은 것
-- 지금까지의 차와 기록은 NULL(모름). 짐작해 채우지 않음
ALTER TABLE vehicles ADD COLUMN fuel_type varchar(20) DEFAULT NULL;
ALTER TABLE fuel_records ADD COLUMN fuel_type varchar(20) DEFAULT NULL;
