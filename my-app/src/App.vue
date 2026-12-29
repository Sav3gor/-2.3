<script setup>
import { ref, onMounted, onUnmounted } from 'vue';
import { useAuthStore } from './stores/auth';
import AuthPage from './pages/AuthPage.vue';
import KanbanPage from './pages/KanbanPage.vue';
import SecureWorkspace from './pages/SecureWorkspace.vue';
import './css/secure.css';
const auth = useAuthStore();
const notice = ref('');
const retry = ref(false);
const forms = ref(false);
function expired() {
  forms.value = false;
  auth.reset();
  notice.value = 'Сесія завершилась. Увійдіть знову.';
}
onMounted(() => {
  restore();

  window.addEventListener('taskflow:unauthorized', expired);
});
async function restore() {
  retry.value = false;
  auth.ready = false;
  notice.value = '';
  try {
    await auth.restore();
  } catch {
    retry.value = true;
  }
}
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
      <section v-else-if="retry" class="tf-panel access">
        <h2>Потрібне підключення</h2>
        <p>Відновіть зв’язок, щоб перевірити сесію та відкрити дошку.</p>
        <button class="primary" @click="restore">Повторити</button>
      </section>
      <template v-else-if="auth.user">
        <SecureWorkspace
          v-if="forms"
          :key="auth.user.id"
          @back="forms = false"
          @logged-out="forms = false"
        />
        <KanbanPage
          v-else
          :owner="auth.user.id"
          :key="auth.user.id"
          @manage="forms = true"
        />
      </template>
      <AuthPage v-else :notice="notice" @clear="notice = ''" />
    </main>
  </f7-app>
</template>
