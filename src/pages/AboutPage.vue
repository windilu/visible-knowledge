<script setup lang="ts">
/** 关于页（P2）：项目定位 / 数据说明 / 技术栈（MasterGo 6:4536 简化版） */
</script>

<template>
  <main class="page-container flex-1 py-10">
    <h1 class="mb-2 text-3xl font-bold text-neutral-800">关于「看得见的知识」</h1>
    <p class="text-subtitle mb-8">把抽象概念做成可操作的动态模型</p>

    <div class="grid gap-4 md:grid-cols-3">
      <div class="card-base p-5">
        <p class="mb-2 text-title">怎么用</p>
        <p class="text-body">每个模型都遵循同一条学习路径：先做课前预测，再在模型上观察与操作，最后对照迷思清单检验自己的理解。</p>
      </div>
      <div class="card-base p-5">
        <p class="mb-2 text-title">内容从哪来</p>
        <p class="text-body">全部内容由教研审核后以版本化数据发布；页面地址一经发布不再改变，可直接嵌入教案与课件。</p>
      </div>
      <div class="card-base p-5">
        <p class="mb-2 text-title">技术说明</p>
        <p class="text-body">纯前端实现：Vue 3 + Canvas 2D，无账户、无追踪；除本站资源外运行时不发起任何外部请求。</p>
      </div>
    </div>

    <RouterLink to="/" class="btn-primary mt-8">← 返回首页</RouterLink>
  </main>
</template>
