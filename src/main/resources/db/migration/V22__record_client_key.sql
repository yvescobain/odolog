-- 새 기록에 화면이 붙인 번호. 같은 차에 같은 번호가 다시 오면 처음 저장한 기록을 돌려줌(중복 저장 방지)
-- 지금까지의 기록과 번호 없이 온 요청은 NULL. 유니크는 NULL 끼리 부딪치지 않음
-- 번호를 앞에 둠. vehicle_id 가 앞이면 외래키 인덱스를 대신해 버림
ALTER TABLE fuel_records
  ADD COLUMN client_key varchar(36) DEFAULT NULL,
  ADD UNIQUE KEY uk_fuel_records_client_key (client_key, vehicle_id);
ALTER TABLE maintenance_records
  ADD COLUMN client_key varchar(36) DEFAULT NULL,
  ADD UNIQUE KEY uk_maintenance_records_client_key (client_key, vehicle_id);
ALTER TABLE expenses
  ADD COLUMN client_key varchar(36) DEFAULT NULL,
  ADD UNIQUE KEY uk_expenses_client_key (client_key, vehicle_id);
