const api = process.env.API_URL ?? 'http://127.0.0.1:4000/api/v1';

async function request(path, init = {}) {
  const response = await fetch(`${api}${path}`, init);
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status} ${JSON.stringify(body)}`);
  return body;
}

const health = await request('/health');
if (health.status !== 'ok') throw new Error('Health check não informou estado ok.');

const login = await request('/auth/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    identifier: process.env.SEED_ADMIN_EMAIL ?? 'admin@sme.local',
    password: process.env.SEED_ADMIN_PASSWORD ?? 'AdminSME!2026Local',
  }),
});
if (!login.accessToken) throw new Error('Login administrativo não devolveu access token.');

const headers = { authorization: `Bearer ${login.accessToken}` };
const users = await request('/users?limit=1', { headers });
if (!Array.isArray(users.items)) throw new Error('Lista de utilizadores inválida.');

const services = await request('/services');
if (!Array.isArray(services)) throw new Error('Catálogo de serviços inválido.');

const posts = await request('/posts');
if (!Array.isArray(posts)) throw new Error('Catálogo de postos inválido.');

console.log(JSON.stringify({ health: health.status, login: 'ok', users: users.total, services: services.length, posts: posts.length }, null, 2));
