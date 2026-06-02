import type { CreateProposalDTO, ProposalDTO } from '@repo/types';
import { API_BASE_URL, ApiError } from './api-client';

function authHeaders(token: string): HeadersInit {
  return {
    'Content-Type': 'application/json',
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
