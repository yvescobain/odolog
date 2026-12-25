-- 차 종류(세단·SUV 등). 사용자가 직접 고른 것만
-- NULL 이면 화면이 모델명으로 짐작. 짐작한 값은 채워 넣지 않음
ALTER TABLE vehicles ADD COLUMN body_type varchar(20) DEFAULT NULL;
