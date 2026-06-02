import type {
  ServiceItemDTO,
  CreateServiceItemDTO,
  UpdateServiceItemDTO,
} from '@repo/types';
import { apiFetch, API_BASE_URL, ApiError } from './api-client';

// ---------------------------------------------------------------------------
// Server-side functions (Next.js Server Components / Server Actions)
// These call apiFetch which reads the Clerk JWT via `auth()` from the server.
// ---------------------------------------------------------------------------

/**
 * List all service items for the authenticated user.
 * Must be called from a Next.js server component or server action.
 */
export async function listServiceItems(): Promise<ServiceItemDTO[]> {
  return apiFetch<ServiceItemDTO[]>('/rate-card');
}

// ---------------------------------------------------------------------------
// Client-side helpers
// These accept a Clerk token string obtained via `useAuth().getToken()` and
// use the native fetch API so they can be called from Client Components.
// ---------------------------------------------------------------------------

/**
 * Build headers for an authenticated client-side request.
 */
function authHeaders(token: string): HeadersInit {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

/**
 * Assert the response is OK; throw an ApiError otherwise.
 */
async function assertOk(response: Response): Promise<void> {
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
}

/**
 * Create a new service item.
 * Must be called from a Client Component using a Clerk token from `useAuth().getToken()`.
 */
export async function createServiceItem(
  data: CreateServiceItemDTO,
  token: string,
): Promise<ServiceItemDTO> {
  const response = await fetch(`${API_BASE_URL}/rate-card`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(data),
  });
  await assertOk(response);
  return response.json() as Promise<ServiceItemDTO>;
}

/**
 * Update an existing service item.
 * Must be called from a Client Component using a Clerk token from `useAuth().getToken()`.
 */
export async function updateServiceItem(
  id: string,
  data: UpdateServiceItemDTO,
  token: string,
): Promise<ServiceItemDTO> {
  const response = await fetch(`${API_BASE_URL}/rate-card/${id}`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify(data),
  });
  await assertOk(response);
  return response.json() as Promise<ServiceItemDTO>;
}

/**
 * Soft-delete a service item by setting `active: false`.
 * Must be called from a Client Component using a Clerk token from `useAuth().getToken()`.
 */
export async function deactivateServiceItem(
  id: string,
  token: string,
): Promise<ServiceItemDTO> {
  const response = await fetch(`${API_BASE_URL}/rate-card/${id}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
  await assertOk(response);
  return response.json() as Promise<ServiceItemDTO>;
}
