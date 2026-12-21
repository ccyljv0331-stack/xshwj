<script setup>
import { Brush, Files, Plus, UserFilled } from '@element-plus/icons-vue';
</script>

<template>
  <div class="admin-shell">
    <div class="admin-bar">
      <div class="container admin-bar-inner">
        <nav class="admin-nav">
          <router-link to="/admin/docs" class="admin-link">
            <el-icon><Files /></el-icon>
            文件管理
          </router-link>
          <router-link to="/admin/docs/new" class="admin-link">
            <el-icon><Plus /></el-icon>
            发布文件
          </router-link>
          <router-link to="/admin/settings" class="admin-link">
            <el-icon><Brush /></el-icon>
            站点设置
          </router-link>
          <router-link to="/admin/users" class="admin-link">
            <el-icon><UserFilled /></el-icon>
            账号管理
          </router-link>
        </nav>

        <router-link to="/" class="admin-back">返回前台 →</router-link>
      </div>
    </div>

    <div class="container admin-content">
      <router-view />
    </div>
  </div>
</template>

<style scoped>
.admin-shell {
  padding-bottom: 48px;
}

.admin-bar {
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(10px);
  border-bottom: 1px solid var(--border);
  box-shadow: 0 4px 14px -12px rgba(16, 24, 40, 0.35);
}

.admin-bar-inner {
  display: flex;
  align-items: center;
  gap: 20px;
  min-height: 56px;
  flex-wrap: wrap;
  padding: 8px 0;
}

.admin-nav {
  display: flex;
  gap: 4px;
  flex: 1;
}

.admin-link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 13px;
  border-radius: 8px;
  font-size: 13.5px;
  color: var(--text-2);
  transition: all 0.18s var(--ease);
  white-space: nowrap;
}

.admin-link .el-icon {
  font-size: 14px;
  opacity: 0.75;
}

.admin-link:hover {
  background: var(--brand-soft);
  color: var(--brand);
}

.admin-link.router-link-active {
  background: var(--brand-soft);
  color: var(--brand);
  font-weight: 600;
}

/* 精确匹配：发布页激活时不同时高亮“文件管理” */
.admin-link.router-link-exact-active {
  background: linear-gradient(145deg, var(--brand-mid), var(--brand-dark));
  color: #fff;
  box-shadow: 0 6px 14px -12px rgba(20, 39, 95, 0.9);
}

.admin-link.router-link-exact-active .el-icon {
  opacity: 1;
}

.admin-back {
  margin-left: auto;
  font-size: 13px;
  color: var(--muted);
  flex-shrink: 0;
  transition: color 0.18s;
}

.admin-back:hover {
  color: var(--brand);
}

.admin-content {
  padding-top: 24px;
}

@media (max-width: 768px) {
  .admin-bar-inner {
    gap: 8px;
  }

  .admin-nav {
    order: 3;
    width: 100%;
    overflow-x: auto;
  }

  .admin-link {
    padding: 6px 10px;
    white-space: nowrap;
    font-size: 13px;
  }

  .admin-back {
    display: none;
  }

  .admin-content {
    padding-top: 16px;
  }
}
</style>
