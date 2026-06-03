import type { ProposalDTO, ProposalLineDTO, ProposalWithLinesDTO } from '@repo/types';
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
