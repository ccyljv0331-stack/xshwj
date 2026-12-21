<script setup>
import { computed, onMounted, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { RefreshLeft, UploadFilled } from '@element-plus/icons-vue';
import { api } from '../../api';
import { DEFAULT_LOGO, loadSiteSettings, site } from '../../utils/site';

const loading = ref(false);
const savingKey = ref('');

const logoPick = ref(null);
const faviconPick = ref(null);

const logoPreview = ref('');
const faviconPreview = ref('');
const logoName = ref('');
const faviconName = ref('');

const currentLogo = computed(() => logoPreview.value || site.logo || DEFAULT_LOGO);
const currentFavicon = computed(() => faviconPreview.value || site.favicon || '/icon-192.png');

const logoTip = computed(() => (logoPreview.value ? '待保存的新会徽' : site.logo ? '当前：后台上传的会徽' : '当前：站点默认会徽'));

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.readAsDataURL(file);
  });
}

// 矢量图与 ico 直接原样上传，栅格图按最大边长压缩后转 PNG，避免 3MB 级请求体
async function normalize(file, maxSide) {
  const isRaster = /^image\/(png|jpeg|jpg|webp)$/i.test(file.type);
  if (!isRaster) return readAsDataUrl(file);

  const raw = await readAsDataUrl(file);
  const img = await new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('图片解析失败，请换一张'));
    el.src = raw;
  });

  const side = Math.max(img.width, img.height);
  if (side <= maxSide && file.size <= 400 * 1024) return raw;

  const scale = Math.min(1, maxSide / side);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}

async function pick(kind, event) {
  const input = event.target;
  const file = input.files && input.files[0];
  input.value = '';
  if (!file) return;

  if (!/^image\//i.test(file.type)) {
    ElMessage.error('请选择图片文件');
    return;
  }
  if (file.size > 4 * 1024 * 1024) {
    ElMessage.error('原图请控制在 4MB 以内');
    return;
  }

  loading.value = true;
  try {
    const dataUrl = await normalize(file, kind === 'logo' ? 640 : 256);
    if (kind === 'logo') {
      logoPreview.value = dataUrl;
      logoName.value = file.name;
    } else {
      faviconPreview.value = dataUrl;
      faviconName.value = file.name;
    }
  } catch (error) {
    ElMessage.error(error.message || '图片处理失败');
  } finally {
    loading.value = false;
  }
}

async function save(kind) {
  const value = kind === 'logo' ? logoPreview.value : faviconPreview.value;
  if (!value) {
    ElMessage.warning('请先选择图片');
    return;
  }
  savingKey.value = kind;
  try {
    await api.saveSetting(kind, value);
    await loadSiteSettings(true);
    if (kind === 'logo') {
      logoPreview.value = '';
      logoName.value = '';
    } else {
      faviconPreview.value = '';
      faviconName.value = '';
    }
    ElMessage.success(kind === 'logo' ? '会徽已更新，全站立即生效' : '标签页图标已更新，刷新页面可见');
  } catch (error) {
    ElMessage.error(error.message);
  } finally {
    savingKey.value = '';
  }
}

async function reset(kind) {
  const label = kind === 'logo' ? '会徽' : '标签页图标';
  try {
    await ElMessageBox.confirm(`恢复默认后将移除后台上传的${label}，确定继续吗？`, '恢复默认', {
      type: 'warning',
      confirmButtonText: '恢复默认',
      cancelButtonText: '取消',
    });
  } catch {
    return;
  }
  savingKey.value = kind;
  try {
    await api.resetSetting(kind);
    await loadSiteSettings(true);
    if (kind === 'logo') {
      logoPreview.value = '';
      logoName.value = '';
    } else {
      faviconPreview.value = '';
      faviconName.value = '';
    }
    ElMessage.success(`已恢复默认${label}`);
  } catch (error) {
    ElMessage.error(error.message);
  } finally {
    savingKey.value = '';
  }
}

onMounted(() => {
  loadSiteSettings(true);
});
</script>

