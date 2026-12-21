import { reactive } from 'vue';

const TOKEN_KEY = 'csu_docs_token';
const USER_KEY = 'csu_docs_user';

function readToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

function readUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
  } catch {
    return null;
  }
}

// 登录态做成响应式：登录 / 退出后顶栏与详情页按钮立即变化，不再需要手动刷新
export const auth = reactive({
  token: readToken(),
  user: readUser(),
});

export function getToken() {
  return auth.token;
}

export function getUser() {
  return auth.user;
}

export function setAuth(token, user) {
  auth.token = token || '';
  auth.user = user || null;
  try {
    localStorage.setItem(TOKEN_KEY, auth.token);
    localStorage.setItem(USER_KEY, JSON.stringify(auth.user));
  } catch {
    /* 隐私模式写入失败也不影响当前会话 */
  }
}

export function clearAuth() {
  auth.token = '';
  auth.user = null;
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  } catch {
    /* 忽略 */
  }
}

export function isLoggedIn() {
  return Boolean(auth.token && auth.user);
}

// 多标签页同步：一个标签退出登录，另一个标签也不再显示为已登录
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (!event.key || event.key === TOKEN_KEY || event.key === USER_KEY) {
      auth.token = readToken();
      auth.user = readUser();
    }
  });
}
