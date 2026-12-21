<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import {
  Bell,
  Calendar,
  DataLine,
  Document,
  Files,
  Flag,
  Reading,
  Search,
  Star,
  Trophy,
} from '@element-plus/icons-vue';
import { api } from '../api';
import DocCard from '../components/DocCard.vue';
import { CATEGORIES, formatDate, formatViews } from '../utils/format';

const router = useRouter();

const loading = ref(true);
const topDocs = ref([]);
const latestDocs = ref([]);
const stats = ref({ total: 0, views: 0, categories: [] });
const keyword = ref('');

const CATEGORY_ICONS = {
  通知公告: Bell,
  红头文件: Flag,
  活动方案: Calendar,
  会议记录: Reading,
  表彰公示: Trophy,
};

const statCards = computed(() => [
  { label: '公示文件', value: formatViews(stats.value.total), unit: '份', icon: Files },
  { label: '累计阅读', value: formatViews(stats.value.views), unit: '次', icon: DataLine },
  { label: '文件分类', value: CATEGORIES.length, unit: '类', icon: Star },
]);

function categoryCount(name) {
  const hit = (stats.value.categories || []).find((item) => item.category === name);
  return hit ? hit.count : 0;
}

function goSearch() {
  const q = keyword.value.trim();
  router.push({ path: '/docs', query: q ? { keyword: q } : {} });
}

function goCategory(name) {
  router.push({ path: '/docs', query: { category: name } });
}

