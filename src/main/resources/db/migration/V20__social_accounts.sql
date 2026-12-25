-- 카카오 같은 외부 로그인과 우리 계정의 연결
-- 다시 로그인할 때 이메일이 아니라 provider_user_id(그쪽 회원번호)로 찾음. 이메일은 양쪽에서 바뀔 수 있음
-- 회원번호는 대소문자를 구분하는 문자열이라 utf8mb4_bin. 사용자가 지워지면 DB 가 함께 지움
CREATE TABLE social_accounts (
  id bigint(20) NOT NULL AUTO_INCREMENT,
  created_at datetime(6) NOT NULL,
  updated_at datetime(6) NOT NULL,
  user_id bigint(20) NOT NULL,
  provider varchar(20) NOT NULL,
  provider_user_id varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_social_accounts_provider_user_id (provider, provider_user_id),
  UNIQUE KEY uk_social_accounts_user_provider (user_id, provider),
  CONSTRAINT fk_social_accounts_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
