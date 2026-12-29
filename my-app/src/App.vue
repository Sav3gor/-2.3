<script setup>
import { ref, onMounted, onUnmounted } from 'vue';
import { useAuthStore } from './stores/auth';
import AuthPage from './pages/AuthPage.vue';
import SecureWorkspace from './pages/SecureWorkspace.vue';
import './css/secure.css';
const auth = useAuthStore();
const notice = ref('');
function expired() {
  auth.reset();
  notice.value = 'Сесія завершилась. Увійдіть знову.';
}
onMounted(async () => {
  window.addEventListener('taskflow:unauthorized', expired);
  try {
    await auth.restore();
  } catch {
    notice.value = 'Сервер недоступний. Спробуйте ще раз.';
  }
});
onUnmounted(() => window.removeEventListener('taskflow:unauthorized', expired));
</script>
<template>
  <f7-app name="TaskFlow" theme="md">
    <main class="secure">
      <header>
        <div class="brand"><b>✓</b> TaskFlow</div>
        <span v-if="auth.user">{{ auth.user.email }}</span>
      </header>
      <p v-if="!auth.ready">Перевірка сесії…</p>
      <SecureWorkspace v-else-if="auth.user" :key="auth.user.id" />
      <AuthPage v-else :notice="notice" @clear="notice = ''" />
    </main>
  </f7-app>
</template>
