<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  Calendar,
  Delete,
  Download,
  Edit,
  Link,
  OfficeBuilding,
  View,
} from '@element-plus/icons-vue';
import { api } from '../api';
import CategoryTag from '../components/CategoryTag.vue';
import FileViewer from '../components/FileViewer.vue';
import { isLoggedIn } from '../utils/auth';
import { formatDate, formatViews } from '../utils/format';

const route = useRoute();
const router = useRouter();

const loading = ref(true);
const notFound = ref(false);
const deleting = ref(false);
const doc = ref(null);
const progress = ref(0);

const loggedIn = computed(() => isLoggedIn());
const hasFile = computed(() => Boolean(doc.value?.file_path || doc.value?.file_url));
const fileExt = computed(() => {
  const name = doc.value?.file_name || doc.value?.file_url || '';
  const match = /\.([a-zA-Z0-9]+)(?:\?|$)/.exec(name);
  return match ? match[1].toLowerCase() : '';
});
const downloadUrl = computed(() =>
  doc.value ? `/api/db?action=download&id=${doc.value.id}` : '#'
);

function onScroll() {
  const el = document.documentElement;
  const max = el.scrollHeight - el.clientHeight;
  progress.value = max > 0 ? Math.min(100, (el.scrollTop / max) * 100) : 0;
}

async function load() {
  loading.value = true;
  notFound.value = false;
  try {
    const data = await api.getDoc(route.params.id);
    doc.value = data.doc;
    try {
      const result = await api.increaseView(data.doc.id);
      doc.value.view_count = result.view_count;
    } catch {
      /* 阅读计数失败不影响正文 */
    }
  } catch (error) {
    if (error.status === 404) notFound.value = true;
    else ElMessage.error(error.message);
  } finally {
    loading.value = false;
  }
}

async function copyLink() {
  const url = window.location.href;
  try {
    await navigator.clipboard.writeText(url);
    ElMessage.success('链接已复制，可直接转发给同学');
  } catch {
    ElMessage.warning(`请手动复制：${url}`);
  }
}

function goEdit() {
  router.push(`/admin/docs/${doc.value.id}/edit`);
}

async function remove() {
  try {
    await ElMessageBox.confirm(
      `确定删除《${doc.value.title}》吗？删除后不可恢复。`,
      '删除确认',
      { type: 'warning', confirmButtonText: '确认删除', cancelButtonText: '取消' }
    );
  } catch {
    return;
  }

  deleting.value = true;
  try {
    await api.deleteDoc(doc.value.id);
    ElMessage.success('文件已删除');
    router.push('/docs');
  } catch (error) {
    ElMessage.error(error.message);
  } finally {
    deleting.value = false;
  }
}

onMounted(() => {
  load();
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
});

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll);
});
</script>

<template>
  <div class="detail-page">
    <div class="read-progress" :style="{ width: `${progress}%` }"></div>

    <div class="container detail-wrap">
      <el-breadcrumb separator="/" class="page-breadcrumb">
        <el-breadcrumb-item :to="{ path: '/' }">首页</el-breadcrumb-item>
        <el-breadcrumb-item :to="{ path: '/docs' }">全部文件</el-breadcrumb-item>
        <el-breadcrumb-item>文件详情</el-breadcrumb-item>
      </el-breadcrumb>

      <div v-if="loading" class="panel loading-block">
        <el-skeleton :rows="9" animated />
      </div>

      <el-result
        v-else-if="notFound"
        icon="warning"
        title="文件不存在"
        sub-title="该文件可能已被删除或链接有误"
      >
        <template #extra>
          <el-button type="primary" @click="router.push('/docs')">返回文件列表</el-button>
        </template>
      </el-result>

      <article v-else-if="doc" class="doc-article panel">
        <header class="article-head">
          <div class="article-tags">
            <CategoryTag :category="doc.category" />
            <span v-if="doc.is_top" class="top-tag">置顶</span>
          </div>

          <h1 class="article-title">{{ doc.title }}</h1>

          <div class="article-meta">
            <span class="meta-item">
              <el-icon><OfficeBuilding /></el-icon>
              {{ doc.dept }}
            </span>
            <span class="meta-sep"></span>
            <span class="meta-item">
              <el-icon><Calendar /></el-icon>
              {{ formatDate(doc.created_at) }}
            </span>
            <span class="meta-sep"></span>
            <span class="meta-item">
              <el-icon><View /></el-icon>
              {{ formatViews(doc.view_count) }} 次阅读
            </span>
          </div>
        </header>

        <div v-if="doc.content" class="article-content">{{ doc.content }}</div>

        <div v-if="hasFile" class="viewer-block">
          <div class="viewer-bar">
            <span class="viewer-label">
              文件预览
              <span v-if="fileExt" class="file-ext">{{ fileExt.toUpperCase() }}</span>
            </span>
            <div class="viewer-tools">
              <el-button size="small" text :icon="Link" @click="copyLink">复制链接</el-button>
              <el-button tag="a" :href="downloadUrl" target="_blank" rel="noopener" size="small" text :icon="Download">
                下载原件
              </el-button>
            </div>
          </div>

          <FileViewer :doc="doc" />
        </div>

        <el-empty v-else description="该文件未上传附件" :image-size="76" />

        <div class="article-actions">
          <el-button
            v-if="hasFile"
            tag="a"
            :href="downloadUrl"
            target="_blank"
            rel="noopener"
            type="primary"
            plain
          >
            <el-icon><Download /></el-icon>
            {{ fileExt && fileExt !== 'pdf' ? `下载 ${fileExt.toUpperCase()} 文件` : '下载原件' }}
          </el-button>

          <el-button :icon="Link" @click="copyLink">复制本页链接</el-button>

          <template v-if="loggedIn">
            <el-button class="admin-btn" :icon="Edit" @click="goEdit">编辑</el-button>
            <el-button type="danger" plain :loading="deleting" :icon="Delete" @click="remove">
              删除
            </el-button>
          </template>
        </div>

        <p v-if="fileExt === 'pdf'" class="article-note">
          提示：预览水印仅叠加在网页画布上，原始文件不会被修改。
        </p>
      </article>
    </div>
  </div>
