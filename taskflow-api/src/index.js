// taskflow-api/src/index.js
import { handleApi } from './d1-api.js';

// Навчальний REST API для TaskFlow. Дані демонстраційні (без БД).
const DEMO_TASKS = [
  {
    id: 1,
    title: 'Підготувати макет інтерфейсу',
    description: 'Перевірити компоненти Framework7',
    status: 'done',
    priority: 'medium',
  },
  {
    id: 2,
    title: 'Реалізувати Kanban-дошку',
    description: 'Налаштувати колонки за статусами',
    status: 'progress',
    priority: 'high',
  },
  {
    id: 3,
    title: 'Перевірити роботу офлайн',
    description: 'Протестувати дані в IndexedDB',
    status: 'todo',
    priority: 'low',
  },
]
const STATUSES = ['todo', 'progress', 'done']
const PRIORITIES = ['low', 'medium', 'high']
const ALLOWED_ORIGINS = new Set([
  'http://localhost:5173',
  'http://127.0.0.1:5173',
])
function corsHeaders(origin) {
  const headers = {
    Vary: 'Origin',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '600',
  }
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers['Access-Control-Allow-Origin'] = origin
  }
  return headers
}

function jsonResponse(data, status, cors, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...cors,
      ...extraHeaders,
    },
  })
}
function methodNotAllowed(cors, allowed) {
  return jsonResponse(
    { error: 'Method Not Allowed', message: 'HTTP-метод не підтримується.' },
    405,
    cors,
    { Allow: allowed },
  )
}
function validateTask(payload) {
  const errors = {}
  const title = typeof payload.title === 'string' ? payload.title.trim() : ''
  const description =
  typeof payload.description === 'string' ? payload.description.trim() : ''
  const status = payload.status ?? 'todo'
  const priority = payload.priority ?? 'medium'
  if (title.length === 0 || title.length > 120) {
    errors.title = 'Назва повинна містити від 1 до 120 символів.'
  }
  if (description.length > 500) {
    errors.description = 'Опис не може перевищувати 500 символів.'
  }
  if (!STATUSES.includes(status)) {
    errors.status = 'Недопустимий статус завдання.'
  }
  if (!PRIORITIES.includes(priority)) {
    errors.priority = 'Недопустимий пріоритет завдання.'
  }
  return {
    errors,
    normalized: { title, description, status, priority },
  }
}

export default {
  async fetch(request, env) {
    return handleApi(request, env);
  },
};
