import { neon } from '@neondatabase/serverless';

// Vercel Edge Function 运行时声明
// 注意：Edge 运行时不能用 bcryptjs（依赖 Node crypto），密码哈希统一用 WebCrypto PBKDF2
export const config = { runtime: 'edge' };

const PBKDF2_ITERATIONS = 100000;
const PBKDF2_HASH_LENGTH = 256;

const CATEGORIES = ['通知公告', '红头文件', '活动方案', '会议记录', '表彰公示'];
const TOKEN_TTL = 7 * 24 * 60 * 60 * 1000; // 7 天

const encoder = new TextEncoder();
const decoder = new TextDecoder();

let sqlClient = null;
function getSql() {
  if (!process.env.DATABASE_URL) {
    throw new HttpError(500, '服务端未配置 DATABASE_URL 环境变量');
  }
  if (!sqlClient) sqlClient = neon(process.env.DATABASE_URL);
  return sqlClient;
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  });
}

function fail(message, status = 400) {
  return json({ error: message }, status);
}

function requirePost(method) {
  if (method !== 'POST') throw new HttpError(405, '该接口仅支持 POST 请求');
}

async function readBody(req) {
  try {
    return (await req.json()) || {};
  } catch {
    return {};
  }
}

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function parseId(value) {
  const id = Number.parseInt(value, 10);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, '无效的 ID');
  return id;
}

/* ---------------- 登录令牌（HMAC 签名，无额外依赖） ---------------- */

function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(value) {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

/* ---------------- 密码哈希（WebCrypto PBKDF2-SHA256，Edge 可用） ---------------- */

async function deriveKeyBits(password, salt, iterations) {
  const material = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    material,
    PBKDF2_HASH_LENGTH
  );
  return new Uint8Array(bits);
}

