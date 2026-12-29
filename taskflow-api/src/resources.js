import { HttpError, json, body, text } from './http.js';
const missing = () => new HttpError(404, 'Not found');
const fields = {
  projects: ['name', 'description'],
  tasks: ['title', 'description', 'status', 'priority', 'projectId'],
};
function output(row) {
  if (!row) throw missing();
  if ('projectId' in row) row.project_id = row.projectId;
  return row;
}
async function values(db, table, input, owner) {
  const desc = text(input.description ?? '', 2000, false);
  if (table === 'projects') return [text(input.name, 100), desc];
  const { status = 'todo', priority = 'medium' } = input;
  if (
    !['todo', 'in_progress', 'done'].includes(status) ||
    !['low', 'medium', 'high'].includes(priority)
  )
    throw new HttpError(400, 'Invalid status or priority');
  const project =
    'project_id' in input ? input.project_id : (input.projectId ?? null);
  if (project !== null) {
    if (typeof project !== 'string' || !project)
      throw new HttpError(400, 'Invalid project');
    if (
      !(await db
        .prepare('SELECT id FROM projects WHERE id=? AND owner_id=?')
        .bind(project, owner)
        .first())
    )
      throw missing();
  }
  return [text(input.title, 150), desc, status, priority, project];
}
export async function resourceRoute(req, db, path, owner) {
  const { method } = req;
  if (path === '/api/statistics' && method === 'GET')
    return json(
      (
        await db
          .prepare(
            'SELECT status,COUNT(*) AS count FROM tasks WHERE owner_id=? GROUP BY status',
          )
          .bind(owner)
          .all()
      ).results,
    );
  const match = path.match(/^\/api\/(tasks|projects)(?:\/([^/]+))?$/);
  if (!match) throw missing();
  const [, table, id] = match;
  const keys = fields[table];
  if (method === 'GET' && !id) {
    const q = new URL(req.url).searchParams,
      params = [owner];
    let sql = 'WHERE owner_id=?';
    if (table === 'tasks') {
      const status = q.get('status');
      if (status !== null) {
        if (!['todo', 'in_progress', 'done'].includes(status))
          throw new HttpError(400, 'Invalid status');
        sql += ' AND status=?';
        params.push(status);
      }
      if (q.get('q')) {
        sql += ' AND (title LIKE ? OR description LIKE ?)';
        params.push('%' + q.get('q') + '%', '%' + q.get('q') + '%');
      }
    }
    sql += ' ORDER BY createdAt DESC,id DESC';
    if (q.has('limit') || q.has('offset')) {
      const limit = q.get('limit') ?? '100',
        offset = q.get('offset') ?? '0';
      if (
        !/^\d+$/.test(limit) ||
        +limit > 100 ||
        !/^\d+$/.test(offset) ||
        !Number.isSafeInteger(+offset)
      )
        throw new HttpError(400, 'Invalid pagination');
      sql += ' LIMIT ? OFFSET ?';
      params.push(+limit, +offset);
    }
    const rows = await db
      .prepare('SELECT * FROM ' + table + ' ' + sql)
      .bind(...params)
      .all();
    return json(rows.results.map(output));
  }
  if (method === 'GET' && id)
    return json(
      output(
        await db
          .prepare('SELECT * FROM ' + table + ' WHERE id=? AND owner_id=?')
          .bind(id, owner)
          .first(),
      ),
    );
  if ((method === 'POST' && !id) || (method === 'PUT' && id)) {
    const data = await values(db, table, await body(req), owner);
    const now = new Date().toISOString();
    if (!id) {
      const names = ['id', 'owner_id', 'createdAt', 'updatedAt', ...keys];
      const row = await db
        .prepare(
          `INSERT INTO ${table} (${names.join()}) VALUES (${names.map(() => '?').join()}) RETURNING *`,
        )
        .bind(crypto.randomUUID(), owner, now, now, ...data)
        .first();
      return json(output(row), 201);
    }
    const row = await db
      .prepare(
        `UPDATE ${table} SET ${keys.map((k) => k + '=?').join()},updatedAt=? WHERE id=? AND owner_id=? RETURNING *`,
      )
      .bind(...data, now, id, owner)
      .first();
    return json(output(row));
  }
  if (method === 'DELETE' && id) {
    const guard =
      table === 'projects'
        ? ' AND NOT EXISTS (SELECT 1 FROM tasks WHERE projectId=projects.id)'
        : '';
    const result = await db
      .prepare('DELETE FROM ' + table + ' WHERE id=? AND owner_id=?' + guard)
      .bind(id, owner)
      .run();
    if (!result.meta.changes) {
      if (
        guard &&
        (await db
          .prepare('SELECT id FROM projects WHERE id=? AND owner_id=?')
          .bind(id, owner)
          .first())
      )
        throw new HttpError(409, 'Project is not empty');
      throw missing();
    }
    return json({ ok: true });
  }
  throw new HttpError(405, 'Method not allowed');
}
