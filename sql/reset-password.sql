-- ============================================================
-- 重置管理员密码（忘记密码时用）
-- 用法：Neon 控制台 -> 你的项目 -> SQL Editor，粘贴执行
-- 本脚本把 admin 的密码重置为：xsh2026su
-- 登录成功后可进 /admin/users 自行改密码，或换成本文件末尾的自定义方式
-- ============================================================

-- 1) 先看现有账号（确认用户名到底是 admin 还是别的）
SELECT id, username, real_name, left(password_hash, 15) AS hash_prefix, created_at
FROM admin_users
ORDER BY id;

-- 2) 重置 admin 的密码为 xsh2026su
UPDATE admin_users
SET password_hash = 'pbkdf2$100000$yFClvc9uX31311-8IOT6gQ$CaUwqxe9gEoDqATaHCf7fAd3ou616dUN6Bk0-iwQGbs'
WHERE username = 'admin';

-- 3) 如果第 1 步发现账号名不是 admin（比如改名了），改成对应用户名：
-- UPDATE admin_users
-- SET password_hash = 'pbkdf2$100000$yFClvc9uX31311-8IOT6gQ$CaUwqxe9gEoDqATaHCf7fAd3ou616dUN6Bk0-iwQGbs'
-- WHERE username = '你的用户名';

-- 4) 如果表里一个账号都没有（被误删），重新插一个：
-- INSERT INTO admin_users (username, password_hash, real_name)
-- VALUES ('admin', 'pbkdf2$100000$yFClvc9uX31311-8IOT6gQ$CaUwqxe9gEoDqATaHCf7fAd3ou616dUN6Bk0-iwQGbs', '系统管理员');

-- 5) 校验：hash_prefix 应以 pbkdf2$100000$ 开头
SELECT username, left(password_hash, 15) AS hash_prefix FROM admin_users ORDER BY id;

-- ============================================================
-- 想用自定义密码：
--   本地项目目录执行  node scripts/hash-password.mjs 你的新密码
--   把输出整串替换到上面的 password_hash 里再执行
-- ============================================================
