<script setup>
import { ref, onMounted } from 'vue';
import { api } from '../services/secureApi.js';
import { useAuthStore } from '../stores/auth.js';
const emit = defineEmits(['back', 'logged-out']);
const auth = useAuthStore();
const kind = ref('tasks');
const rows = ref([]);
const projects = ref([]);
const editing = ref(null);
const title = ref('');
const status = ref('todo');
const priority = ref('medium');
const description = ref('');
const projectId = ref(null);
const error = ref('');
const busy = ref(false);
function reset() {
  editing.value = null;
  title.value = '';
  description.value = '';
  status.value = 'todo';
  priority.value = 'medium';
  projectId.value = null;
}
async function load() {
  rows.value = [];
  projects.value = await api('/projects');
  rows.value = kind.value === 'projects' ? projects.value : await api('/tasks');
}
async function run(action) {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    await action();
  } catch (e) {
    error.value =
      e.status === 409
        ? 'Спочатку видаліть або перенесіть завдання проєкту.'
        : 'Не вдалося виконати дію. Перевірте дані й підключення.';
  } finally {
    busy.value = false;
  }
}
function edit(row) {
  editing.value = row.id;
  title.value = row.title ?? row.name;
  description.value = row.description ?? '';
  status.value = row.status ?? 'todo';
  priority.value = row.priority ?? 'medium';
  projectId.value = row.project_id ?? null;
}
function save() {
  return run(async () => {
    const data =
      kind.value === 'projects'
        ? { name: title.value, description: description.value }
        : {
            title: title.value,
            description: description.value,
            status: status.value,
            priority: priority.value,
            project_id: projectId.value,
          };
    const base = `/${kind.value}`;
    await api(
      editing.value === null ? base : `${base}/${editing.value}`,
      editing.value === null ? 'POST' : 'PUT',
      data,
    );
    reset();
    await load();
  });
}
function remove(id) {
  return run(async () => {
    await api(`/${kind.value}/${id}`, 'DELETE');
    reset();
    await load();
  });
}
onMounted(() => run(load));
const states = {
  todo: 'Нове',
  in_progress: 'У роботі',
  done: 'Виконано',
};
const levels = { low: 'Низький', medium: 'Середній', high: 'Високий' };
function switchTo(value) {
  kind.value = value;
  reset();
  run(load);
}
</script>
<template>
  <section class="desk">
    <nav>
      <button :disabled="busy" @click="emit('back')">← На дошку</button>
      <button
        v-for="(label, value) in { tasks: 'Завдання', projects: 'Проєкти' }"
        :key="value"
        :aria-pressed="kind === value"
        :disabled="busy"
        @click="switchTo(value)"
      >
        {{ label }}
      </button>
      <button
        class="out"
        :disabled="busy"
        @click="
          run(async () => {
            await auth.logout();
            emit('logged-out');
          })
        "
      >
        Вийти
      </button>
    </nav>
    <p v-if="error" role="alert">{{ error }}</p>
    <div class="columns">
      <form class="tf-panel" @submit.prevent="save">
        <h2>
          {{
            editing
              ? 'Редагування'
              : kind === 'tasks'
                ? 'Нове завдання'
                : 'Новий проєкт'
          }}
        </h2>
        <label
          >Назва<input
            v-model.trim="title"
            required
            :maxlength="kind === 'tasks' ? 150 : 100"
        /></label>
        <label
          >Опис<textarea
            v-model="description"
            maxlength="2000"
            rows="2"
          ></textarea>
        </label>
        <template v-if="kind === 'tasks'">
          <label
            >Проєкт<select aria-label="Проєкт" v-model="projectId">
              <option :value="null">Без проєкту</option>
              <option v-for="p in projects" :key="p.id" :value="p.id">
                {{ p.name }}
              </option>
            </select></label
          >
          <div class="pair">
            <label
              >Статус<select aria-label="Статус" v-model="status">
                <option v-for="(label, k) in states" :key="k" :value="k">
                  {{ label }}
                </option>
              </select></label
            >
            <label
              >Пріоритет<select aria-label="Пріоритет" v-model="priority">
                <option v-for="(label, k) in levels" :key="k" :value="k">
                  {{ label }}
                </option>
              </select></label
            >
          </div>
        </template>
        <button class="primary" :disabled="busy || !title.trim()">
          {{ editing ? 'Зберегти' : 'Додати' }}
        </button>
        <button v-if="editing" type="button" @click="reset">Скасувати</button>
      </form>
      <section class="tf-list">
        <h2>
          {{ kind === 'tasks' ? 'Мої завдання' : 'Мої проєкти' }} ·
          {{ rows.length }}
        </h2>
        <p v-if="busy">Завантаження…</p>
        <div v-else-if="!rows.length && !error" class="tf-panel empty">
          {{ kind === 'tasks' ? 'Завдань поки немає' : 'Проєктів поки немає' }}
        </div>
        <article v-for="row in rows" :key="row.id" class="tf-panel">
          <small v-if="row.status">{{
            projects.find((p) => p.id === row.project_id)?.name || 'Без проєкту'
          }}</small>
          <h3>{{ row.title || row.name }}</h3>
          <p v-if="row.description">{{ row.description }}</p>
          <p v-if="row.status">
            <span class="badge14">{{ states[row.status] }}</span> Пріоритет ·
            {{ levels[row.priority] }}
          </p>
          <button :disabled="busy" @click="edit(row)">Редагувати</button>
          <button class="danger" :disabled="busy" @click="remove(row.id)">
            Видалити
          </button>
        </article>
      </section>
    </div>
  </section>
</template>
