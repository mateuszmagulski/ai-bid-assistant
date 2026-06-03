import type { ProposalDTO, ProposalLineDTO, ProposalSummaryDTO, ProposalWithLinesDTO } from '@repo/types';
import { apiFetch } from './api-server';

export async function getProposal(id: string): Promise<ProposalDTO> {
  return apiFetch<ProposalDTO>(`/proposals/${id}`);
}

export async function getProposalLines(id: string): Promise<ProposalLineDTO[]> {
  return apiFetch<ProposalLineDTO[]>(`/proposals/${id}/lines`);
}

export async function getProposalFull(id: string): Promise<ProposalWithLinesDTO> {
  return apiFetch<ProposalWithLinesDTO>(`/proposals/${id}/full`);
}

/**
 * Fetch the authenticated user's proposal list for the history page.
 * Server-side only — uses the `apiFetch` utility that forwards the Clerk JWT.
 * Throws `ApiError` (non-200 response) so a server component can catch it with
 * an error boundary or a try/catch.
 */
export async function listProposals(): Promise<ProposalSummaryDTO[]> {
  return apiFetch<ProposalSummaryDTO[]>('/proposals');
}
