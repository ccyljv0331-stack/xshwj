// 生成管理员密码哈希（与 api/db.js 内的 WebCrypto PBKDF2 算法完全一致）
// 用法：node scripts/hash-password.mjs 你的新密码
// 依赖 Node 18+（使用内置 node:crypto），无需安装任何包
import { pbkdf2, randomBytes } from 'node:crypto';

const iterations = 100000;

function toBase64Url(buf) {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function derive(password, salt, iter) {
  return new Promise((resolve, reject) => {
    pbkdf2(password, salt, iter, 32, 'sha256', (err, key) => (err ? reject(err) : resolve(key)));
  });
}

const password = process.argv[2];
if (!password) {
  console.error('用法：node scripts/hash-password.mjs 你的新密码');
  process.exit(1);
}
if (password.length < 6 || password.length > 72) {
  console.error('密码长度需为 6-72 位');
  process.exit(1);
}

const salt = randomBytes(16);
const hash = await derive(password, salt, iterations);
console.log(`pbkdf2$${iterations}$${toBase64Url(salt)}$${toBase64Url(hash)}`);
