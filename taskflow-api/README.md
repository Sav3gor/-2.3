# TaskFlow • КП 2-13

Збережіть сусідні каталоги my-app і taskflow-api. У кожному виконайте npm install та npm run dev в окремому терміналі. У taskflow-api команда npm test перевіряє обробник напряму, а API_URL=http://localhost:8787 npm test перевіряє запущений сервер. Потрібен Node.js 24+.

Базова адреса http://localhost:8787. У Vite її можна змінити через VITE_TASKFLOW_API_URL.

- GET /api/health → {"status":"ok","service":"taskflow-api"}
- GET /api/tasks → data (масив) та total (кількість після фільтрації до пагінації). Параметри status (todo, progress, done), priority (low, medium, high), q (частина назви або опису), limit та offset (цілі невід’ємні). GET /api/tasks?q=kanban&priority=high повертає запис 2.
- GET /api/tasks/1 → об’єкт data з id 1. Невідомий ID або шлях дає 404.
- GET /api/stats → {"total":3,"todo":1,"progress":1,"done":1}
- POST /api/tasks/validate приймає application/json. Назва має містити 1–120 символів, опис до 500. Збереження немає.

```json
{"title":" REST "}
```
Відповідь 200
```json
{"valid":true,"normalized":{"title":"REST","description":"","status":"todo","priority":"medium"},"message":"Дані перевірено. Збереження до D1 буде в роботі № 10."}
```

400 означає пошкоджений JSON або неправильну структуру, 405 — непідтримуваний метод, 422 — невірні поля чи фільтри. OPTIONS повертає 204 для localhost або 127.0.0.1 на порту 5173 через HTTP і 403 для стороннього Origin.

У Google Chrome відкрийте http://localhost:5173, DevTools → Network, потім Console. Виконайте по черзі.

```js
const api = await import('/src/services/taskflowApi.js')
await api.getHealth()
await api.getTasks()
await api.getTasks({status:'done'})
await api.getTask(1)
await api.validateTask({title:'REST'})
await api.validateTask({title:''}).catch(e=>console.log(e.status,e.details))
await api.getStats()
```

Зафіксуйте термінал Wrangler, відповіді GET, Network → validate → Headers, Payload та Response для 200 і 422. Перевірте OPTIONS перед першим POST. Локальні завдання мають залишитися без змін.
