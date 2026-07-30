import { API_URL } from './config';

async function request(path, options) {
  const res = await fetch(`${API_URL}${path}`, options);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'つうしんエラー');
  return body;
}

export const fetchState = () => request('/api/state');
export const fetchPosts = () => request('/api/posts');
export const fetchHistory = () => request('/api/history');
export const submitPost = (name, text) =>
  request('/api/posts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, text }),
  });