// 存储格式：pbkdf2$100000$<saltBase64Url>$<hashBase64Url>
async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await deriveKeyBits(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${bytesToBase64Url(salt)}$${bytesToBase64Url(hash)}`;
}

async function verifyPassword(password, stored) {
  if (typeof stored !== 'string' || !stored.startsWith('pbkdf2$')) {
    // 旧版 bcrypt 哈希在 Edge 运行时无法校验，需要执行 sql/migrate-pbkdf2.sql 迁移
    return false;
  }
  const parts = stored.split('$');
  if (parts.length !== 4) return false;
  const iterations = Number.parseInt(parts[1], 10);
  if (!Number.isInteger(iterations) || iterations <= 0) return false;

  let salt;
  let expected;
  try {
    salt = base64UrlToBytes(parts[2]);
    expected = base64UrlToBytes(parts[3]);
  } catch {
    return false;
  }

  const actual = await deriveKeyBits(password, salt, iterations);
  if (actual.length !== expected.length) return false;

  // 恒定时间比较
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
  return diff === 0;
}

async function signingKey() {
  const secret = process.env.AUTH_SECRET || `csu-docs::${process.env.DATABASE_URL || ''}`;
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

async function signToken(admin) {
  const payload = {
    uid: admin.id,
    username: admin.username,
    exp: Date.now() + TOKEN_TTL,
  };
  const data = bytesToBase64Url(encoder.encode(JSON.stringify(payload)));
  const signature = await crypto.subtle.sign('HMAC', await signingKey(), encoder.encode(data));
  return `${data}.${bytesToBase64Url(new Uint8Array(signature))}`;
}

async function verifyToken(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  const [data, signature] = parts;
  try {
    const valid = await crypto.subtle.verify(
      'HMAC',
      await signingKey(),
      base64UrlToBytes(signature),
      encoder.encode(data)
    );
    if (!valid) return null;
    const payload = JSON.parse(decoder.decode(base64UrlToBytes(data)));
    if (!payload?.uid || !payload?.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

async function requireAdmin(req) {
  const header = req.headers.get('authorization') || '';
  const token = header.replace(/^Bearer\s+/i, '').trim();
  const admin = token ? await verifyToken(token) : null;
  if (!admin) throw new HttpError(401, '登录状态已失效，请重新登录');
  return admin;
}

/* ---------------- 数据校验 ---------------- */

function parseDocInput(body) {
  const title = text(body.title);
  const dept = text(body.dept);
  const category = text(body.category);
  const content = typeof body.content === 'string' ? body.content : '';
  const fileUrl = text(body.file_url);
  const filePath = text(body.file_path);
  const fileName = text(body.file_name).slice(0, 160);

  if (!title) throw new HttpError(400, '请填写文件标题');
  if (title.length > 200) throw new HttpError(400, '标题不能超过 200 个字符');
  if (!dept) throw new HttpError(400, '请填写发布部门');
  if (dept.length > 100) throw new HttpError(400, '发布部门不能超过 100 个字符');
  if (!CATEGORIES.includes(category)) throw new HttpError(400, '请选择有效的文件分类');

  // file_path 由服务端上传接口返回，只允许绝对路径且不能包含穿越片段
  if (filePath && (!filePath.startsWith('/') || filePath.includes('..') || filePath.length > 300)) {
    throw new HttpError(400, '文件路径不合法，请重新上传');
  }

  if (fileUrl) {
    let parsed;
    try {
      parsed = new URL(fileUrl);
    } catch {
      throw new HttpError(400, 'FileBrowser 文件直链格式不正确');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new HttpError(400, '文件直链仅支持 http/https 协议');
    }
  }

  return {
    title,
    dept,
    category,
    content,
    file_url: fileUrl || null,
    file_path: filePath || null,
    file_name: fileName || null,
    is_top: body.is_top === true,
  };
}

/* ---------------- 业务接口 ---------------- */

async function getHome() {
  const sql = getSql();
  const topDocs = await sql`
    SELECT id, title, dept, category, is_top, view_count, created_at, file_name, file_path, file_url
    FROM docs WHERE is_top = TRUE
    ORDER BY created_at DESC LIMIT 6
  `;
  const latestDocs = await sql`
    SELECT id, title, dept, category, is_top, view_count, created_at, file_name, file_path, file_url
    FROM docs
    ORDER BY created_at DESC LIMIT 8
  `;

  const statRows = await sql`
    SELECT COUNT(*)::int AS total, COALESCE(SUM(view_count), 0)::int AS views FROM docs
  `;
  const catRows = await sql`
    SELECT category, COUNT(*)::int AS count FROM docs GROUP BY category
  `;

  return json({
    topDocs,
    latestDocs,
    stats: {
      total: statRows[0]?.total ?? 0,
      views: statRows[0]?.views ?? 0,
      categories: catRows,
    },
  });
}

async function listDocs(url) {
  const sql = getSql();
  const category = text(url.searchParams.get('category'));
  const keyword = text(url.searchParams.get('keyword'));
  const sort = text(url.searchParams.get('sort')) || 'latest';

  const page = Math.max(1, Number.parseInt(url.searchParams.get('page'), 10) || 1);
  const pageSize = Math.min(50, Math.max(1, Number.parseInt(url.searchParams.get('pageSize'), 10) || 10));
  const offset = (page - 1) * pageSize;

  if (category && !CATEGORIES.includes(category)) {
    throw new HttpError(400, '无效的文件分类');
  }
  if (keyword && keyword.length > 60) {
    throw new HttpError(400, '搜索关键词过长');
  }

  const kw = keyword ? `%${keyword}%` : null;

  try {
    const cat = category || null;
    const list =
      sort === 'views'
        ? await sql`
            SELECT id, title, dept, category, is_top, view_count, created_at, file_name, file_path, file_url FROM docs
            WHERE (${cat}::text IS NULL OR category = ${cat})
              AND (${kw}::text IS NULL OR title ILIKE ${kw} OR dept ILIKE ${kw} OR category ILIKE ${kw})
            ORDER BY is_top DESC, view_count DESC, created_at DESC
            LIMIT ${pageSize} OFFSET ${offset}
          `
        : await sql`
            SELECT id, title, dept, category, is_top, view_count, created_at, file_name, file_path, file_url FROM docs
            WHERE (${cat}::text IS NULL OR category = ${cat})
              AND (${kw}::text IS NULL OR title ILIKE ${kw} OR dept ILIKE ${kw} OR category ILIKE ${kw})
            ORDER BY is_top DESC, created_at DESC
            LIMIT ${pageSize} OFFSET ${offset}
          `;

    const totalRows = await sql`
      SELECT COUNT(*)::int AS count FROM docs
      WHERE (${cat}::text IS NULL OR category = ${cat})
        AND (${kw}::text IS NULL OR title ILIKE ${kw} OR dept ILIKE ${kw} OR category ILIKE ${kw})
    `;

    return json({ list, total: totalRows[0]?.count ?? 0, page, pageSize });
  } catch (err) {
    // 兜底：参数化写法异常时（极少见），退回基础查询，保证列表不白屏
    console.error('[docs] fallback', err?.message);
    const list = category
      ? await sql`
          SELECT id, title, dept, category, is_top, view_count, created_at, file_name, file_path, file_url
          FROM docs WHERE category = ${category}
          ORDER BY is_top DESC, created_at DESC
          LIMIT ${pageSize} OFFSET ${offset}
        `
      : await sql`
          SELECT id, title, dept, category, is_top, view_count, created_at, file_name, file_path, file_url
          FROM docs
          ORDER BY is_top DESC, created_at DESC
          LIMIT ${pageSize} OFFSET ${offset}
        `;

    const totalRows = category
      ? await sql`SELECT COUNT(*)::int AS count FROM docs WHERE category = ${category}`
      : await sql`SELECT COUNT(*)::int AS count FROM docs`;

    return json({ list, total: totalRows[0]?.count ?? 0, page, pageSize });
  }
}

async function getDoc(url) {
  const sql = getSql();
  const id = parseId(url.searchParams.get('id'));
  const rows = await sql`SELECT * FROM docs WHERE id = ${id}`;
  if (!rows.length) throw new HttpError(404, '文件不存在或已被删除');
  const doc = rows[0];
  // 无外链的老数据补一个公开直链，首访略慢，之后直接命中
  if (!doc.file_url && doc.file_path) {
    const link = await ensureShareLink(doc);
    if (link) doc.file_url = link;
  }
  return json({ doc });
}

async function increaseView(req) {
  const sql = getSql();
  const body = await readBody(req);
  const id = parseId(body.id);
  const rows = await sql`
    UPDATE docs SET view_count = view_count + 1
    WHERE id = ${id}
    RETURNING view_count
  `;
  if (!rows.length) throw new HttpError(404, '文件不存在或已被删除');
  return json({ view_count: rows[0].view_count });
}

async function login(req) {
  const sql = getSql();
  const body = await readBody(req);
  const username = text(body.username);
  const password = typeof body.password === 'string' ? body.password : '';

  if (!username || !password) throw new HttpError(400, '请输入用户名和密码');

  const rows = await sql`SELECT * FROM admin_users WHERE username = ${username} LIMIT 1`;
  const admin = rows[0];
  if (!admin) throw new HttpError(401, '用户名或密码错误');

  const ok = await verifyPassword(password, admin.password_hash);
  if (!ok) throw new HttpError(401, '用户名或密码错误');

  return json({
    token: await signToken(admin),
    user: { id: admin.id, username: admin.username, real_name: admin.real_name },
  });
}

async function createDoc(req) {
  await requireAdmin(req);
  const sql = getSql();
  const input = parseDocInput(await readBody(req));

  const rows = await sql`
    INSERT INTO docs (title, dept, category, content, file_url, file_path, file_name, is_top)
    VALUES (${input.title}, ${input.dept}, ${input.category}, ${input.content}, ${input.file_url}, ${input.file_path}, ${input.file_name}, ${input.is_top})
    RETURNING *
  `;
  return json({ doc: rows[0] }, 201);
}

async function updateDoc(req) {
  await requireAdmin(req);
  const sql = getSql();
  const body = await readBody(req);
  const id = parseId(body.id);
  const input = parseDocInput(body);

  const rows = await sql`
    UPDATE docs SET
      title = ${input.title},
      dept = ${input.dept},
      category = ${input.category},
      content = ${input.content},
      file_url = ${input.file_url},
      file_path = ${input.file_path},
      file_name = ${input.file_name},
      is_top = ${input.is_top}
    WHERE id = ${id}
    RETURNING *
  `;
  if (!rows.length) throw new HttpError(404, '文件不存在或已被删除');
  return json({ doc: rows[0] });
}

async function deleteDoc(req) {
  await requireAdmin(req);
  const sql = getSql();
  const body = await readBody(req);
  const id = parseId(body.id);
  const rows = await sql`DELETE FROM docs WHERE id = ${id} RETURNING id`;
  if (!rows.length) throw new HttpError(404, '文件不存在或已被删除');
  return json({ ok: true });
}

async function listAdmins(req) {
  await requireAdmin(req);
  const sql = getSql();
  const users = await sql`
    SELECT id, username, real_name, created_at
    FROM admin_users ORDER BY id ASC
  `;
  return json({ users });
}

async function createAdmin(req) {
  await requireAdmin(req);
  const sql = getSql();
  const body = await readBody(req);

  const username = text(body.username);
  const password = typeof body.password === 'string' ? body.password : '';
  const realName = text(body.real_name);

  if (!/^[a-zA-Z0-9_]{3,30}$/.test(username)) {
    throw new HttpError(400, '用户名需为 3-30 位字母、数字或下划线');
  }
  if (password.length < 6 || password.length > 72) {
    throw new HttpError(400, '密码长度需为 6-72 位');
  }
  if (realName.length > 50) {
    throw new HttpError(400, '姓名不能超过 50 个字符');
  }

  const exists = await sql`SELECT id FROM admin_users WHERE username = ${username} LIMIT 1`;
  if (exists.length) throw new HttpError(409, '该用户名已存在');

  const passwordHash = await hashPassword(password);
  const rows = await sql`
    INSERT INTO admin_users (username, password_hash, real_name)
    VALUES (${username}, ${passwordHash}, ${realName || username})
    RETURNING id, username, real_name, created_at
  `;
  return json({ user: rows[0] }, 201);
}

async function deleteAdmin(req) {
  const current = await requireAdmin(req);
  const sql = getSql();
  const body = await readBody(req);
  const id = parseId(body.id);

  if (id === current.uid) throw new HttpError(400, '不能删除当前登录的账号');

  const totalRows = await sql`SELECT COUNT(*)::int AS count FROM admin_users`;
  if ((totalRows[0]?.count ?? 0) <= 1) {
    throw new HttpError(400, '至少需要保留一个管理员账号');
  }

  const rows = await sql`DELETE FROM admin_users WHERE id = ${id} RETURNING id`;
  if (!rows.length) throw new HttpError(404, '管理员不存在');
  return json({ ok: true });
}

/* ---------------- FileBrowser：上传 / 鉴权 / 流式读取 ---------------- */

// Vercel 函数的请求体上限约 4MB，超过的文件请走 FileBrowser 网页上传后填直链
const FB_MAX_BYTES = 4 * 1024 * 1024;
const ALLOWED_EXT = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'];

function fbConfig() {
  const base = text(process.env.FB_URL).replace(/\/+$/, '');
  const user = text(process.env.FB_USER);
  const pass = process.env.FB_PASS || '';
  if (!base || !user || !pass) {
    throw new HttpError(500, '服务端未配置 FileBrowser（FB_URL / FB_USER / FB_PASS）');
  }
  if (!/^https?:\/\//i.test(base)) throw new HttpError(500, 'FB_URL 必须以 http:// 或 https:// 开头');

  let dir = text(process.env.FB_DIR) || '/docs';
  if (!dir.startsWith('/')) dir = `/${dir}`;
  dir = dir.replace(/\/+$/, '');

  return { base, user, pass, dir };
}

// 目录/文件名逐段编码，避免中文与空格导致路径错误
function encodePath(rawPath) {
  return rawPath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function splitExt(name) {
  const match = /^(.+)\.([a-zA-Z0-9]+)$/.exec(name || '');
  return match ? { base: match[1], ext: match[2].toLowerCase() } : { base: name || 'file', ext: '' };
}

let fbToken = null;
let fbTokenAt = 0;

async function fbAuth(force = false) {
  const { base, user, pass } = fbConfig();
  if (!force && fbToken && Date.now() - fbTokenAt < 30 * 60 * 1000) return fbToken;

  let res;
  try {
    res = await fetch(`${base}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: user, password: pass }),
    });
  } catch {
    throw new HttpError(502, '无法连接到 FileBrowser，请检查 FB_URL 是否可从公网访问');
  }
  if (!res.ok) {
    if (res.status === 404) {
      throw new HttpError(
        502,
        'FileBrowser 登录地址 404：FB_URL 需要填到 baseURL 一级，例如 https://你的域名/files（不要只填域名，也不要带结尾斜杠）'
      );
    }
    if (res.status === 403) {
      throw new HttpError(502, 'FileBrowser 拒绝登录（HTTP 403），请确认该账号允许密码登录（未被限制来源 IP）');
    }
    throw new HttpError(502, `FileBrowser 登录失败（HTTP ${res.status}），请核对 FB_USER / FB_PASS`);
  }

  const raw = (await res.text()).trim();
  let token = raw;
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw);
      token = parsed.token || parsed.accessToken || parsed.jwt || '';
    } catch {
      token = '';
    }
  }
  token = token.replace(/^"|"$/g, '');
  if (!token) throw new HttpError(502, 'FileBrowser 登录返回内容异常，请检查账号密码');

  fbToken = token;
  fbTokenAt = Date.now();
  return token;
}

