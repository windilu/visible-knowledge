<script setup lang="ts">
/** 全局 404（TDD ERR-002：不存在的路径一律落到此页） */
</script>

<template>
  <main class="page-container flex min-h-[70vh] flex-1 flex-col items-center justify-center py-20 text-center">
    <p class="mb-2 text-6xl font-bold text-brand-600">404</p>
    <p class="mb-8 text-neutral-500">页面不存在或已下线。</p>
    <RouterLink to="/" class="btn-primary">返回首页</RouterLink>
  </main>
</template>
