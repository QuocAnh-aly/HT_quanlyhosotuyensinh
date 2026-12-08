const TOKEN_KEY = 'mta_tsqs_token_v1';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const getToken = () => sessionStorage.getItem(TOKEN_KEY);

export function setToken(token: string | null) {
  if (token) sessionStorage.setItem(TOKEN_KEY, token);
  else sessionStorage.removeItem(TOKEN_KEY);
}

async function request<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Không kết nối được máy chủ API.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null) {
    const fallback =
      res.status === 404
        ? 'Máy chủ API là bản cũ, chưa có chức năng này. Hãy tắt và chạy lại "npm run api".'
        : 'Không kết nối được máy chủ API (đã chạy "npm run api" chưa?).';
    throw new ApiError(res.status, data?.error ?? fallback);
  }
  return data as T;
}

export const apiGet = <T>(path: string) => request<T>('GET', path);
export const apiPost = <T = unknown>(path: string, body?: unknown) => request<T>('POST', path, body);
