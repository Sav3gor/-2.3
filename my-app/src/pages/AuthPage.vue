<script setup>
import { ref } from 'vue';
import { useAuthStore } from '../stores/auth';
defineProps({ notice: String });
const emit = defineEmits(['clear']);
const auth = useAuthStore(),
  register = ref(false),
  email = ref(''),
  password = ref(''),
  busy = ref(false),
  error = ref('');
function change() {
  register.value = !register.value;
  password.value = error.value = '';
  emit('clear');
}
async function submit() {
  if (busy.value) return;
  emit('clear');
  busy.value = true;
  try {
    await auth.authenticate(
      register.value ? 'register' : 'login',
      email.value,
      password.value,
    );
  } catch (e) {
    error.value =
      {
        400: 'Перевірте пошту та довжину пароля.',
        401: 'Неправильна пошта або пароль.',
        409: 'Цю пошту вже зареєстровано.',
        429: 'Забагато спроб. Повторіть через хвилину.',
      }[e.status] || 'Не вдалося підключитися до сервера.';
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <form class="tf-panel access" @submit.prevent="submit">
    <h1>{{ register ? 'Реєстрація' : 'Вхід у TaskFlow' }}</h1>
    <p v-if="notice || error" role="alert">{{ error || notice }}</p>
    <label
      >Електронна пошта<input
        v-model.trim="email"
        type="email"
        required
        autocomplete="email"
        maxlength="254"
        placeholder="name@example.com"
    /></label>
    <label
      >Пароль<input
        v-model="password"
        type="password"
        required
        minlength="12"
        maxlength="128"
        :autocomplete="register ? 'new-password' : 'current-password'"
        placeholder="Від 12 до 128 символів"
    /></label>
    <small v-if="register"
      >Для навчання використайте окремий тестовий пароль.</small
    >
    <button class="primary" :disabled="busy">
      {{ busy ? 'Зачекайте…' : register ? 'Створити акаунт' : 'Увійти' }}
    </button>
    <button type="button" @click="change" :disabled="busy">
      {{ register ? 'Уже є акаунт? Увійти' : 'Зареєструватися' }}
    </button>
  </form>
</template>
