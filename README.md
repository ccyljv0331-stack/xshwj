# 长沙新华学生会 · 文件发布公示平台

面向校内使用的学生会文件发布与公示网站：首页置顶与最新文件、分类筛选、文件详情与阅读统计、PDF 在线预览（网页画布水印）、多管理员账号与文件增删改。

## 技术栈

- 前端：Vue 3 + Vite + Vue Router + Element Plus
- 后端：Vercel Edge Function（`api/db.js`）
- 数据库：Neon PostgreSQL（`@neondatabase/serverless`）
- 文件存储：FileBrowser（后台填写 PDF 公开直链）
- 密码：WebCrypto PBKDF2-SHA256 哈希存储（Edge 运行时可用，不依赖 bcryptjs）
- PDF 预览：pdfjs-dist（前端渲染，水印仅叠加在画布上）

## 目录结构

```
.
├── api/
│   └── db.js                 # 唯一后端入口：登录、文件 CRUD、管理员、PDF 代理
├── sql/
│   └── schema.sql            # Neon 建表 + 初始管理员
├── src/
│   ├── api/index.js          # 前端请求封装
│   ├── components/           # DocCard、CategoryTag
│   ├── router/index.js       # 路由与登录守卫
│   ├── styles/main.css       # 全局样式（校园政务风、响应式）
│   ├── utils/                # 登录态、格式化
│   ├── views/
│   │   ├── Home.vue          # 首页
│   │   ├── DocList.vue       # 全部文件
│   │   ├── DocDetail.vue     # 文件详情
│   │   ├── PdfPreview.vue    # PDF 在线预览（含水印）
│   │   ├── Login.vue         # 管理员登录
│   │   └── admin/            # 后台布局、文件管理、发布/编辑、账号管理
│   ├── App.vue
│   └── main.js
├── .env.example
├── index.html
├── package.json
├── vercel.json
└── vite.config.js            # 本地开发时直接运行 api/db.js
```

## 一、准备工作

