import type {
  ServiceItemDTO,
  CreateServiceItemDTO,
  UpdateServiceItemDTO,
} from '@repo/types';
import { API_BASE_URL, ApiError } from './api-client';

/**
 * Fetch all service items for the authenticated user.
 * Must be called from a Client Component using a Clerk token from `useAuth().getToken()`.
 */
export async function listServiceItems(token: string): Promise<ServiceItemDTO[]> {
  const response = await fetch(`${API_BASE_URL}/rate-card`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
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
  return response.json() as Promise<ServiceItemDTO[]>;
}

/** Headers for requests that include a JSON body (POST, PATCH). */
function authHeaders(token: string): HeadersInit {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

/** Headers for requests that send no body (DELETE). Omits Content-Type to avoid Fastify JSON body-parse errors. */
function authOnlyHeaders(token: string): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
  };
}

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
    headers: authOnlyHeaders(token),
  });
  await assertOk(response);
  return response.json() as Promise<ServiceItemDTO>;
}
