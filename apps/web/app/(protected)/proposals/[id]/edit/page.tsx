import { notFound } from 'next/navigation';
import type { ProposalDTO } from '@repo/types';
import { apiFetch } from '../../../../../src/lib/api-server';
import { ProposalEditForm } from '../../../../../src/components/proposals/ProposalEditForm';
import { ApiError } from '../../../../../src/lib/api-client';

interface EditProposalPageProps {
  params: Promise<{ id: string }>;
}

export default async function EditProposalPage({ params }: EditProposalPageProps) {
  const { id } = await params;

  let proposal: ProposalDTO;
  try {
    proposal = await apiFetch<ProposalDTO>(`/proposals/${id}`);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      notFound();
    }
    throw err;
  }

  return <ProposalEditForm proposal={proposal} />;
}
