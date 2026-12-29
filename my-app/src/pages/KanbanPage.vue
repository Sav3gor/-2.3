<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { readBoard, enqueue, settle } from '../services/boardDb';
import { syncBoard } from '../services/syncBoard';
import { isStatusConflict } from '../services/statusConflict';
import { session } from '../services/secureApi';
import { useAuthStore } from '../stores/auth';
const { owner } = defineProps({ owner: { type: String, required: true } });
defineEmits(['manage']);
const auth = useAuthStore();
const token = session.get();
const labels = { todo: 'Нові', in_progress: 'У роботі', done: 'Виконано' };
const board = ref({ cards: [], pending: [] });
const online = ref(navigator.onLine),
  busy = ref(false),
  error = ref('');
const channel = new BroadcastChannel('taskflow-board-' + owner);
const issues = computed(() => board.value.pending.filter((e) => e.issue));
const conflictCount = computed(() => board.value.pending.filter(isStatusConflict).length);
const columns = computed(() => {
  const edits = new Map(board.value.pending.map((e) => [e.taskId, e]));
  const groups = { todo: [], in_progress: [], done: [] };
  for (const card of board.value.cards) {
    const edit = edits.get(card.id);
    const status = edit && !edit.issue ? edit.status : card.status;
    groups[status].push({ ...card, edit });
  }
  return groups;
});
async function refresh() {
  board.value = await readBoard(owner);
}
function warn() {
  error.value =
    'Не вдалося оновити дошку. Перевірте мережу та повторіть синхронізацію.';
}
channel.onmessage = () => refresh().catch(warn);
let active = true;
async function run(action) {
  if (busy.value || !active) return;
  busy.value = true;
  error.value = '';
  try {
    await action();
  } catch {
    warn();
  } finally {
    busy.value = false;
  }
}
async function reload() {
  await refresh();
  if (!navigator.onLine || !active || session.get() !== token) return;
  await syncBoard(owner, token);
  await refresh();
  if (active) channel.postMessage('updated');
}
function sync() {
  return run(reload);
}
function connection() {
  online.value = navigator.onLine;
  if (online.value) sync();
}
function move(card, event) {
  const status = event.target.value;
  event.target.value = card.status;
  return run(async () => {
    try {
      await enqueue(owner, card, status);
    } catch (e) {
      await refresh();
      if (e.name !== 'ConstraintError') throw e;
    }
    if (active) channel.postMessage('updated');
    await reload();
  });
}
function accept(edit) {
  return run(async () => {
    await settle(owner, [{ edit }]);
    if (active) channel.postMessage('updated');
    await refresh();
  });
}
onMounted(() => {
  window.addEventListener('online', connection);
  window.addEventListener('offline', connection);
  sync();
});
onUnmounted(() => {
  active = false;
  channel.close();
  window.removeEventListener('online', connection);
  window.removeEventListener('offline', connection);
});
</script>
<template>
  <section class="board">
    <nav>
      <button
        class="primary"
        :disabled="busy || !online"
        @click="$emit('manage')"
      >
        Завдання і проєкти
      </button>
      <button :disabled="busy || !online" @click="sync">Синхронізувати</button>
      <button
        class="out"
        :disabled="busy || !online"
        @click="run(() => auth.logout())"
      >
        Вийти
      </button>
    </nav>
    <div class="summary">
      <h1>Моя дошка</h1>
      <div aria-live="polite">
        <span :class="{ offline: !online }">{{
          online ? 'Онлайн' : 'Офлайн'
        }}</span>
        <strong>Черга: {{ board.pending.length }}</strong>
        <strong :class="{ conflicts: conflictCount > 0 }">Конфлікти: {{ conflictCount }}</strong>
        <small v-if="busy">Оновлення…</small>
      </div>
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
    <div v-for="edit in issues" :key="edit.key" class="issue" role="alert">
      <div>
        <strong>{{ edit.issue }}</strong
        ><br />{{ edit.title }} · Ваш вибір: {{ labels[edit.status] }}
      </div>
      <button :disabled="busy" @click="accept(edit)">
        {{
          isStatusConflict(edit)
            ? 'Прийняти стан сервера'
            : 'Прибрати зміну'
        }}
      </button>
    </div>
    <p v-if="!online">
      Зміни статусу збережуться на цьому пристрої до відновлення зв’язку.
    </p>
    <div class="lanes">
      <section
        v-for="(name, status) in labels"
        :key="status"
        class="lane"
        :data-status="status"
      >
        <h2>
          {{ name }} <small>{{ columns[status].length }}</small>
        </h2>
        <article
          v-for="card in columns[status]"
          :key="card.id"
          class="tf-panel"
        >
          <small>Версія {{ card.status_version }}</small>
          <span v-if="card.edit && !card.edit.issue" class="waiting"
            >Очікує</span
          >
          <h3>{{ card.title }}</h3>
          <label
            >Статус<select
              aria-label="Статус"
              :value="status"
              :disabled="busy || !!card.edit"
              @change="move(card, $event)"
            >
              <option v-for="(label, key) in labels" :value="key" :key="key">
                {{ key === 'todo' ? 'Нове' : label }}
              </option>
            </select></label
          >
        </article>
        <p v-if="!columns[status].length" class="vacant">Немає завдань</p>
      </section>
    </div>
    <details v-if="board.pending.length">
      <summary>Черга змін · IndexedDB</summary>
      <div v-for="item in board.pending" :key="item.key" class="record">
        <strong>taskflow-board-v12 / outbox</strong>
        <div v-for="(value, key) in item" :key="key">
          <code>{{ key }}</code> {{ value ?? '—' }}
        </div>
      </div>
    </details>
  </section>
