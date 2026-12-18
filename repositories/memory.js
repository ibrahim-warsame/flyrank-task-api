// In-memory storage (BE-01): an array that lives only as long as the process.
// Kept as a third implementation of the same repository interface.
const SEED_TASKS = [
  { id: 1, title: "Read the BE-01 brief", done: true },
  { id: 2, title: "Build the CRUD endpoints", done: false },
  { id: 3, title: "Publish to GitHub", done: false },
];

function createMemoryRepository() {
  let tasks = SEED_TASKS.map((t) => ({ ...t }));
  const copy = (t) => (t ? { ...t } : null);

  return {
    name: "memory",

    async list({ done, search } = {}) {
      let result = tasks;
      if (done !== undefined) result = result.filter((t) => t.done === done);
      if (search) {
        const needle = search.toLowerCase();
        result = result.filter((t) => t.title.toLowerCase().includes(needle));
      }
      return result.map(copy);
    },

    async get(id) {
      return copy(tasks.find((t) => t.id === id));
    },

    async create(title) {
      const id = tasks.length ? Math.max(...tasks.map((t) => t.id)) + 1 : 1;
      const task = { id, title, done: false };
      tasks.push(task);
      return copy(task);
    },

    async update(id, { title, done }) {
      const task = tasks.find((t) => t.id === id);
      if (!task) return null;
      if (title !== undefined) task.title = title;
      if (done !== undefined) task.done = done;
      return copy(task);
    },

    async remove(id) {
      const before = tasks.length;
      tasks = tasks.filter((t) => t.id !== id);
      return tasks.length < before;
    },

    async reset() {
      tasks = SEED_TASKS.map((t) => ({ ...t }));
      return tasks.map(copy);
    },

    async stats() {
      const done = tasks.filter((t) => t.done).length;
      return { total: tasks.length, done, open: tasks.length - done };
    },

    async close() {},
  };
}

module.exports = { createMemoryRepository };
