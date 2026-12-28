const base = import.meta.env?.PROD ? '' : (
  import.meta.env?.VITE_API_URL
  || import.meta.env?.VITE_TASKFLOW_API_URL
  || (import.meta.env?.DEV ? 'http://localhost:8787' : '')
).replace(/\/$/, '');

async function request(path, method = 'GET', data) {
  const options = { method };
  if (data !== undefined) {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(data);
  }
  let response;
  try {
    response = await fetch(`${base}/api${path}`, options);
  } catch {
    throw new Error('Немає зв’язку із сервером. Перевірте підключення та натисніть «Оновити дані».');
  }
  if (response.status === 204) return null;
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error || `HTTP ${response.status}`);
  }
  return payload.data;
}

function resource(name) {
  const path = `/${name}`;
  const item = id => `${path}/${encodeURIComponent(id)}`;
  return {
    list: () => request(path),
    get: id => request(item(id)),
    create: data => request(path, 'POST', data),
    update: (id, data) => request(item(id), 'PUT', data),
    remove: id => request(item(id), 'DELETE'),
  };
}

export const projectsApi = resource('projects');
export const tasksApi = resource('tasks');
