const defaultApiUrl = import.meta.env.DEV
  ? 'http://localhost:4000/api'
  : 'https://book-storebackend-git-main-aman-samrajs-projects.vercel.app/api';
const API_URL = (import.meta.env.VITE_API_URL || defaultApiUrl).replace(/\/+$/, '');

export async function apiFetch(path, options = {}) {
  const response = await fetch(`${API_URL}${path.startsWith('/') ? path : `/${path}`}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  const payload = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.message || `Request failed (${response.status})`);
  return payload;
}

export { API_URL };
