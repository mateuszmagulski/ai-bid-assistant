import type { ProposalDTO } from '@repo/types';
import { apiFetch } from './api-server';

export async function getProposal(id: string): Promise<ProposalDTO> {
  return apiFetch<ProposalDTO>(`/proposals/${id}`);
}
