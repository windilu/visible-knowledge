import { createRouter, createWebHistory } from 'vue-router'

/**
 * 路由表（TDD §6.5）
 * - /                     首页卡片墙：筛选/分页状态入 query
 * - /:subjectDir/:slug/   可视化内容页：slug 发布后禁改（ERR-002）
 * - /about/               关于页（P2，M1 先与页脚合并，路由占位）
 */
export const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      name: 'home',
      component: () => import('@/pages/HomePage.vue'),
    },
    {
      path: '/:subjectDir/:slug/',
      name: 'content',
      component: () => import('@/pages/ContentPage.vue'),
    },
    {
      path: '/about/',
      name: 'about',
      component: () => import('@/pages/AboutPage.vue'),
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('@/pages/NotFoundPage.vue'),
    },
  ],
  // 滚动行为：内容页直达时置顶（AC-604 浏览器新会话直达可用）
  scrollBehavior(_to, _from, savedPosition) {
    return savedPosition ?? { top: 0 }
  },
})