</template>

<style scoped>
.detail-page {
  position: relative;
}

.read-progress {
  position: fixed;
  top: 0;
  left: 0;
  height: 3px;
  background: linear-gradient(90deg, var(--brand-mid), var(--brand-dark));
  z-index: 200;
  transition: width 0.08s linear;
  border-radius: 0 2px 2px 0;
}

.detail-wrap {
  max-width: 900px;
}

.doc-article {
  padding: 34px 44px 28px;
}

.article-tags {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 13px;
}

.top-tag {
  padding: 1px 9px;
  border-radius: 999px;
  background: var(--accent-soft);
  border: 1px solid #f6c9c9;
  color: var(--accent);
  font-size: 12px;
}

.article-title {
  font-size: 27px;
  line-height: 1.5;
  letter-spacing: 0.3px;
  color: #101828;
  font-weight: 700;
  word-break: break-word;
}

.article-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-top: 18px;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--border);
  color: var(--muted);
  font-size: 12.8px;
}

.meta-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.meta-item .el-icon {
  font-size: 13px;
  color: var(--faint);
}

.meta-sep {
  width: 1px;
  height: 11px;
  background: var(--border-strong);
}

.article-content {
  font-size: 15.5px;
  line-height: 2.05;
  color: #313a4b;
  white-space: pre-wrap;
  word-break: break-word;
  padding: 22px 0 6px;
  letter-spacing: 0.2px;
}

.viewer-block {
  margin-top: 14px;
}

.viewer-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 13px;
  background: #f8fafd;
  border: 1px solid var(--border);
  border-bottom: none;
  border-radius: 10px 10px 0 0;
  flex-wrap: wrap;
}

.viewer-label {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-2);
}

.file-ext {
  padding: 0 6px;
  border-radius: 4px;
  background: var(--brand-soft);
  color: var(--brand);
  font-size: 10.5px;
  letter-spacing: 0.4px;
  line-height: 1.7;
}

.viewer-tools {
  display: flex;
  align-items: center;
  gap: 2px;
}

.article-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 30px;
  padding-top: 22px;
  border-top: 1px solid var(--border);
}

.article-actions :deep(.el-button + .el-button) {
  margin-left: 0;
}

.admin-btn {
  margin-left: auto;
}

.article-note {
  margin-top: 15px;
  color: var(--faint);
  font-size: 12.3px;
}

@media (max-width: 768px) {
  .doc-article {
    padding: 22px 18px 20px;
  }

  .article-title {
    font-size: 20.5px;
  }

  .article-meta {
    gap: 8px;
    font-size: 12.3px;
  }

  .meta-sep {
    display: none;
  }

  .article-content {
    font-size: 15px;
    line-height: 1.95;
    padding: 18px 0 4px;
  }

  .article-actions :deep(.el-button) {
    flex: 1 1 44%;
  }

  .admin-btn {
    margin-left: 0;
  }
}
</style>
