import { getToken, clearAuth } from '../utils/auth';

// 与后端 buildFileName 保持同一规则，便于上传超时后按文件名核对
function buildUploadName(original) {
  const match = /^(.+)\.([a-zA-Z0-9]+)$/.exec(original || '');
  const stem = match ? match[1] : original || 'file';
  const ext = match ? match[2].toLowerCase() : '';
  const safeStem = stem.replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 60) || 'file';
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(
    d.getMinutes()
  )}${pad(d.getSeconds())}`;
  const suffix = Math.random().toString(36).slice(2, 6);
  return ext ? `${stamp}-${safeStem}-${suffix}.${ext}` : `${stamp}-${safeStem}-${suffix}`;
}

// 请求被网关掐断后，核对文件是否其实已经落到 FileBrowser
async function verifyUploaded(fileName, retries = 3) {
  const token = getToken();
  for (let i = 0; i < retries; i += 1) {
    try {
      const url = new URL('/api/db', window.location.origin);
      url.searchParams.set('action', 'fbcheck');
      url.searchParams.set('name', fileName);
      const headers = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(url, { headers });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.exists) {
        return {
          file_path: data.file_path,
          file_name: fileName.replace(/^\d{14}-/, '').replace(/-[a-z0-9]{4}(\.[^.]+)$/i, '$1'),
          size: data.size,
          recovered: true,
        };
      }
      if (res.ok && !data.exists) {
        // 首次没查到可能还在写盘，稍等再试
        await new Promise((r) => setTimeout(r, 1200));
      }
    } catch {
      await new Promise((r) => setTimeout(r, 800));
    }
  }
  return null;
}

async function request(action, { method = 'GET', params = {}, body } = {}) {
  const url = new URL('/api/db', window.location.origin);
  url.searchParams.set('action', action);

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, value);
    }
  }

  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error('网络连接失败，请检查网络后重试');
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    if (response.status === 401) clearAuth();
    const error = new Error(data.error || `请求失败（${response.status}）`);
    error.status = response.status;
    throw error;
  }

  return data;
}

export const api = {
  getHome: () => request('home'),
  listDocs: (params) => request('docs', { params }),
  getDoc: (id) => request('doc', { params: { id } }),
  increaseView: (id) => request('view', { method: 'POST', body: { id } }),

  // 上传文件到 FileBrowser（multipart，走服务端代理）
  // 说明：FileBrowser 经内网穿透对外，链路慢时 Vercel 会在 Edge 函数返回前就回 504，
  // 但此时文件往往已经落地。因此前端预先算好目标文件名，超时后主动核对，避免"传成功了却报失败"。
  uploadFile: async (file) => {
    const token = getToken();
    const fileName = buildUploadName(file.name || 'file');

    const send = async (extraParams = {}) => {
      const url = new URL('/api/db', window.location.origin);
      url.searchParams.set('action', 'upload');
      Object.entries(extraParams).forEach(([k, v]) => url.searchParams.set(k, v));

      const formData = new FormData();
      formData.append('file', file);
      formData.append('file_name', fileName);

      const headers = {};
      if (token) headers.Authorization = `Bearer ${token}`;

      const response = await fetch(url, { method: 'POST', headers, body: formData });
      const data = await response.json().catch(() => ({}));
      return { response, data };
    };

    try {
      const { response, data } = await send();
      if (response.ok) return data;
      if (response.status === 401) clearAuth();
      // 504 / 502 等网关错误：文件可能已经上传成功，核对再下结论
      const verified = await verifyUploaded(fileName);
      if (verified) return verified;
      const error = new Error(data.error || `上传失败（${response.status}）`);
      error.status = response.status;
      throw error;
    } catch (err) {
      if (err.status) throw err; // 已在上面判定过的业务错误
      // 网络层中断（连接被掐、超时）：同样先核对
      const verified = await verifyUploaded(fileName);
      if (verified) return verified;
      throw new Error('上传失败：无法连接服务器，请检查网络后重试');
    }
  },
  login: (username, password) =>
    request('login', { method: 'POST', body: { username, password } }),

  createDoc: (payload) => request('create', { method: 'POST', body: payload }),
  updateDoc: (payload) => request('update', { method: 'POST', body: payload }),
  deleteDoc: (id) => request('delete', { method: 'POST', body: { id } }),

  getSettings: () => request('settings'),
  saveSetting: (key, value) => request('setting-save', { method: 'POST', body: { key, value } }),
  resetSetting: (key) => request('setting-reset', { method: 'POST', body: { key } }),

  listAdmins: () => request('admins'),
  createAdmin: (payload) => request('admin-create', { method: 'POST', body: payload }),
  deleteAdmin: (id) => request('admin-delete', { method: 'POST', body: { id } }),
};