<template>
  <div>
    <div class="manage-head">
      <div>
        <h1>站点设置</h1>
        <p>更换后会徽与浏览器标签页图标，保存后立即生效，无需重新部署</p>
      </div>
    </div>

    <div class="panel cards">
      <!-- 站点会徽 -->
      <section class="setting-card" v-loading="loading">
        <header>
          <h2>站点会徽</h2>
          <p>显示在顶栏左侧与登录页左上角，建议上传方形图片，正面清晰、留白充足。</p>
        </header>

        <div class="preview-row">
          <div class="preview logo-preview">
            <img :src="currentLogo" alt="站点会徽预览" />
          </div>
          <div class="preview-meta">
            <strong>{{ logoTip }}</strong>
            <span v-if="logoName" class="file-name">{{ logoName }}</span>
            <span class="hint">支持 PNG / JPG / WEBP / SVG，建议 512×512 及以上</span>
          </div>
        </div>

        <div class="actions">
          <input ref="logoPick" type="file" accept="image/*" hidden @change="pick('logo', $event)" />
          <el-button :icon="UploadFilled" @click="logoPick.click()">选择图片</el-button>
          <el-button
            type="primary"
            :loading="savingKey === 'logo'"
            :disabled="!logoPreview"
            @click="save('logo')"
          >
            保存会徽
          </el-button>
          <el-button
            v-if="site.logo"
            text
            :icon="RefreshLeft"
            :loading="savingKey === 'logo'"
            @click="reset('logo')"
          >
            恢复默认
          </el-button>
        </div>
      </section>

      <!-- 标签页图标 -->
      <section class="setting-card" v-loading="loading">
        <header>
          <h2>浏览器标签页图标</h2>
          <p>显示在浏览器标签、收藏夹与手机桌面。太小或细节过多的图会糊，建议用简洁的方形图标。</p>
        </header>

        <div class="preview-row">
          <div class="preview favicon-preview">
            <img :src="currentFavicon" alt="标签页图标预览" />
            <span class="fake-tab">首页 · 长沙新华学生会</span>
          </div>
          <div class="preview-meta">
            <strong>{{ faviconPreview ? '待保存的新图标' : site.favicon ? '当前：后台上传的图标' : '当前：站点默认图标' }}</strong>
            <span v-if="faviconName" class="file-name">{{ faviconName }}</span>
            <span class="hint">支持 PNG / ICO / SVG，建议 192×192 以上的正方形</span>
          </div>
        </div>

        <div class="actions">
          <input ref="faviconPick" type="file" accept="image/*,.ico" hidden @change="pick('favicon', $event)" />
          <el-button :icon="UploadFilled" @click="faviconPick.click()">选择图片</el-button>
          <el-button
            type="primary"
            :loading="savingKey === 'favicon'"
            :disabled="!faviconPreview"
            @click="save('favicon')"
          >
            保存图标
          </el-button>
          <el-button
            v-if="site.favicon"
            text
            :icon="RefreshLeft"
            :loading="savingKey === 'favicon'"
            @click="reset('favicon')"
          >
            恢复默认
          </el-button>
        </div>
      </section>
    </div>

    <p class="page-tip">
      图片保存在数据库里，通过带长缓存的地址输出，不依赖 FileBrowser，因此文件服务不稳定时会徽也能正常显示。
      更换标签页图标后如未变化，按 Ctrl+Shift+R 强制刷新即可。
    </p>
  </div>
</template>

<style scoped>
.manage-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 18px;
}

.manage-head h1 {
  font-size: 22px;
  color: var(--brand-dark);
  margin-bottom: 5px;
}

.manage-head p {
  font-size: 13px;
  color: var(--muted);
}

.cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 1px;
  background: var(--border);
  overflow: hidden;
}

.setting-card {
  background: var(--card);
  padding: 22px 22px 18px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.setting-card h2 {
  font-size: 15.5px;
  color: var(--text-1);
  margin-bottom: 6px;
}

.setting-card header p {
  font-size: 12.8px;
  line-height: 1.7;
  color: var(--muted);
}

.preview-row {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 16px;
  border-radius: 12px;
  background: #f7f9fd;
  border: 1px solid #eef1f7;
}

.preview {
  flex-shrink: 0;
  display: grid;
  place-items: center;
  background: #fff;
}

.logo-preview {
  width: 76px;
  height: 76px;
  border-radius: 50%;
  overflow: hidden;
  box-shadow: 0 4px 12px -6px rgba(20, 39, 95, 0.5);
}

.logo-preview img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.favicon-preview {
  width: 148px;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 10px;
  box-shadow: var(--shadow-xs);
  border: 1px solid #e8ecf5;
  justify-items: start;
}

.favicon-preview img {
  width: 22px;
  height: 22px;
  object-fit: contain;
  border-radius: 5px;
}

.fake-tab {
  font-size: 11.5px;
  color: var(--text-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 120px;
}

.preview-meta {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}

.preview-meta strong {
  font-size: 13px;
  color: var(--text-1);
}

.file-name {
  font-size: 12px;
  color: var(--brand);
  word-break: break-all;
}

.preview-meta .hint {
  font-size: 12px;
  color: var(--muted);
  line-height: 1.6;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.page-tip {
  margin-top: 14px;
  font-size: 12.5px;
  line-height: 1.8;
  color: var(--muted);
}

@media (max-width: 768px) {
  .manage-head h1 {
    font-size: 19px;
  }

  .manage-head p {
    display: none;
  }

  .setting-card {
    padding: 18px 16px 16px;
  }

  .preview-row {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