async function load() {
  loading.value = true;
  try {
    const data = await api.getHome();
    topDocs.value = data.topDocs || [];
    latestDocs.value = data.latestDocs || [];
    if (data.stats) stats.value = data.stats;
  } catch (error) {
    ElMessage.error(error.message);
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="home">
    <section class="hero">
      <div class="hero-glow hero-glow-a"></div>
      <div class="hero-glow hero-glow-b"></div>

      <div class="container hero-inner">
        <div class="hero-left">
          <div class="hero-kicker">
            <el-icon><Document /></el-icon>
            长沙新华电脑学校 · 学生会
          </div>
          <h1>学生会文件发布公示平台</h1>
          <p class="hero-desc">
            通知公告、红头文件、活动方案、会议记录与表彰公示，一站式查阅。
            公开透明，接受全体同学监督。
          </p>

          <div class="hero-search">
            <el-input
              v-model="keyword"
              placeholder="搜索文件标题、发布部门…"
              :prefix-icon="Search"
              size="large"
              clearable
              @keyup.enter="goSearch"
            >
              <template #append>
                <el-button @click="goSearch">搜索</el-button>
              </template>
            </el-input>
          </div>

          <div class="hero-actions">
            <el-button class="hero-btn" size="large" @click="router.push('/docs')">
              浏览全部文件
            </el-button>
            <router-link to="/admin/login" class="hero-link">管理登录 →</router-link>
          </div>
        </div>

        <div class="hero-stats">
          <div v-for="item in statCards" :key="item.label" class="stat-card">
            <el-icon class="stat-icon"><component :is="item.icon" /></el-icon>
            <div class="stat-num">
              {{ item.value }}<span class="stat-unit">{{ item.unit }}</span>
            </div>
            <div class="stat-label">{{ item.label }}</div>
          </div>
        </div>
      </div>
    </section>

    <section class="container section cat-section">
      <div class="cat-grid">
        <button
          v-for="name in CATEGORIES"
          :key="name"
          class="cat-item"
          @click="goCategory(name)"
        >
          <span class="cat-icon">
            <el-icon><component :is="CATEGORY_ICONS[name]" /></el-icon>
          </span>
          <span class="cat-body">
            <span class="cat-name">{{ name }}</span>
            <span class="cat-count">{{ categoryCount(name) }} 份</span>
          </span>
        </button>
      </div>
    </section>

    <section v-if="topDocs.length" class="container section">
      <div class="section-head">
        <h2>置顶文件</h2>
        <router-link to="/docs" class="more-link">查看全部 →</router-link>
      </div>

      <div class="pinned-list">
        <router-link
          v-for="(doc, index) in topDocs"
          :key="doc.id"
          :to="`/docs/${doc.id}`"
          class="pinned-item"
        >
          <span class="rank" :class="{ hot: index < 3 }">
            {{ String(index + 1).padStart(2, '0') }}
          </span>
          <span class="pinned-body">
            <span class="pinned-title">{{ doc.title }}</span>
            <span class="pinned-meta">
              {{ doc.dept }} · {{ formatDate(doc.created_at, false) }} ·
              {{ formatViews(doc.view_count) }} 次阅读
            </span>
          </span>
          <span class="pin-badge">置顶</span>
        </router-link>
      </div>
    </section>

    <section class="container section">
      <div class="section-head">
        <h2>最新文件</h2>
        <router-link to="/docs" class="more-link">查看全部 →</router-link>
      </div>

      <div v-if="loading" class="doc-grid">
        <div v-for="n in 6" :key="n" class="panel skeleton-card">
          <el-skeleton :rows="3" animated />
        </div>
      </div>

      <div v-else-if="latestDocs.length" class="doc-grid">
        <DocCard v-for="doc in latestDocs" :key="doc.id" :doc="doc" />
      </div>

      <div v-else class="empty-panel panel">
        <el-empty description="暂无文件，敬请关注" :image-size="96" />
      </div>
    </section>

    <section class="container section">
      <div class="notice-strip">
        <el-icon class="notice-icon"><Document /></el-icon>
        <span>
          平台数据实时更新，文件内容以学生会正式发布为准；在线预览水印仅用于网页展示，不影响原始文件。
        </span>
      </div>
    </section>
  </div>
</template>

<style scoped>
/* ---------------- Hero ---------------- */

.hero {
  position: relative;
  overflow: hidden;
  color: #fff;
  background: linear-gradient(135deg, #101d47 0%, #1a3179 46%, #2b4da8 100%);
  padding: 58px 0 54px;
}

.hero::after {
  content: '';
  position: absolute;
  inset: 0;
  background-image: linear-gradient(rgba(255, 255, 255, 0.045) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 255, 255, 0.045) 1px, transparent 1px);
  background-size: 46px 46px;
  mask-image: radial-gradient(circle at 78% 18%, #000, transparent 70%);
  pointer-events: none;
}

.hero-glow {
  position: absolute;
  border-radius: 50%;
  filter: blur(70px);
  pointer-events: none;
}

.hero-glow-a {
  width: 380px;
  height: 380px;
  right: -60px;
  top: -140px;
  background: radial-gradient(circle, rgba(96, 138, 255, 0.55), transparent 68%);
}

.hero-glow-b {
  width: 300px;
  height: 300px;
  left: -100px;
  bottom: -170px;
  background: radial-gradient(circle, rgba(43, 77, 168, 0.75), transparent 70%);
}

.hero-inner {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 0.65fr);
  gap: 44px;
  align-items: center;
}

.hero-kicker {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 13px;
  border: 1px solid rgba(255, 255, 255, 0.24);
  background: rgba(255, 255, 255, 0.07);
  border-radius: 999px;
  font-size: 12.5px;
  letter-spacing: 1.4px;
  color: rgba(255, 255, 255, 0.9);
  margin-bottom: 18px;
}

.hero h1 {
  font-size: 38px;
  letter-spacing: 1.5px;
  font-weight: 700;
  margin-bottom: 14px;
  text-shadow: 0 2px 18px rgba(0, 0, 0, 0.2);
}

.hero-desc {
  max-width: 560px;
  color: rgba(255, 255, 255, 0.78);
  font-size: 14.5px;
  line-height: 1.95;
}

.hero-search {
  max-width: 460px;
  margin-top: 26px;
}

.hero-search :deep(.el-input__wrapper) {
  background: rgba(255, 255, 255, 0.96);
  box-shadow: none;
  border-radius: 11px 0 0 11px;
  padding-left: 14px;
}

.hero-search :deep(.el-input-group__append) {
  background: rgba(255, 255, 255, 0.96);
  border: none;
  box-shadow: none;
  border-radius: 0 11px 11px 0;
  padding: 0 6px;
}

.hero-search :deep(.el-input-group__append .el-button) {
  color: var(--brand);
  font-weight: 600;
}

.hero-actions {
  display: flex;
  align-items: center;
  gap: 18px;
  margin-top: 24px;
  flex-wrap: wrap;
}

.hero-btn {
  background: #fff;
  border-color: #fff;
  color: var(--brand-dark);
  font-weight: 600;
  padding: 0 26px;
  box-shadow: 0 10px 26px -12px rgba(0, 0, 0, 0.6);
}

.hero-btn:hover {
  background: #eef3ff;
  border-color: #eef3ff;
  color: var(--brand);
}

.hero-link {
  font-size: 13.5px;
  color: rgba(255, 255, 255, 0.72);
  transition: color 0.2s;
}

.hero-link:hover {
  color: #fff;
}

/* 统计卡 */
.hero-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.stat-card {
  padding: 16px 14px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.16);
  backdrop-filter: blur(6px);
  text-align: center;
}

.stat-icon {
  font-size: 17px;
  color: rgba(255, 255, 255, 0.65);
  margin-bottom: 6px;
}

.stat-num {
  font-size: 24px;
  font-weight: 700;
  letter-spacing: 0.5px;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
}

.stat-unit {
  font-size: 12px;
  font-weight: 400;
  margin-left: 2px;
  color: rgba(255, 255, 255, 0.62);
}

.stat-label {
  margin-top: 4px;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.66);
  letter-spacing: 0.6px;
}

