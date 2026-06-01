import { auth } from '@clerk/nextjs/server';

/**
 * Base URL of the Fastify API.
 * Exported separately for client components that manage their own token fetching.
 */
export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? '';

/**
 * Typed error thrown when the API responds with a 4xx or 5xx status code.
 */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: unknown,
    message?: string,
  ) {
    super(message ?? `API request failed with status ${status}`);
    this.name = 'ApiError';
  }
}

/**
 * Server-side fetch utility that forwards the Clerk JWT to the Fastify API.
 * Must only be called from Next.js server components or server actions.
 */
export async function apiFetch<T = unknown>(
  path: string,
  options?: RequestInit,
): Promise<T> {
  const { getToken } = await auth();
  const token = await getToken();

  const headers = new Headers(options?.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const url = `${API_BASE_URL}${path}`;
  const response = await fetch(url, { ...options, headers });

  if (!response.ok) {
    let body: unknown;
    const contentType = response.headers.get('content-type') ?? '';
    try {
      body = contentType.includes('application/json')
        ? await response.json()
        : await response.text();
    } catch {
      body = null;
    }
    throw new ApiError(response.status, body);
  }

  const responseContentType = response.headers.get('content-type') ?? '';
  if (responseContentType.includes('application/json')) {
    return response.json() as Promise<T>;
  }

  return response.text() as unknown as Promise<T>;
}
