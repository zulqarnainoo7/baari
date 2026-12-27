import { createRouter, createWebHistory } from 'vue-router';
import { loadMe } from './lib/session';
import HomePage from './pages/HomePage.vue';

declare module 'vue-router' {
  interface RouteMeta {
    title?: string;
    needsShop?: boolean;
  }
}

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior: (_to, _from, saved) => saved ?? { top: 0 },
  routes: [
    { path: '/', component: HomePage },
    {
      path: '/sign-in',
      component: () => import('./pages/SignInPage.vue'),
      meta: { title: 'Sign in' },
    },
    {
      path: '/desk',
      component: () => import('./pages/DeskPage.vue'),
      meta: { title: 'Desk', needsShop: true },
    },
    {
      path: '/settings',
      component: () => import('./pages/SettingsPage.vue'),
      meta: { title: 'Settings', needsShop: true },
    },
    {
      path: '/poster',
      component: () => import('./pages/PosterPage.vue'),
      meta: { title: 'Poster', needsShop: true },
    },
    {
      path: '/new-shop',
      component: () => import('./pages/NewShopPage.vue'),
      meta: { title: 'Your shop' },
    },
    {
      path: '/q/:code',
      component: () => import('./pages/JoinPage.vue'),
      props: true,
      meta: { title: 'Get a token' },
    },
    {
      path: '/t/:secret',
      component: () => import('./pages/TicketPage.vue'),
      props: true,
      meta: { title: 'Your token' },
    },
    {
      path: '/tv/:code',
      component: () => import('./pages/TvPage.vue'),
      props: true,
      meta: { title: 'Screen' },
    },
    {
      path: '/:rest(.*)',
      component: () => import('./pages/NotFoundPage.vue'),
      meta: { title: 'Not found' },
    },
  ],
});

router.beforeEach(async (to) => {
  if (!to.meta.needsShop) return true;
  const me = await loadMe();
  if (!me) return '/sign-in';
  return me.shop ? true : '/new-shop';
});

router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} | Baari` : 'Baari, a live token queue';
});
