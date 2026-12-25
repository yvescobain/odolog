-- 사용자가 비밀번호를 정했는지. 카카오로만 가입한 계정은 아무도 모르는 값이 들어 있어 0
ALTER TABLE users ADD COLUMN password_set BIT(1) NOT NULL DEFAULT b'1';

-- 이 칸이 생기기 전에 카카오로 가입한 계정. 계정과 연결이 같은 순간에 만들어짐
UPDATE users u
  JOIN social_accounts s ON s.user_id = u.id
   SET u.password_set = b'0'
 WHERE ABS(TIMESTAMPDIFF(SECOND, u.created_at, s.created_at)) < 2;
