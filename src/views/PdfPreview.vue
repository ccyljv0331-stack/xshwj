<script setup>
import { onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { ArrowLeft, Download } from '@element-plus/icons-vue';
import { api } from '../api';
import FileViewer from '../components/FileViewer.vue';

const route = useRoute();
const router = useRouter();

const doc = ref(null);
const loading = ref(true);
const error = ref('');

onMounted(async () => {
  try {
    const data = await api.getDoc(route.params.id);
    doc.value = data.doc;
  } catch (err) {
    error.value = err.status === 404 ? '文件不存在或已被删除' : err.message;
    if (err.status !== 404) ElMessage.error(err.message);
  } finally {
    loading.value = false;
  }
});

function goBack() {
  if (doc.value) router.push(`/docs/${doc.value.id}`);
  else router.push('/docs');
}
</script>

<template>
  <div class="preview-page">
    <div class="container preview-head">
      <el-button link @click="goBack">
        <el-icon><ArrowLeft /></el-icon>
        返回详情
      </el-button>
      <span class="head-label">文件预览</span>
      <span class="head-title">{{ doc?.title || '' }}</span>
      <el-button
        v-if="doc && (doc.file_path || doc.file_url)"
        tag="a"
        :href="`/api/db?action=download&id=${doc.id}`"
        target="_blank"
        size="small"
        class="head-download"
      >
        <el-icon><Download /></el-icon>
        下载原件
      </el-button>
    </div>

    <div class="container preview-body">
      <div v-if="loading" class="preview-status">加载中…</div>
      <el-alert v-else-if="error" :title="error" type="warning" :closable="false" />
      <FileViewer v-else :doc="doc" />
    </div>
  </div>
</template>

<style scoped>
.preview-page {
  padding-bottom: 40px;
}

.preview-head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 18px 0 14px;
  border-bottom: 1px solid #e5e7eb;
  flex-wrap: wrap;
}

.head-label {
  font-size: 12px;
  color: var(--muted);
  padding: 2px 8px;
  background: #eef2ff;
  border-radius: 4px;
}

.head-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--brand-dark);
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.preview-body {
  padding-top: 16px;
}

.preview-status {
  padding: 40px 0;
  text-align: center;
  color: var(--muted);
  font-size: 13px;
}

@media (max-width: 768px) {
  .head-title {
    font-size: 14px;
  }
}
</style>
