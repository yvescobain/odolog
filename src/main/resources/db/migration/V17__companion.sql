-- 캐릭터 꾸미기. 기본은 기름방울·무채색
ALTER TABLE users
  ADD COLUMN companion_shape VARCHAR(20) NOT NULL DEFAULT 'DROP',
  ADD COLUMN companion_color VARCHAR(20) NOT NULL DEFAULT 'AUTO';
