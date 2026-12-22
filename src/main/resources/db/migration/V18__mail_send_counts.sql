-- 한 시간마다 보낸 메일 수. 발송 서비스(Gmail)의 하루 한도 전에 멈추려고 최근 24시간을 더함
-- 메모리에 두면 배포할 때마다 0 부터라 한도를 넘길 수 있음
CREATE TABLE mail_send_counts (
  id bigint(20) NOT NULL AUTO_INCREMENT,
  created_at datetime(6) NOT NULL,
  updated_at datetime(6) NOT NULL,
  hour_start datetime(6) NOT NULL,
  sent int(11) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_mail_send_counts_hour_start (hour_start)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
