import Link from 'next/link';
import { listProposals } from '../../../src/lib/proposals-api.server';
import { ProposalHistoryTable } from '../../../src/components/proposals/ProposalHistoryTable';

export const metadata = {
  title: 'Proposals',
};

export default async function ProposalsPage() {
  const proposals = await listProposals();

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      {/* Page header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Proposals</h1>
          <p className="mt-1 text-sm text-gray-500">
            All your proposals, most recent first.
          </p>
        </div>
        <Link
          href="/proposals/new"
          className="rounded bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          New proposal
        </Link>
      </div>

      {/* Content */}
      <div className="rounded-lg border border-gray-200 bg-white px-6 py-6 shadow-sm">
        {proposals.length === 0 ? (
          <div className="flex flex-col items-center py-12 text-center">
            <p
              className="text-base text-gray-500"
              data-testid="empty-state-message"
            >
              No proposals yet — create your first one.
            </p>
            <Link
              href="/proposals/new"
              className="mt-4 rounded bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Create proposal
            </Link>
          </div>
        ) : (
          <ProposalHistoryTable initialProposals={proposals} />
        )}
      </div>
    </main>
  );
}
