-- 내 차 사진. 차 한 대에 한 장(uk_vehicle_photos_vehicle_id), 차량이 지워지면 함께 지워짐
CREATE TABLE vehicle_photos (
  id bigint(20) NOT NULL AUTO_INCREMENT,
  created_at datetime(6) NOT NULL,
  updated_at datetime(6) NOT NULL,
  public_id varchar(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  vehicle_id bigint(20) NOT NULL,
  content mediumblob NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_vehicle_photos_public_id (public_id),
  UNIQUE KEY uk_vehicle_photos_vehicle_id (vehicle_id),
  CONSTRAINT fk_vehicle_photos_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 지금 사진의 public_id. 차량을 읽을 때 사진이 있는지 바로 알게. 없으면 NULL(3D 그림)
ALTER TABLE vehicles ADD COLUMN photo_id varchar(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL;
