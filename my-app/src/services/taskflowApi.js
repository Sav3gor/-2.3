// taskflow/src/services/taskflowApi.js
// Окремий клієнт HTTP API. Pinia та IndexedDB поки не змінюємо.
const API_BASE_URL =
  import.meta.env?.VITE_TASKFLOW_API_URL ?? (import.meta.env?.PROD ? '' : 'http://localhost:8787')

export async function apiRequest(path, { timeout = 8000, ...options } = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
    })
    const data = await response.json()
    if (!response.ok) {
      const error = new Error(data?.message || data?.error || 'Помилка API')
      error.status = response.status
      error.details = data
      throw error
    }

    return data
  } catch (error) {
    if (controller.signal.aborted) throw new Error('Перевищено час очікування API.')
    throw error
  } finally {
    clearTimeout(timer)
  }
}
export function getStats() {
  return apiRequest('/api/stats')
}
export function getHealth() {
  return apiRequest('/api/health')
}

export function getTasks({ status, search, priority, limit, offset } = {}) {
  const params = new URLSearchParams()
  for (const [key,value] of Object.entries({status,q:search,priority,limit,offset})) {
    if (value != null && value !== '') params.set(key,value)
  }
  const query = params.toString()
  return apiRequest(`/api/tasks${query ? `?${query}` : ''}`)
}
export function getTask(id) {
  return apiRequest(`/api/tasks/${encodeURIComponent(id)}`)
}
export function validateTask(task) {
  return apiRequest('/api/tasks/validate', {
    method: 'POST',
    body: JSON.stringify(task),
  })
}
