import { createDesktopApi, desktopKey } from './api/desktop.ts';
import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import './styles/index.css';

createApp(App).provide(desktopKey, createDesktopApi(window)).use(createPinia()).mount('#app');
