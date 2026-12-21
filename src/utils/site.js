import { reactive } from 'vue';

// 站点品牌资源：后台「站点设置」上传后由 /api/db?action=asset 提供，不写死在前端
export const site = reactive({
  logo: '',
  favicon: '',
  loaded: false,
  loading: false,
});

export const DEFAULT_LOGO = '/logo.png';

function applyFavicon(url) {
  if (!url || typeof document === 'undefined') return;
  let links = document.querySelectorAll('link[rel="icon"],link[rel="shortcut icon"],link[rel="apple-touch-icon"]');
  if (!links.length) {
    const link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
    links = document.querySelectorAll('link[rel="icon"]');
  }
  links.forEach((el) => {
    el.setAttribute('href', url);
    el.removeAttribute('type');
    el.removeAttribute('sizes');
  });
}

export async function loadSiteSettings(force = false) {
  if (site.loading || (site.loaded && !force)) return site;
  site.loading = true;
  try {
    const url = new URL('/api/db', window.location.origin);
    url.searchParams.set('action', 'settings');
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      site.logo = data.logo_url || '';
      site.favicon = data.favicon_url || '';
      site.loaded = true;
      applyFavicon(site.favicon);
    }
  } catch {
    // 拉取失败就沿用 public/ 里的静态图标，不打断页面
  } finally {
    site.loading = false;
  }
  return site;
}

export function logoSrc() {
  return site.logo || DEFAULT_LOGO;
}
