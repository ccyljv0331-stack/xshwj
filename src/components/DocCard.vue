<script setup>
import { computed } from 'vue';
import { Calendar, OfficeBuilding, View } from '@element-plus/icons-vue';
import CategoryTag from './CategoryTag.vue';
import { formatDate, formatViews } from '../utils/format';

const props = defineProps({
  doc: { type: Object, required: true },
});

// 文件类型徽章：让访客一眼知道能不能在线看
const fileExt = computed(() => {
  const name = props.doc.file_name || props.doc.file_url || '';
  const match = /\.([a-zA-Z0-9]+)(?:\?|$)/.exec(name);
  return match ? match[1].toLowerCase() : '';
});

const extLabel = computed(() => {
  const ext = fileExt.value;
  if (!ext) return '无附件';
  return ext.toUpperCase();
});

const extClass = computed(() => {
  const ext = fileExt.value;
  if (ext === 'pdf') return 'ext-pdf';
  if (['doc', 'docx'].includes(ext)) return 'ext-word';
  if (['xls', 'xlsx'].includes(ext)) return 'ext-excel';
  if (['ppt', 'pptx'].includes(ext)) return 'ext-ppt';
  return 'ext-none';
});
</script>

<template>
  <router-link :to="`/docs/${doc.id}`" class="doc-card">
    <div class="card-head">
      <CategoryTag :category="doc.category" />
      <span v-if="doc.is_top" class="top-flag">置顶</span>
    </div>

    <h3 class="card-title">{{ doc.title }}</h3>

    <div class="card-meta">
      <span class="meta-item">
        <el-icon><OfficeBuilding /></el-icon>
        {{ doc.dept }}
      </span>
      <span class="meta-item">
        <el-icon><Calendar /></el-icon>
        {{ formatDate(doc.created_at, false) }}
      </span>
    </div>

    <div class="card-foot">
      <span class="ext-badge" :class="extClass">{{ extLabel }}</span>
      <span class="views">
        <el-icon><View /></el-icon>
        {{ formatViews(doc.view_count) }}
      </span>
    </div>
  </router-link>
</template>

<style scoped>
.doc-card {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 16px 17px 12px;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow-xs);
  overflow: hidden;
  transition: transform 0.22s var(--ease), box-shadow 0.22s var(--ease),
    border-color 0.22s var(--ease);
}

/* 顶部品牌细线，hover 时展开 */
.doc-card::before {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  height: 3px;
  background: linear-gradient(90deg, var(--brand-mid), var(--brand-dark));
  transform: scaleX(0);
  transform-origin: left;
  transition: transform 0.28s var(--ease);
}

.doc-card:hover {
  transform: translateY(-4px);
  border-color: var(--brand-line);
  box-shadow: var(--shadow);
}

.doc-card:hover::before {
  transform: scaleX(1);
}

.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 11px;
}

.top-flag {
  flex-shrink: 0;
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 12px;
  border: 1px solid #f6c9c9;
}

.card-title {
  font-size: 15.5px;
  font-weight: 600;
  line-height: 1.55;
  color: var(--text);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  min-height: 0;
  margin-bottom: 10px;
  transition: color 0.18s;
}

.doc-card:hover .card-title {
  color: var(--brand);
}

.card-meta {
  display: flex;
  flex-direction: column;
  gap: 5px;
  color: var(--muted);
  font-size: 12.5px;
  margin-bottom: 13px;
}

.meta-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.meta-item .el-icon {
  font-size: 13px;
  color: var(--faint);
}

.card-foot {
  margin-top: auto;
  padding-top: 11px;
  border-top: 1px dashed var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12.5px;
  color: var(--muted);
}

.ext-badge {
  padding: 1px 7px;
  border-radius: 5px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.4px;
  border: 1px solid transparent;
}

.ext-pdf {
  color: #b91c1c;
  background: #fdeceb;
  border-color: #f7cfcc;
}

.ext-word {
  color: #1d4ed8;
  background: #eaf0fe;
  border-color: #cddbfb;
}

.ext-excel {
  color: #15803d;
  background: #e9f8ee;
  border-color: #c9ecd5;
}

.ext-ppt {
  color: #c2410c;
  background: #fdf0e9;
  border-color: #f8d8c4;
}

.ext-none {
  color: var(--muted);
  background: #f1f4f9;
  border-color: var(--border-strong);
}

.views {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.views .el-icon {
  color: var(--faint);
}
</style>
