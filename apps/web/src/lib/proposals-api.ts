import type {
  AddLineDTO,
  CreateProposalDTO,
  ProposalDTO,
  ProposalLineDTO,
  UpdateLineDTO,
  UpdateProposalDTO,
} from '@repo/types';
import { API_BASE_URL, ApiError } from './api-client';

/** Headers for requests that include a JSON body (POST, PATCH). */
function authHeaders(token: string): HeadersInit {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

/** Headers for requests that send no body (DELETE, GET). Omits Content-Type to avoid Fastify JSON body-parse errors. */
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

/**
 * Update an existing proposal header.
 * Must be called from a Client Component using a Clerk token from `useAuth().getToken()`.
 */
export async function updateProposal(
  id: string,
  data: UpdateProposalDTO,
  token: string,
): Promise<ProposalDTO> {
  const response = await fetch(`${API_BASE_URL}/proposals/${id}`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify(data),
  });
  await assertOk(response);
  return response.json() as Promise<ProposalDTO>;
}

/**
 * Set or clear the override price on an existing proposal line.
 * Pass `overridePrice: null` to revert to the snapshot base price.
 * Must be called from a Client Component using a Clerk token from `useAuth().getToken()`.
 */
export async function updateLineOverride(
  proposalId: string,
  lineId: string,
  data: UpdateLineDTO,
  token: string,
): Promise<ProposalLineDTO> {
  const response = await fetch(
    `${API_BASE_URL}/proposals/${proposalId}/lines/${lineId}`,
    {
      method: 'PATCH',
      headers: authHeaders(token),
      body: JSON.stringify(data),
    },
  );
  await assertOk(response);
  return response.json() as Promise<ProposalLineDTO>;
}

/**
 * Add a new line item to a proposal (snapshot copy from the rate card).
 * Must be called from a Client Component using a Clerk token from `useAuth().getToken()`.
 */
export async function addLine(
  proposalId: string,
  data: AddLineDTO,
  token: string,
): Promise<ProposalLineDTO> {
  const response = await fetch(`${API_BASE_URL}/proposals/${proposalId}/lines`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(data),
  });
  await assertOk(response);
  return response.json() as Promise<ProposalLineDTO>;
}

/**
 * Remove a line item from a proposal.
 * Must be called from a Client Component using a Clerk token from `useAuth().getToken()`.
 */
export async function removeLineItem(
  proposalId: string,
  lineId: string,
  token: string,
): Promise<void> {
  const response = await fetch(
    `${API_BASE_URL}/proposals/${proposalId}/lines/${lineId}`,
    {
      method: 'DELETE',
      headers: authOnlyHeaders(token),
    },
  );
  await assertOk(response);
}

/**
 * Permanently delete a proposal and all its line items.
 * Must be called from a Client Component using a Clerk token from `useAuth().getToken()`.
 * Corresponds to PROP-008-T2: "Delete proposal" button on the history page.
 */
export async function deleteProposal(id: string, token: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/proposals/${id}`, {
    method: 'DELETE',
    headers: authOnlyHeaders(token),
  });
  await assertOk(response);
}

/**
 * Duplicate an existing proposal (full copy, status reset to DRAFT).
 * Returns the newly created proposal so the caller can redirect to its edit page.
 * Must be called from a Client Component using a Clerk token from `useAuth().getToken()`.
 * Corresponds to PROP-009-T2: "Duplicate" button in the proposal history table.
 */
export async function duplicateProposal(id: string, token: string): Promise<ProposalDTO> {
  const response = await fetch(`${API_BASE_URL}/proposals/${id}/duplicate`, {
    method: 'POST',
    headers: authHeaders(token),
  });
  await assertOk(response);
  return response.json() as Promise<ProposalDTO>;
}
