<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { ArrowUp, SwitchButton } from '@element-plus/icons-vue';
import { clearAuth, getUser, isLoggedIn } from './utils/auth';
import { DEFAULT_LOGO, loadSiteSettings, site } from './utils/site';

const route = useRoute();
const router = useRouter();

const loggedIn = computed(() => isLoggedIn());
const user = computed(() => getUser());
const year = new Date().getFullYear();

// 后台「站点设置」上传的会徽优先，没有就用 public/logo.png
const logoSrc = computed(() => site.logo || DEFAULT_LOGO);

function onLogoError(e) {
  if (site.logo) {
    site.logo = '';
    if (e && e.target) e.target.src = DEFAULT_LOGO;
  }
}

const isHome = computed(() => route.path === '/');
const isDocs = computed(() => route.path.startsWith('/docs') && !route.path.startsWith('/docs/'));
const isAdmin = computed(() => route.path.startsWith('/admin'));

const scrolled = ref(false);
const showTop = ref(false);

function onScroll() {
  const y = window.scrollY || 0;
  scrolled.value = y > 6;
  showTop.value = y > 420;
}

function toTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function logout() {
  clearAuth();
  ElMessage.success('已退出登录');
  router.push('/');
}

onMounted(() => {
  loadSiteSettings();
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
});

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll);
});
</script>

<template>
  <div class="app-shell">
    <header class="site-header" :class="{ scrolled }">
      <div class="container header-inner">
        <router-link to="/" class="brand">
          <span class="brand-mark">
            <img :src="logoSrc" alt="长沙新华学生会会徽" @error="onLogoError" />
          </span>
          <span class="brand-text">
            <strong>长沙新华学生会</strong>
            <small>文件公示平台</small>
          </span>
        </router-link>

        <nav class="site-nav">
          <router-link to="/" class="nav-link" :class="{ active: isHome }">首页</router-link>
          <router-link to="/docs" class="nav-link" :class="{ active: isDocs || route.path.startsWith('/docs/') }">
            全部文件
          </router-link>
          <router-link v-if="loggedIn" to="/admin/docs" class="nav-link" :class="{ active: isAdmin }">
            管理后台
          </router-link>
        </nav>

        <div class="header-actions">
          <template v-if="loggedIn">
            <span class="admin-chip">
              <span class="avatar">{{ (user?.real_name || user?.username || 'A').slice(0, 1) }}</span>
              <span class="admin-name">{{ user?.real_name || user?.username }}</span>
            </span>
            <el-button size="small" text :icon="SwitchButton" @click="logout">退出</el-button>
          </template>
          <el-button v-else size="small" type="primary" plain @click="router.push('/admin/login')">
            管理登录
          </el-button>
        </div>
      </div>
    </header>

    <main class="site-main">
      <router-view v-slot="{ Component }">
        <transition name="page" mode="out-in">
          <component :is="Component" :key="route.path" />
        </transition>
      </router-view>
    </main>

    <footer class="site-footer">
      <div class="container">
        <div class="footer-brand">长沙新华学生会 · 文件公示平台</div>
        <div>
          公开<span class="footer-split">·</span>规范<span class="footer-split">·</span>高效
          <span class="footer-split">|</span>
          本平台仅用于校内文件公示
        </div>
        <div>© {{ year }} 长沙新华学生会</div>
      </div>
    </footer>

    <button class="to-top" :class="{ show: showTop }" title="回到顶部" @click="toTop">
      <el-icon><ArrowUp /></el-icon>
    </button>
  </div>
</template>

<style scoped>
.admin-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 3px 10px 3px 3px;
  border-radius: 999px;
  background: var(--brand-soft);
  margin-right: 2px;
}

.avatar {
  width: 24px;
  height: 24px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: linear-gradient(145deg, #2b4da8, #14275f);
  color: #fff;
  font-size: 12px;
  font-weight: 600;
}

.admin-name {
  font-size: 13px;
  color: var(--brand-dark);
  max-width: 110px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 560px) {
  .admin-name {
    display: none;
  }

  .admin-chip {
    padding: 3px;
  }
}
</style>
