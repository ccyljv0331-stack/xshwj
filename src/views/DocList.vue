<script setup>
import { onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { Close, Files, Search } from '@element-plus/icons-vue';
import { api } from '../api';
import DocCard from '../components/DocCard.vue';
import { CATEGORIES } from '../utils/format';

const route = useRoute();
const router = useRouter();

const category = ref('');
const keyword = ref('');
const sort = ref('latest');
const appliedKeyword = ref('');
const page = ref(1);
const pageSize = 9;
const total = ref(0);
const list = ref([]);
const loading = ref(false);
let keywordTimer = null;

async function load() {
  loading.value = true;
  try {
    const data = await api.listDocs({
      category: category.value,
      keyword: appliedKeyword.value,
      sort: sort.value,
      page: page.value,
      pageSize,
    });
    list.value = data.list || [];
    total.value = data.total || 0;
  } catch (error) {
    ElMessage.error(error.message);
  } finally {
    loading.value = false;
  }
}

function applyQueryFromRoute() {
  const q = route.query;
  category.value = typeof q.category === 'string' ? q.category : '';
  appliedKeyword.value = typeof q.keyword === 'string' ? q.keyword : '';
  keyword.value = appliedKeyword.value;
}

function syncQuery() {
  const query = {};
  if (category.value) query.category = category.value;
  if (appliedKeyword.value) query.keyword = appliedKeyword.value;
  router.replace({ path: '/docs', query });
}

function handleCategoryChange(value) {
  category.value = value;
  page.value = 1;
  syncQuery();
  load();
}

function handleSortChange(value) {
  sort.value = value;
  page.value = 1;
  load();
}

function doSearch() {
  appliedKeyword.value = keyword.value.trim();
  page.value = 1;
  syncQuery();
  load();
}

function clearKeyword() {
  keyword.value = '';
  doSearch();
}

function handlePageChange(value) {
  page.value = value;
  load();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// 输入停顿 400ms 自动搜索，省得每次按回车
watch(keyword, (value) => {
  if (value === appliedKeyword.value) return;
  clearTimeout(keywordTimer);
  keywordTimer = setTimeout(() => {
    appliedKeyword.value = value.trim();
    page.value = 1;
    syncQuery();
    load();
  }, 400);
});

onMounted(() => {
  applyQueryFromRoute();
  load();
});
</script>

<template>
  <div class="container">
    <el-breadcrumb separator="/" class="page-breadcrumb">
      <el-breadcrumb-item :to="{ path: '/' }">首页</el-breadcrumb-item>
      <el-breadcrumb-item>全部文件</el-breadcrumb-item>
    </el-breadcrumb>

    <div class="page-head">
      <div>
        <h1>全部文件</h1>
        <p>
          共 <strong>{{ total }}</strong> 份文件<template v-if="category"> · {{ category }}</template>
          <template v-if="appliedKeyword"> · 关键词「{{ appliedKeyword }}」</template>
        </p>
      </div>

      <el-radio-group v-model="sort" size="small" class="sort-switch" @change="handleSortChange">
        <el-radio-button value="latest">最新发布</el-radio-button>
        <el-radio-button value="views">阅读最多</el-radio-button>
      </el-radio-group>
    </div>

    <div class="toolbar panel">
      <el-input
        v-model="keyword"
        placeholder="搜索标题、部门或分类"
        :prefix-icon="Search"
        clearable
        class="search-input"
        @keyup.enter="doSearch"
        @clear="clearKeyword"
      />

      <div class="cat-chips">
        <button
          class="chip"
          :class="{ active: category === '' }"
          @click="handleCategoryChange('')"
        >
          全部
        </button>
        <button
          v-for="item in CATEGORIES"
          :key="item"
          class="chip"
          :class="{ active: category === item }"
          @click="handleCategoryChange(item)"
        >
          {{ item }}
        </button>
      </div>
    </div>

    <div v-loading="loading" class="list-area">
      <div v-if="list.length" class="doc-grid">
        <DocCard v-for="doc in list" :key="doc.id" :doc="doc" />
      </div>

      <div v-else-if="!loading" class="empty-state panel">
        <el-icon class="empty-icon"><Files /></el-icon>
        <p class="empty-title">
          {{ appliedKeyword ? '没有匹配的文件' : category ? `「${category}」下暂无文件` : '暂无文件' }}
        </p>
        <p class="empty-sub">
          {{ appliedKeyword || category ? '换个关键词或分类试试' : '文件发布后会显示在这里' }}
        </p>
        <el-button
          v-if="appliedKeyword || category"
          size="small"
          @click="handleCategoryChange(''); clearKeyword()"
        >
          <el-icon><Close /></el-icon>
          清除筛选
        </el-button>
      </div>

      <div v-if="total > pageSize" class="pager">
        <el-pagination
          :current-page="page"
          :page-size="pageSize"
          :total="total"
          layout="prev, pager, next"
          background
          hide-on-single-page
          @current-change="handlePageChange"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.page-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 18px;
  flex-wrap: wrap;
}

.page-head h1 {
  font-size: 25px;
  letter-spacing: 0.8px;
  color: var(--brand-dark);
  margin-bottom: 6px;
  font-weight: 700;
}

.page-head p {
  color: var(--muted);
  font-size: 13px;
}

.page-head strong {
  color: var(--brand);
  font-variant-numeric: tabular-nums;
}

.toolbar {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px 14px;
  margin-bottom: 20px;
  flex-wrap: wrap;
}

.search-input {
  width: 260px;
  flex-shrink: 0;
}

.cat-chips {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  flex: 1;
  min-width: 0;
}

.chip {
  padding: 5px 13px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: #fff;
  color: var(--text-2);
  font-size: 13px;
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.18s var(--ease);
}

.chip:hover {
  color: var(--brand);
  border-color: var(--brand-line);
  background: var(--brand-soft);
}

.chip.active {
  color: #fff;
  background: linear-gradient(145deg, var(--brand-mid), var(--brand-dark));
  border-color: transparent;
  font-weight: 600;
  box-shadow: 0 6px 14px -8px rgba(20, 39, 95, 0.85);
}

.list-area {
  min-height: 280px;
}

.empty-state {
  padding: 54px 20px 46px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.empty-icon {
  font-size: 42px;
  color: #c7d2e6;
  margin-bottom: 6px;
}

.empty-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--text-2);
}

.empty-sub {
  font-size: 13px;
  color: var(--muted);
  margin-bottom: 8px;
}

.pager {
  display: flex;
  justify-content: center;
  padding: 30px 0 4px;
}

@media (max-width: 768px) {
  .page-head h1 {
    font-size: 21px;
  }

  .sort-switch {
    width: 100%;
  }

  .toolbar {
    padding: 10px 12px;
    gap: 10px;
  }

  .search-input {
    width: 100%;
  }
}
</style>
