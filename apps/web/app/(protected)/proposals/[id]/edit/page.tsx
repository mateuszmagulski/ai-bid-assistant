import { notFound } from 'next/navigation';
import type { ProposalDTO, ProposalLineDTO } from '@repo/types';
import { getProposal, getProposalLines } from '../../../../../src/lib/proposals-api.server';
import { ProposalEditForm } from '../../../../../src/components/proposals/ProposalEditForm';
import { ApiError } from '../../../../../src/lib/api-client';

interface EditProposalPageProps {
  params: Promise<{ id: string }>;
}

export default async function EditProposalPage({ params }: EditProposalPageProps) {
  const { id } = await params;

  let proposal: ProposalDTO;
  let initialLines: ProposalLineDTO[];
  try {
    [proposal, initialLines] = await Promise.all([
      getProposal(id),
      getProposalLines(id),
    ]);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      notFound();
    }
    throw err;
  }

  return <ProposalEditForm proposal={proposal} initialLines={initialLines} />;
}
