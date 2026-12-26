-- 색상판에서 직접 고른 차 색(#RRGGBB). 이름 색(color)과 둘 중 하나만
-- color 에 섞지 않음. 옛 앱은 모르는 값을 견본 없음으로 읽음
ALTER TABLE vehicles ADD COLUMN custom_color varchar(7) DEFAULT NULL;
