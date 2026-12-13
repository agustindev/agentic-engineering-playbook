import { VueQueryPlugin } from '@tanstack/vue-query'
import { createApp } from 'vue'
import App from '@/app/App.vue'
import { router } from '@/app/router'
import { initSentry } from '@/lib/sentry'
import '@/styles/main.css'

const app = createApp(App)
initSentry(app, router)
app.use(VueQueryPlugin).use(router).mount('#app')
