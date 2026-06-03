import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ProposalWithLinesDTO } from '@repo/types';
import { getProposalFull } from '../../../../../src/lib/proposals-api.server';
import { ProposalTemplate } from '../../../../../src/components/proposals/ProposalTemplate';
import { ExportPdfButton } from '../../../../../src/components/proposals/ExportPdfButton';
import { ApiError } from '../../../../../src/lib/api-client';

interface PreviewProposalPageProps {
  params: Promise<{ id: string }>;
}

export default async function PreviewProposalPage({ params }: PreviewProposalPageProps) {
  const { id } = await params;

  let proposal: ProposalWithLinesDTO;
  try {
    proposal = await getProposalFull(id);
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 404) {
        notFound();
      }
      if (err.status === 403) {
        return (
          <div className="flex min-h-screen items-center justify-center bg-gray-50">
            <div className="rounded-lg bg-white p-8 shadow-md text-center max-w-md">
              <h1 className="text-2xl font-bold text-gray-900 mb-2">Access Denied</h1>
              <p className="text-gray-600 mb-6">
                You do not have permission to view this proposal.
              </p>
              <Link
                href="/proposals"
                className="inline-flex items-center rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
              >
                Back to Proposals
              </Link>
            </div>
          </div>
        );
      }
    }
    throw err;
  }

  return (
    <div className="min-h-screen bg-gray-100 py-8">
      {/* ── Action bar ── */}
      <div className="mx-auto max-w-4xl mb-6 flex items-center justify-between px-4">
        <Link
          href={`/proposals/${id}/edit`}
          className="inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50"
        >
          &larr; Edit
        </Link>

        <ExportPdfButton proposalId={id} clientName={proposal.clientName} date={proposal.date} />
      </div>

      {/* ── Proposal preview ── */}
      <div className="mx-auto max-w-4xl px-4">
        <div className="rounded-lg bg-white shadow-lg overflow-hidden">
          <ProposalTemplate proposal={proposal} />
        </div>
      </div>
    </div>
  );
}