1. Node.js ≥ 18。
2. 一个 [Neon](https://neon.tech) 项目（免费版即可）。
3. 一个可公网访问的 [FileBrowser](https://filebrowser.org/)（用于存放 PDF）。

## 二、初始化数据库（Neon）

1. 打开 Neon 控制台 → 你的项目 → **SQL Editor**。
2. 粘贴并执行 [sql/schema.sql](sql/schema.sql) 的全部内容。
3. 执行后会自动创建 `docs`、`admin_users` 两张表，并写入初始管理员：

   | 用户名 | 密码 |
   | --- | --- |
   | admin | suadmin123 |

4. 在 **Dashboard → Connection Details** 复制连接串（建议使用带 `-pooler` 的地址），形如：

   ```
   postgresql://user:password@ep-xxxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
   ```

## 三、本地运行

```bash
# 1. 安装依赖
npm install

# 2. 配置环境变量
cp .env.example .env
# 编辑 .env，把 DATABASE_URL 换成上一步的 Neon 连接串

# 3. 启动（前端 + 接口一起）
npm run dev
```

打开 http://localhost:5173 。

说明：`vite.config.js` 内置了一个开发中间件，会把 `/api/*` 请求直接交给 `api/db.js` 执行，因此本地 `npm run dev` 即可完整联调，无需额外启动后端。

也可以使用 Vercel CLI 完整模拟线上环境：

```bash
npm i -g vercel
vercel dev
```

## 四、部署到 Vercel

### 方式 A：Git 仓库（推荐）

1. 将项目推送到 GitHub / GitLab / Gitee。
2. Vercel 控制台 → **Add New → Project** → 导入该仓库。
3. 框架会自动识别为 **Vite**（构建命令 `npm run build`，输出目录 `dist`）。
4. 在 **Environment Variables** 添加：
   - `DATABASE_URL` = Neon 连接串（Production / Preview / Development 都建议勾选）
5. 点击 **Deploy**。

### 方式 B：Vercel CLI

```bash
npm i -g vercel
vercel          # 首次会引导关联项目
# 在 Vercel 项目 Settings → Environment Variables 添加 DATABASE_URL
vercel --prod
```

`api/db.js` 已通过 `export const config = { runtime: 'edge' }` 声明为 Edge Function；`vercel.json` 只对前端路由做 SPA 回退，不会影响 `/api/*`。

部署完成后访问 `https://你的域名/admin/login`，使用 `admin / suadmin123` 登录。

## 四·五、站点会徽与标签页图标（后台自助更换）

后台左侧导航「站点设置」可以直接上传：

- **站点会徽**：顶栏左侧、登录页左上角（建议 512×512 以上方形图）
- **浏览器标签页图标**：浏览器标签、收藏夹、手机桌面（建议 192×192 以上正方形）

保存后立即全站生效，**不需要改代码、不需要重新部署**。图片以 data URL 存在 Neon 的 `site_settings` 表里（首次访问自动建表），
经 `/api/db?action=asset&key=logo` 以长缓存图片输出，不依赖 FileBrowser，因此 FileBrowser 掉线时会徽也能正常显示。
`public/logo.png` 与 `public/icon-*.png` 只是「默认值」，点「恢复默认」即回到它们。

更换标签页图标后浏览器可能仍显示旧图标，按 `Ctrl+Shift+R` 强制刷新或用无痕窗口打开即可。

## 五、FileBrowser 配置（后台上传文件）

后台「发布文件」页可以直接选择 PDF / Word / Excel / PPT 上传，文件自动写入 FileBrowser，无需手动复制链接。

1. 在 Vercel 环境变量里配置三项：
   | Key | 值 |
   | --- | --- |
   | `FB_URL` | FileBrowser 公网地址，如 `https://fb.example.com`（结尾不要带 `/`） |
   | `FB_USER` | 对该目录有「创建 + 修改」权限的账号 |
   | `FB_PASS` | 上面对应账号的密码 |
   | `FB_DIR` | 可选，上传目录，默认 `/docs`（不存在会自动创建） |
2. 文件读写全部由服务端带鉴权转发（`X-Auth`），因此 **FileBrowser 不需要开 CORS、也不需要做公开分享**，原始文件不会被匿名访问。
3. 单个文件上限 **4MB**（Vercel 函数请求体限制）。超过 4MB 的文件仍走老办法：在 FileBrowser 网页上传 → 复制公开直链 → 填到「外部直链」。
4. 附件读取：`/api/db?action=pdf&id=` 在线预览、`/api/db?action=download&id=` 下载，都是服务端代理，与文件在 FileBrowser 的实际位置无关。
5. Word / Excel / PPT 无原生预览，详情页提供「Office 在线预览」（走 `view.officeapps.live.com`，需要附件地址公网可访问，即本站代理地址）。

## 六、接口说明（统一 `/api/db.js`）

| 方法 | 地址 | 说明 | 权限 |
| --- | --- | --- | --- |
| GET | `/api/db?action=home` | 首页置顶 + 最新文件 | 公开 |
| GET | `/api/db?action=docs&category=&page=&pageSize=` | 文件列表/分类筛选/分页 | 公开 |
| GET | `/api/db?action=doc&id=` | 文件详情 | 公开 |
| GET | `/api/db?action=pdf&id=` | 附件在线预览转发（pdf.js 用） | 公开 |
| GET | `/api/db?action=download&id=` | 附件下载（附件名取自 file_name） | 公开 |
| POST | `/api/db?action=upload` | 上传文件到 FileBrowser，返回 `file_path` | 管理员 |
| POST | `/api/db?action=view` | 阅读量 +1 | 公开 |
| POST | `/api/db?action=login` | 管理员登录，返回令牌 | 公开 |
| POST | `/api/db?action=create` | 新增文件 | 管理员 |
| POST | `/api/db?action=update` | 编辑文件 | 管理员 |
| POST | `/api/db?action=delete` | 删除文件 | 管理员 |
| GET | `/api/db?action=admins` | 管理员列表 | 管理员 |
| POST | `/api/db?action=admin-create` | 新增管理员 | 管理员 |
| POST | `/api/db?action=admin-delete` | 删除管理员 | 管理员 |
| GET | `/api/db?action=settings` | 读取站点会徽 / 标签页图标地址 | 公开 |
| GET | `/api/db?action=asset&key=logo` | 输出会徽图片字节（长缓存） | 公开 |
| POST | `/api/db?action=setting-save` | 保存会徽 / 标签页图标 | 管理员 |
| POST | `/api/db?action=setting-reset` | 恢复默认图标 | 管理员 |

管理员接口需在请求头携带 `Authorization: Bearer <token>`，前端已自动处理。

## 七、数据表

**docs**

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | SERIAL | 主键 |
| title | TEXT | 标题 |
| dept | TEXT | 发布部门 |
| category | TEXT | 分类 |
| content | TEXT | 正文 |
| file_url | TEXT | 外部直链（兼容旧数据，可空） |
| file_path | TEXT | FileBrowser 内文件路径（后台上传后自动写入） |
| file_name | TEXT | 原始文件名（展示与下载名） |
| is_top | BOOLEAN | 是否置顶 |
| view_count | INTEGER | 阅读量 |
| created_at | TIMESTAMPTZ | 发布时间 |

**admin_users**

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | SERIAL | 主键 |
| username | TEXT | 用户名（唯一） |
| password_hash | TEXT | PBKDF2 哈希（`pbkdf2$100000$salt$hash`） |
| real_name | TEXT | 姓名/备注 |
| created_at | TIMESTAMPTZ | 创建时间 |

## 八、安全与维护

- 登录状态按需求保存在浏览器 `localStorage`，适合校内小范围使用；令牌由服务端 HMAC 签名，有效期 7 天。
- 正式使用前请修改初始密码。生成新哈希：

  ```bash
  node scripts/hash-password.mjs 新密码
  ```

  然后在 Neon SQL Editor 执行：

  ```sql
  UPDATE admin_users SET password_hash = '上一步输出的哈希' WHERE username = 'admin';
  ```

- 可选环境变量 `AUTH_SECRET`：用于令牌签名。不配置时自动由 `DATABASE_URL` 派生；配置后安全性更高（修改该值会使所有已登录用户重新登录）。
- 删除文件不可恢复；页面已有二次确认。
- 当前登录账号不可删除，且系统至少保留一个管理员。

## 九、常见问题

1. **登录提示「用户名或密码错误」**：确认已执行 `sql/schema.sql`，且库里的 `password_hash` 以 `pbkdf2$` 开头（`$2b$` 表示旧 bcrypt，需跑 `sql/migrate-pbkdf2.sql`）。
2. **PDF/Word 预览失败**：确认 `FB_URL / FB_USER / FB_PASS` 已配置且能从公网访问；后台「上传」返回的 `file_path` 应形如 `/docs/2026...-文件名.pdf`。
3. **上传报「文件超过 4MB」**：Vercel 函数请求体上限所致，改用 FileBrowser 网页上传 + 「外部直链」。
4. **上传报「FileBrowser 登录失败（HTTP 401）」**：`FB_USER / FB_PASS` 不对，或该账号没有目标目录的创建权限。
5. **数据库缺字段报错**：已上线后新增附件功能时，需执行 `sql/migrate-file-path.sql`。
6. **刷新子页面 404**：确认项目根目录的 `vercel.json` 已随代码部署（已配置 `/docs`、`/preview`、`/admin` 的 SPA 回退）。
7. **部署后接口 500**：在 Vercel 项目 Settings → Environment Variables 检查 `DATABASE_URL` 与 `FB_*`，修改环境变量后需重新部署。