// 已确认存在的目录（同一函数实例内缓存，避免每次上传都多一次 FileBrowser 往返）
const fbDirReady = new Set();

// FileBrowser 里确保上传目录存在（POST 以 / 结尾即创建目录）
async function fbEnsureDir(dir, token) {
  if (fbDirReady.has(dir)) return;
  try {
    const res = await fetch(`${fbConfig().base}/api/resources${encodePath(dir)}/?override=true`, {
      method: 'POST',
      headers: { 'X-Auth': token },
    });
    // 目录已存在会返回 409，属正常情况
    if (res.ok || res.status === 409) {
      fbDirReady.add(dir);
      return;
    }
    throw new HttpError(502, `FileBrowser 创建目录失败（HTTP ${res.status}）`);
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(502, '无法连接到 FileBrowser');
  }
}

// 生成规范化的目标文件名，前端可用同一规则预先算出，便于超时后核对
function buildFileName(original, hint) {
  const { base: stem, ext } = splitExt(original);
  if (hint && typeof hint === 'string') {
    const clean = hint.trim();
    if (/^[^\\/:*?"<>]{3,140}\.[a-zA-Z0-9]{1,5}$/.test(clean) && clean.toLowerCase().endsWith(`.${ext}`)) {
      return clean;
    }
  }
  const safeStem = stem.replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 60) || 'file';
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${stamp}-${safeStem}-${suffix}.${ext}`;
}

// 核对某个文件在 FileBrowser 里是否已经存在（上传超时后由前端调用）
async function fbCheckFile(req) {
  await requireAdmin(req);
  const url = new URL(req.url);
  const dir = fbConfig().dir;

  let target = (url.searchParams.get('path') || '').split('?')[0].trim();
  const name = (url.searchParams.get('name') || '').trim();
  if (!target && name) target = `${dir}/${name.split('/').pop()}`;
  if (!target.startsWith(`${dir}/`) || target.includes('..')) {
    throw new HttpError(400, '路径不合法');
  }
  target = target.replace(/\/{2,}/g, '/');

  const { base } = fbConfig();
  let token = await fbAuth();
  let res = await fetch(`${base}/api/resources${encodePath(target)}`, { headers: { 'X-Auth': token } });
  if (res.status === 401 || res.status === 403) {
    token = await fbAuth(true);
    res = await fetch(`${base}/api/resources${encodePath(target)}`, { headers: { 'X-Auth': token } });
  }
  if (res.status === 404) return json({ exists: false, file_path: target });
  if (!res.ok) throw new HttpError(502, `FileBrowser 核对失败（HTTP ${res.status}）`);

  let info = {};
  try {
    info = await res.json();
  } catch {
    info = {};
  }
  if (info.isDir) return json({ exists: false, file_path: target });
  return json({
    exists: true,
    file_path: target,
    size: info.size || 0,
    modified: info.modified || '',
  });
}

// 超时保护：FileBrowser 经内网穿透，链路慢或掉线时不能让详情页一直等
function withTimeout(promise, ms) {
  const guarded = Promise.resolve(promise).catch(() => '');
  return Promise.race([
    guarded,
    new Promise((resolve) => {
      setTimeout(() => resolve(''), ms);
    }),
  ]);
}

// 为 FileBrowser 里的文件建一条公开下载直链，返回可被浏览器直接打开的 URL
async function createShareLink(filePath) {
  if (!filePath) return '';
  const { base } = fbConfig();

  const post = (token) =>
    fetch(`${base}/api/share${encodePath(filePath)}`, {
      method: 'POST',
      headers: { 'X-Auth': token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ expires: '', unit: 'hours' }),
    });

  let token = await fbAuth();
  let res = await post(token);
  if (res.status === 401 || res.status === 403) {
    token = await fbAuth(true);
    res = await post(token);
  }
  if (!res.ok) return '';

  let hash = '';
  try {
    const data = await res.json();
    hash = data.hash || (data.link && data.link.hash) || '';
  } catch {
    hash = '';
  }
  if (!hash) return '';
  return `${base}/api/public/dl/${hash}?inline=true`;
}

// 分享链接建失败后冷却 5 分钟，避免 FileBrowser 掉线时每次打开文档都白等
let shareLinkDownUntil = 0;

// 老数据没有 file_url 时补建直链并回写数据库；任何失败都不影响文档本身能打开
async function ensureShareLink(doc) {
  if (!doc || !doc.file_path) return '';
  if (Date.now() < shareLinkDownUntil) return '';

  const link = await withTimeout(createShareLink(doc.file_path), 4000);
  if (!link) {
    shareLinkDownUntil = Date.now() + 5 * 60 * 1000;
    return '';
  }

  try {
    const sql = getSql();
    await sql`UPDATE docs SET file_url = ${link} WHERE id = ${doc.id}`;
  } catch {
    // 回写失败不影响本次访问
  }
  return link;
}

async function uploadToFileBrowser(req) {
  await requireAdmin(req);
  const { base, dir } = fbConfig();

  let form;
  try {
    form = await req.formData();
  } catch {
    throw new HttpError(400, '上传数据解析失败，请重试；大于 4MB 的文件请直接在 FileBrowser 上传后填直链');
  }

  const file = form.get('file');
  if (!file || typeof file === 'string') throw new HttpError(400, '请选择要上传的文件');
  if (file.size <= 0) throw new HttpError(400, '文件内容为空');
  if (file.size > FB_MAX_BYTES) {
    throw new HttpError(413, '文件超过 4MB，请改在 FileBrowser 网页上传后把直链粘贴到「外部直链」');
  }

  const original = file.name || 'file';
  const { base: stem, ext } = splitExt(original);
  if (!ext || !ALLOWED_EXT.includes(ext)) {
    throw new HttpError(400, `仅支持 ${ALLOWED_EXT.join(' / ')} 格式`);
  }

  const safeStem = stem.replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 60) || 'file';
  const fileName = buildFileName(original, form.get('file_name'));
  const filePath = `${dir}/${fileName}`;

  // 一次读入内存，便于鉴权失效时重试同一个请求体
  const bytes = await file.arrayBuffer();

  let token = await fbAuth();
  await fbEnsureDir(dir, token);

  let res;
  try {
    res = await fetch(`${base}/api/resources${encodePath(filePath)}?override=true`, {
      method: 'POST',
      headers: { 'X-Auth': token, 'Content-Type': 'application/octet-stream' },
      body: bytes,
    });
  } catch {
    throw new HttpError(502, '上传中断：FileBrowser 无响应或连接被重置');
  }

  if (res.status === 401 || res.status === 403) {
    token = await fbAuth(true);
    res = await fetch(`${base}/api/resources${encodePath(filePath)}?override=true`, {
      method: 'POST',
      headers: { 'X-Auth': token, 'Content-Type': 'application/octet-stream' },
      body: bytes,
    });
  }

  if (!res.ok) {
    throw new HttpError(502, `上传到 FileBrowser 失败（HTTP ${res.status}）`);
  }

  // 顺手建一条公开分享直链，预览时由访客浏览器直连，不走 Vercel 代理
  const fileUrl = await withTimeout(createShareLink(filePath), 6000);

  return json(
    {
      file_path: filePath,
      file_url: fileUrl || '',
      file_name: `${safeStem}.${ext}`,
      size: file.size,
    },
    201
  );
}

/**
 * 文件读取：优先用 FileBrowser 里上传的文件（file_path，服务端带鉴权转发），
 * 兼容旧数据中的外部直链（file_url）。仅按文档 id 取库中登记的文件，不接收任意 URL。
 */
async function streamDocFile(url, { attachment = false } = {}) {
  const sql = getSql();
  const id = parseId(url.searchParams.get('id'));
  const rows = await sql`SELECT file_path, file_url, file_name FROM docs WHERE id = ${id}`;
  const doc = rows[0];
  if (!doc) throw new HttpError(404, '文件不存在或已被删除');

  const fbPath = doc.file_path;
  const fileUrl = doc.file_url;
  if (!fbPath && !fileUrl) throw new HttpError(404, '该文件未配置附件');

  let upstream;

  if (fbPath) {
    const { base } = fbConfig();
    const target = `${base}/api/raw${encodePath(fbPath)}`;
    let token = await fbAuth();
    upstream = await fetch(target, { headers: { 'X-Auth': token }, redirect: 'follow' });
    if (upstream.status === 401 || upstream.status === 403) {
      token = await fbAuth(true);
      upstream = await fetch(target, { headers: { 'X-Auth': token }, redirect: 'follow' });
    }
  } else {
    let target;
    try {
      target = new URL(fileUrl);
    } catch {
      throw new HttpError(400, '文件直链格式不正确');
    }
    if (target.protocol !== 'http:' && target.protocol !== 'https:') {
      throw new HttpError(400, '文件直链仅支持 http/https 协议');
    }
    try {
      upstream = await fetch(target.toString(), {
        headers: { Accept: 'application/pdf,application/octet-stream,*/*' },
        redirect: 'follow',
      });
    } catch {
      throw new HttpError(502, '无法连接到文件服务');
    }
  }

  if (!upstream.ok || !upstream.body) {
    throw new HttpError(502, `文件获取失败（HTTP ${upstream.status}）`);
  }

  const displayName = doc.file_name || (fbPath ? fbPath.split('/').pop() : '文件');
  const encodedName = encodeURIComponent(displayName);

  return new Response(upstream.body, {
    status: 200,
    headers: {
      'Content-Type': upstream.headers.get('content-type') || 'application/octet-stream',
      'Content-Disposition': `${attachment ? 'attachment' : 'inline'}; filename*=UTF-8''${encodedName}`,
      'Cache-Control': 'private, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

/* ---------------- 站点品牌设置（会徽 / 浏览器标签图标） ---------------- */

// 存 data URL 到 Neon，再由 /api/db?action=asset 以长缓存图片形式输出：
// 好处是不依赖 FileBrowser（它时通时断），换图后立刻生效，无需重新部署前端。
const ASSET_KEYS = ['logo', 'favicon'];
const ASSET_MAX_CHARS = 3.2 * 1024 * 1024; // 约 2.4MB 原图
const ASSET_MIME = /^data:(image\/(?:png|jpeg|jpg|webp|gif|svg\+xml|vnd\.microsoft\.icon|x-icon));base64,([A-Za-z0-9+/=]+)$/;

let settingsReady = false;

async function ensureSettingsTable(sql) {
  if (settingsReady) return;
  await sql`CREATE TABLE IF NOT EXISTS site_settings (
    key        TEXT PRIMARY KEY,
    value      TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`;
  settingsReady = true;
}

async function getSettings() {
  const sql = getSql();
  await ensureSettingsTable(sql);
  const rows = await sql`SELECT key, updated_at FROM site_settings WHERE key IN ('logo', 'favicon')`;
  const stamps = {};
  rows.forEach((row) => {
    stamps[row.key] = new Date(row.updated_at).getTime() || 0;
  });
  const url = (key) => (stamps[key] ? `/api/db?action=asset&key=${key}&v=${stamps[key]}` : '');
  return json(
    { logo_url: url('logo'), favicon_url: url('favicon') },
    200,
    { 'Cache-Control': 'no-store' }
  );
}

async function getAsset(url) {
  const key = text(url.searchParams.get('key'));
  if (!ASSET_KEYS.includes(key)) throw new HttpError(400, '不支持的资源');
  const sql = getSql();
  await ensureSettingsTable(sql);
  const rows = await sql`SELECT value FROM site_settings WHERE key = ${key}`;
  const value = rows[0] ? rows[0].value : '';
  const match = ASSET_MIME.exec(value);
  if (!match) throw new HttpError(404, '尚未上传自定义图标');

  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);

  return new Response(bytes, {
    status: 200,
    headers: {
      'Content-Type': match[1],
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

async function saveSetting(req) {
  await requireAdmin(req);
  const body = await readBody(req);
  const key = text(body.key);
  if (!ASSET_KEYS.includes(key)) throw new HttpError(400, '不支持的设置项');
  const value = typeof body.value === 'string' ? body.value.trim() : '';
  if (!ASSET_MIME.test(value)) {
    throw new HttpError(400, '图片格式不支持，请上传 PNG / JPG / WEBP / SVG 格式');
  }
  if (value.length > ASSET_MAX_CHARS) throw new HttpError(413, '图片过大，请上传 2MB 以内的图标');

  const sql = getSql();
  await ensureSettingsTable(sql);
  await sql`INSERT INTO site_settings (key, value, updated_at)
            VALUES (${key}, ${value}, NOW())
            ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`;

  return json({ ok: true, url: `/api/db?action=asset&key=${key}&v=${Date.now()}` });
}

async function resetSetting(req) {
  await requireAdmin(req);
  const body = await readBody(req);
  const key = text(body.key);
  if (!ASSET_KEYS.includes(key)) throw new HttpError(400, '不支持的设置项');
  const sql = getSql();
  await ensureSettingsTable(sql);
  await sql`DELETE FROM site_settings WHERE key = ${key}`;
  return json({ ok: true });
}

/* ---------------- 入口 ---------------- */

export default async function handler(req) {
  const url = new URL(req.url);
  const action = url.searchParams.get('action') || '';
  const method = (req.method || 'GET').toUpperCase();

  try {
    switch (action) {
      case 'home':
        return await getHome();
      case 'docs':
        return await listDocs(url);
      case 'doc':
        return await getDoc(url);
      case 'pdf':
        return await streamDocFile(url, { attachment: false });
      case 'download':
        return await streamDocFile(url, { attachment: true });

      case 'upload':
        requirePost(method);
        return await uploadToFileBrowser(req);
      case 'fbcheck':
        return await fbCheckFile(req);
      case 'login':
        requirePost(method);
        return await login(req);
      case 'view':
        requirePost(method);
        return await increaseView(req);
      case 'create':
        requirePost(method);
        return await createDoc(req);
      case 'update':
        requirePost(method);
        return await updateDoc(req);
      case 'delete':
        requirePost(method);
        return await deleteDoc(req);

      case 'settings':
        return await getSettings();
      case 'asset':
        return await getAsset(url);
      case 'setting-save':
        requirePost(method);
        return await saveSetting(req);
      case 'setting-reset':
        requirePost(method);
        return await resetSetting(req);

      case 'admins':
        return await listAdmins(req);
      case 'admin-create':
        requirePost(method);
        return await createAdmin(req);
      case 'admin-delete':
        requirePost(method);
        return await deleteAdmin(req);

      default:
        return fail('未知接口，请检查 action 参数', 404);
    }
  } catch (err) {
    if (err instanceof HttpError) return fail(err.message, err.status);
    console.error('[api/db]', err);
    return fail('服务器内部错误，请稍后重试', 500);
  }
}