/* ---------------- 分类入口 ---------------- */

.cat-section {
  margin-top: -26px;
  position: relative;
  z-index: 2;
}

.cat-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
}

.cat-item {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 14px 15px;
  border-radius: 13px;
  background: #fff;
  border: 1px solid var(--border);
  box-shadow: var(--shadow-sm);
  cursor: pointer;
  text-align: left;
  font-family: inherit;
  transition: transform 0.2s var(--ease), box-shadow 0.2s var(--ease),
    border-color 0.2s var(--ease);
}

.cat-item:hover {
  transform: translateY(-3px);
  border-color: var(--brand-line);
  box-shadow: var(--shadow);
}

.cat-icon {
  width: 34px;
  height: 34px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  border-radius: 10px;
  background: var(--brand-soft);
  color: var(--brand);
  font-size: 16px;
}

.cat-body {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.4;
}

.cat-name {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--text);
  white-space: nowrap;
}

.cat-count {
  font-size: 11.5px;
  color: var(--muted);
}

/* ---------------- 置顶列表 ---------------- */

.pinned-list {
  background: #fff;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow-sm);
  overflow: hidden;
}

.pinned-item {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 15px 20px;
  transition: background 0.18s;
}

.pinned-item + .pinned-item {
  border-top: 1px solid var(--border);
}

.pinned-item:hover {
  background: #f7faff;
}

.rank {
  flex-shrink: 0;
  width: 32px;
  font-family: 'Times New Roman', serif;
  font-size: 18px;
  font-weight: 700;
  color: #c3cddd;
  font-variant-numeric: tabular-nums;
}

.rank.hot {
  color: var(--accent);
}

.pinned-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.pinned-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: color 0.18s;
}

.pinned-item:hover .pinned-title {
  color: var(--brand);
}

.pinned-meta {
  font-size: 12.5px;
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pin-badge {
  flex-shrink: 0;
  padding: 1px 9px;
  border-radius: 999px;
  background: var(--accent-soft);
  border: 1px solid #f6c9c9;
  color: var(--accent);
  font-size: 12px;
}

/* ---------------- 其他 ---------------- */

.skeleton-card {
  padding: 20px 18px;
  min-height: 168px;
}

.empty-panel {
  padding: 14px 0;
}

.notice-strip {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 15px 18px;
  border: 1px solid #dbe4f5;
  background: linear-gradient(180deg, #f4f8ff, #eef3fd);
  border-radius: var(--radius);
  color: var(--text-2);
  font-size: 13px;
  line-height: 1.75;
}

.notice-icon {
  color: var(--brand);
  margin-top: 3px;
  flex-shrink: 0;
}

@media (max-width: 1024px) {
  .hero-inner {
    grid-template-columns: 1fr;
    gap: 30px;
  }

  .hero-stats {
    max-width: 460px;
  }

  .cat-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .hero {
    padding: 38px 0 44px;
  }

  .hero h1 {
    font-size: 25px;
    letter-spacing: 0.5px;
  }

  .hero-desc {
    font-size: 13.5px;
  }

  .hero-search {
    margin-top: 20px;
  }

  .cat-section {
    margin-top: -20px;
  }

  .cat-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  .cat-item {
    padding: 11px 12px;
  }

  .hero-stats {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
  }

  .stat-card {
    padding: 12px 8px;
  }

  .stat-num {
    font-size: 19px;
  }

  .pinned-item {
    padding: 13px 14px;
    gap: 10px;
  }

  .pin-badge {
    display: none;
  }

  .rank {
    width: 26px;
    font-size: 15px;
  }

  .notice-strip {
    font-size: 12.5px;
  }
}
</style>
