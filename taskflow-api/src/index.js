import { changeStatus } from './status.js';
import { HttpError, json } from './http.js';
import { authRoute, currentUser } from './auth.js';
import { resourceRoute } from './resources.js';
export default {
  async fetch(request, { DB }) {
    try {
      const path = new URL(request.url).pathname;
      if (path === '/api/health' && request.method === 'GET') {
        await DB.prepare('SELECT 1 FROM users LIMIT 1').first();
        return json({ ok: true, database: 'connected' });
      }
      if (path.startsWith('/api/auth/'))
        return await authRoute(request, DB, path);
      const user = await currentUser(request, DB);
      const card = path.match(/^[/]api[/]tasks[/]([^/]+)[/]status$/);
      if (card) return await changeStatus(request, DB, card[1], user.id);
      return await resourceRoute(request, DB, path, user.id);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error('Request failed', e.name);
      return json({ error: 'Internal server error' }, 500);
    }
  },
};