</template>
<style scoped>
.summary,
.board .issue,
.lane h2 {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.summary {
  margin: 30px 0 20px;
}
.summary h1 {
  margin: 0;
}
.summary > div { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
.summary .conflicts { color: #954100; }
.summary span,
.waiting {
  font-weight: 600;
  background: #d7efe5;
  color: #135942;
  border-radius: 18px;
  padding: 5px 11px;
  font-size: 14px;
  margin-right: 10px;
}
.summary .offline,
.waiting {
  background: #ffebc4;
  color: #854708;
}
.lanes {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}
.lane {
  padding: 16px;
  background: #e4ebf2;
  border-radius: 15px;
  min-height: 245px;
}
.lane h2 {
  font-size: 17px;
  justify-content: start;
}
.lane h2:before {
  content: '';
  width: 10px;
  height: 10px;
  background: #7087a4;
  border-radius: 50%;
}
.lane:nth-child(2) h2:before {
  background: #367ceb;
}
.lane:last-child h2:before {
  background: #009572;
}
.lane h2 small {
  margin-left: auto;
  background: #fff;
  padding: 2px 9px;
  border-radius: 12px;
}
.lane article {
  padding: 17px;
  overflow-wrap: anywhere;
}
.lane label {
  margin-bottom: 0;
}
.waiting {
  float: right;
  font-size: 12px;
  margin: 0;
}
.vacant {
  text-align: center;
  color: #546b83;
  padding: 20px 0;
  font-size: 14px;
}
.board .issue {
  background: #fff1d7;
  color: #733c00;
  padding: 16px;
  border-radius: 12px;
  margin: 12px 0;
  overflow-wrap: anywhere;
}
.issue button {
  width: auto;
  background: #804405;
  color: white;
}
details {
  margin: 20px 0;
  overflow-wrap: anywhere;
}
summary {
  cursor: pointer;
  color: #006467;
  font-weight: 600;
}
.record {
  background: white;
  padding: 16px;
  line-height: 1.7;
  border-radius: 12px;
  margin-top: 10px;
  font-size: 14px;
}
.record code {
  display: inline-block;
  min-width: 84px;
  color: #456;
}
@media (max-width: 760px) {
  .lanes {
    grid-template-columns: 1fr;
  }
  .lane {
    min-height: 0;
  }
  .vacant {
    margin: 0;
    padding: 0;
  }
}
</style>
