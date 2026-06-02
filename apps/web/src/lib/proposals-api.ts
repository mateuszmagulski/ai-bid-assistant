import type { CreateProposalDTO, ProposalDTO } from '@repo/types';
import { apiFetch, API_BASE_URL, ApiError } from './api-client';

// ---------------------------------------------------------------------------
// Server-side functions (Next.js Server Components / Server Actions)
// These call apiFetch which reads the Clerk JWT via `auth()` from the server.
// ---------------------------------------------------------------------------

/**
 * Fetch a single proposal by ID.
 * Must be called from a Next.js server component or server action.
 */
export async function getProposal(id: string): Promise<ProposalDTO> {
  return apiFetch<ProposalDTO>(`/proposals/${id}`);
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
 * Create a new proposal with status DRAFT.
 * Must be called from a Client Component using a Clerk token from `useAuth().getToken()`.
 */
export async function createProposal(
  data: CreateProposalDTO,
  token: string,
): Promise<ProposalDTO> {
  const response = await fetch(`${API_BASE_URL}/proposals`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(data),
  });
  await assertOk(response);
  return response.json() as Promise<ProposalDTO>;
}
