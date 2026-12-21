<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { Lock, User } from '@element-plus/icons-vue';
import { api } from '../api';
import { setAuth } from '../utils/auth';
import { DEFAULT_LOGO, loadSiteSettings, site } from '../utils/site';

const route = useRoute();
const router = useRouter();

const logoSrc = computed(() => site.logo || DEFAULT_LOGO);

function onLogoError(e) {
  if (site.logo) {
    site.logo = '';
    if (e && e.target) e.target.src = DEFAULT_LOGO;
  }
}

onMounted(() => {
  loadSiteSettings();
});

const formRef = ref();
const loading = ref(false);

const form = reactive({
  username: '',
  password: '',
});

const rules = {
  username: [{ required: true, message: '请输入用户名', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }],
};

async function submit() {
  if (!formRef.value) return;
  const valid = await formRef.value.validate().catch(() => false);
  if (!valid) return;

  loading.value = true;
  try {
    const data = await api.login(form.username.trim(), form.password);
    setAuth(data.token, data.user);
    ElMessage.success('登录成功');
    const redirect =
      typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/')
        ? route.query.redirect
        : '/admin/docs';
    router.replace(redirect);
  } catch (error) {
    ElMessage.error(error.message);
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="login-page">
    <div class="login-card">
      <section class="login-side">
        <div class="side-glow"></div>
        <div class="side-inner">
          <div class="side-brand">
            <span class="side-mark">
              <img :src="logoSrc" alt="长沙新华学生会会徽" @error="onLogoError" />
            </span>
            <span class="side-name">长沙新华学生会</span>
          </div>

          <h2 class="side-title">文件公示平台<br />管理后台</h2>
          <p class="side-desc">
            发布通知、上传文件、维护公示内容。<br />
            所有操作仅限学生会授权工作人员。
          </p>

          <ul class="side-list">
            <li>文件直传，发布即自动生成预览</li>
            <li>阅读量统计与置顶管理</li>
            <li>多管理员账号协同维护</li>
          </ul>
        </div>
      </section>

      <section class="login-main">
        <div class="form-head">
          <h1>管理员登录</h1>
          <p>请输入已分配的账号与密码</p>
        </div>

        <el-form
          ref="formRef"
          :model="form"
          :rules="rules"
          label-position="top"
          class="login-form"
          @submit.prevent
        >
          <el-form-item label="用户名" prop="username">
            <el-input
              v-model="form.username"
              :prefix-icon="User"
              placeholder="请输入用户名"
              size="large"
              autocomplete="username"
            />
          </el-form-item>

          <el-form-item label="密码" prop="password">
            <el-input
              v-model="form.password"
              type="password"
              :prefix-icon="Lock"
              placeholder="请输入密码"
              size="large"
              show-password
              autocomplete="current-password"
              @keyup.enter="submit"
            />
          </el-form-item>

          <el-button
            type="primary"
            size="large"
            class="login-btn"
            :loading="loading"
            @click="submit"
          >
            登 录
          </el-button>
        </el-form>

        <div class="login-foot">
          <router-link to="/" class="back-home">← 返回文件公示首页</router-link>
          <span class="foot-note">忘记密码请联系系统管理员</span>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.login-page {
  min-height: calc(100vh - 64px - 150px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 46px 16px;
  background:
    radial-gradient(circle at 12% 18%, rgba(30, 58, 138, 0.09), transparent 42%),
    radial-gradient(circle at 88% 82%, rgba(30, 58, 138, 0.08), transparent 44%),
    var(--bg);
}

.login-card {
  display: grid;
  grid-template-columns: 0.92fr 1fr;
  width: 100%;
  max-width: 860px;
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 18px;
  box-shadow: var(--shadow-lg);
  overflow: hidden;
}

/* 左侧品牌面板 */
.login-side {
  position: relative;
  overflow: hidden;
  padding: 40px 34px;
  color: #fff;
  background: linear-gradient(150deg, #101d47, #1a3179 55%, #2b4da8);
  display: flex;
  align-items: center;
}

.side-glow {
  position: absolute;
  width: 320px;
  height: 320px;
  right: -120px;
  top: -110px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(120, 158, 255, 0.55), transparent 68%);
  filter: blur(50px);
}

.side-inner {
  position: relative;
  z-index: 1;
}

.side-brand {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-bottom: 34px;
}

.side-mark {
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  border-radius: 50%;
  overflow: hidden;
  background: #fff;
  box-shadow: 0 2px 10px -4px rgba(0, 0, 0, 0.5);
}

.side-mark img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}

.side-name {
  font-size: 13.5px;
  letter-spacing: 1.6px;
  color: rgba(255, 255, 255, 0.86);
}

.side-title {
  font-size: 25px;
  line-height: 1.5;
  font-weight: 700;
  letter-spacing: 1px;
  margin-bottom: 14px;
}

.side-desc {
  font-size: 13px;
  line-height: 1.9;
  color: rgba(255, 255, 255, 0.7);
}

.side-list {
  margin: 26px 0 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.side-list li {
  position: relative;
  padding-left: 16px;
  font-size: 12.6px;
  color: rgba(255, 255, 255, 0.74);
}

.side-list li::before {
  content: '';
  position: absolute;
  left: 0;
  top: 8px;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.5);
}

/* 右侧表单 */
.login-main {
  padding: 40px 38px 30px;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.form-head {
  margin-bottom: 24px;
}

.form-head h1 {
  font-size: 21px;
  color: var(--brand-dark);
  letter-spacing: 0.8px;
  margin-bottom: 6px;
}

.form-head p {
  font-size: 12.8px;
  color: var(--muted);
}

.login-form :deep(.el-form-item__label) {
  font-size: 13px;
  color: var(--text-2);
  padding-bottom: 4px;
}

.login-btn {
  width: 100%;
  margin-top: 8px;
  letter-spacing: 4px;
  font-weight: 600;
  box-shadow: 0 10px 22px -12px rgba(20, 39, 95, 0.85);
}

.login-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 22px;
  padding-top: 16px;
  border-top: 1px dashed var(--border);
  font-size: 12.3px;
  color: var(--muted);
  flex-wrap: wrap;
}

.back-home {
  color: var(--brand);
}

.back-home:hover {
  text-decoration: underline;
}

@media (max-width: 820px) {
  .login-card {
    grid-template-columns: 1fr;
    max-width: 420px;
  }

  .login-side {
    padding: 26px 26px 24px;
  }

  .side-brand {
    margin-bottom: 18px;
  }

  .side-title {
    font-size: 20px;
  }

  .side-desc,
  .side-list {
    display: none;
  }

  .login-main {
    padding: 26px 24px 22px;
  }
}

@media (max-width: 768px) {
  .login-page {
    padding: 26px 14px;
    min-height: auto;
  }
}
</style>
