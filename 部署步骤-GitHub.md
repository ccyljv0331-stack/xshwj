# 部署步骤（GitHub → Vercel）

> 本包已剔除 `node_modules` 和 `dist`，解压后约 28 个文件、268KB。

## 0. 解压后先装依赖

```bash
cd student-union-docs
npm install
```

## 1. Neon 建库

1. https://neon.tech → New Project（Region 选 Singapore）
2. SQL Editor 粘贴执行 `sql/schema.sql`
3. 初始管理员：`admin / suadmin123`
4. Connection Details 复制 **带 -pooler** 的连接串

## 2. 本地自测（可选但强烈建议）

```bash
cp .env.example .env      # Windows: copy .env.example .env
# 编辑 .env 填入 DATABASE_URL
npm run dev
```

打开 http://localhost:5173 ，能出文件列表 = 数据库通了。

## 3. 推到 GitHub

```bash
git init
git add .
git commit -m "init: 学生会文件公示平台"
git branch -M main
git remote add origin https://github.com/你的用户名/student-union-docs.git
git push -u origin main
```

密码框要填 **Personal Access Token**（Settings → Developer settings → Tokens (classic) → 勾 `repo`），不是账号密码。

`.gitignore` 已排除 `node_modules`、`dist`、`.env`、`.vercel`，不会误传。

## 4. Vercel 导入

1. https://vercel.com → Add New → Project
2. 私有仓库需先 Configure GitHub App 并授权该仓库
3. Framework 自动识别 Vite：Build `npm run build`，Output `dist`
4. Environment Variables 添加以下变量（Production / Preview / Development 全勾）：

   | Key | 值 |
   | --- | --- |
   | `DATABASE_URL` | Neon 连接串（带 `-pooler`，结尾只留 `?sslmode=require`，删掉 `&channel_binding=require`） |
   | `FB_URL` | FileBrowser 公网地址，如 `https://fb.example.com`（不带结尾 `/`） |
   | `FB_USER` | FileBrowser 上传账号 |
   | `FB_PASS` | 该账号密码 |
   | `FB_DIR` | 可选，默认 `/docs` |

5. Deploy
6. 若库里已有 `docs` 表（老版本部署过），在 Neon SQL Editor 执行 `sql/migrate-file-path.sql` 补 `file_path` / `file_name` 字段

## 5. 验收

- 首页有文件列表
- `/admin/login` 用 `admin / suadmin123` 登录
- 刷新 `/docs/1` 不 404
- 后台发布一条测试文件能显示

## 6. 改初始密码

```bash
node scripts/hash-password.mjs 新密码
```

```sql
UPDATE admin_users SET password_hash = '上一步哈希' WHERE username = 'admin';
```

## 7. 后续更新

```bash
git add .
git commit -m "更新说明"
git push
```

Vercel 自动重新部署；改环境变量需手动 Redeploy。

## 排错

| 现象 | 处理 |
| --- | --- |
| 提示未配置 DATABASE_URL | Vercel 加变量后必须 Redeploy |
| Edge 报 TLS / fetch failed | 连接串必须用 `-pooler` 地址 |
| 登录提示账号密码错误 | 确认 schema.sql 已执行、连接串指向同一库 |
| 私有仓库在 Vercel 列表看不到 | Configure GitHub App 授权该仓库 |
| 推完不自动部署 | Settings → Git → Production Branch 设为 `main` |
| PDF 预览转圈 | FileBrowser 直链需能在无痕窗口直接打开 |
