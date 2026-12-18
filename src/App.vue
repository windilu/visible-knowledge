<script setup lang="ts">
// 全局框架（PRD 表 10）：路由出口 + 全局底栏（设计稿「底栏」）
</script>

<template>
  <div class="flex min-h-screen flex-col bg-neutral-100">
    <RouterView />

    <footer class="mt-auto border-t border-neutral-200 bg-neutral-0">
      <div class="page-container flex flex-wrap items-center gap-4 py-6 text-sm text-neutral-500">
        <span class="font-semibold text-neutral-700">看得见的知识</span>
        <RouterLink to="/about/" class="hover:text-brand-700">关于</RouterLink>
        <span class="ml-auto text-xs text-neutral-400">内容经教研审核后发布 · 地址发布后永不改变</span>
      </div>
    </footer>
  </div>
</template>
