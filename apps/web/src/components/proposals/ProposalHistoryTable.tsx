'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@clerk/nextjs';
import type { ProposalSummaryDTO, ProposalStatus } from '@repo/types';
import { deleteProposal, duplicateProposal } from '../../lib/proposals-api';
import { ApiError } from '../../lib/api-client';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ProposalHistoryTableProps {
  initialProposals: ProposalSummaryDTO[];
}

// ---------------------------------------------------------------------------
// Status badge
// ---------------------------------------------------------------------------

const STATUS_STYLES: Record<ProposalStatus, string> = {
  DRAFT: 'bg-gray-100 text-gray-700',
  SENT: 'bg-blue-100 text-blue-700',
  ACCEPTED: 'bg-green-100 text-green-700',
  REJECTED: 'bg-red-100 text-red-700',
  EXPIRED: 'bg-orange-100 text-orange-700',
};

const STATUS_LABELS: Record<ProposalStatus, string> = {
  DRAFT: 'Draft',
  SENT: 'Sent',
  ACCEPTED: 'Accepted',
  REJECTED: 'Rejected',
  EXPIRED: 'Expired',
};

function StatusBadge({ status }: { status: ProposalStatus }) {
  const style = STATUS_STYLES[status] ?? 'bg-gray-100 text-gray-700';
  const label = STATUS_LABELS[status] ?? status;
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${style}`}
    >
      {label}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Formatters
// ---------------------------------------------------------------------------

const dateFormatter = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' });

function formatDate(iso: string): string {
  try {
    return dateFormatter.format(new Date(iso));
  } catch {
    return iso;
  }
}

function formatTotal(total: string): string {
  const num = parseFloat(total);
  if (!Number.isFinite(num)) return total;
  return new Intl.NumberFormat('pl-PL', {
    style: 'currency',
    currency: 'PLN',
  }).format(num);
}

// ---------------------------------------------------------------------------
// ProposalRow
// ---------------------------------------------------------------------------

interface ProposalRowProps {
  proposal: ProposalSummaryDTO;
  onDeleted: (id: string) => void;
}

function ProposalRow({ proposal, onDeleted }: ProposalRowProps) {
  const router = useRouter();
  const { getToken } = useAuth();

  const [duplicating, setDuplicating] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [rowError, setRowError] = useState<string | null>(null);

  const busy = duplicating || deleting;

  async function handleDuplicate() {
    setDuplicating(true);
    setRowError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');
      const newProposal = await duplicateProposal(proposal.id, token);
      router.push(`/proposals/${newProposal.id}/edit`);
    } catch (err) {
      if (err instanceof ApiError) {
        const body = err.body as Record<string, unknown> | null;
        setRowError(typeof body?.message === 'string' ? body.message : err.message);
      } else {
        setRowError('Failed to duplicate proposal. Please try again.');
      }
      setDuplicating(false);
    }
  }

  async function handleDelete() {
    const confirmed = window.confirm(
      `Delete proposal for "${proposal.clientName}"? This cannot be undone.`,
    );
    if (!confirmed) return;

    setDeleting(true);
    setRowError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');
      await deleteProposal(proposal.id, token);
      onDeleted(proposal.id);
    } catch (err) {
      if (err instanceof ApiError) {
        const body = err.body as Record<string, unknown> | null;
        setRowError(typeof body?.message === 'string' ? body.message : err.message);
      } else {
        setRowError('Failed to delete proposal. Please try again.');
      }
      setDeleting(false);
    }
  }

  return (
    <tr className="border-b last:border-0 hover:bg-gray-50">
      {/* Client Name */}
      <td className="py-3 pr-4 text-sm font-medium text-gray-900">
        {proposal.clientName}
      </td>

      {/* Date */}
      <td className="py-3 pr-4 text-sm text-gray-600 tabular-nums">
        {formatDate(proposal.date)}
      </td>

      {/* Total */}
      <td className="py-3 pr-4 text-sm text-gray-900 tabular-nums text-right">
        {formatTotal(proposal.total)}
      </td>

      {/* Status */}
      <td className="py-3 pr-4">
        <StatusBadge status={proposal.status} />
      </td>

      {/* Actions */}
      <td className="py-3 text-right">
        <div className="inline-flex items-center gap-2">
          <Link
            href={`/proposals/${proposal.id}/edit`}
            className="rounded px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
          >
            Edit
          </Link>
          <button
            type="button"
            onClick={() => void handleDuplicate()}
            disabled={busy}
            aria-label={`Duplicate proposal for ${proposal.clientName}`}
            className="rounded px-2 py-1 text-xs font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-50"
          >
            {duplicating ? 'Duplicating…' : 'Duplicate'}
          </button>
          <button
            type="button"
            onClick={() => void handleDelete()}
            disabled={busy}
            aria-label={`Delete proposal for ${proposal.clientName}`}
            className="rounded px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
          >
            {deleting ? 'Deleting…' : 'Delete'}
          </button>
        </div>
        {rowError && (
          <p className="mt-1 text-xs text-red-600 text-right" role="alert">
            {rowError}
          </p>
        )}
      </td>
    </tr>
  );
}

// ---------------------------------------------------------------------------
// ProposalHistoryTable
// ---------------------------------------------------------------------------

export function ProposalHistoryTable({ initialProposals }: ProposalHistoryTableProps) {
  const [proposals, setProposals] = useState<ProposalSummaryDTO[]>(initialProposals);

  function handleDeleted(id: string) {
    setProposals((prev) => prev.filter((p) => p.id !== id));
  }

  if (proposals.length === 0) {
    return (
      <p className="text-sm text-gray-500 italic" data-testid="no-proposals-message">
        No proposals yet — create your first one.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto" data-testid="proposal-history-table">
      <table className="w-full text-left" aria-label="Proposal history">
        <thead>
          <tr className="border-b text-xs font-medium uppercase tracking-wide text-gray-500">
            <th className="pb-2 pr-4">Client</th>
            <th className="pb-2 pr-4">Date</th>
            <th className="pb-2 pr-4 text-right">Total</th>
            <th className="pb-2 pr-4">Status</th>
            <th className="pb-2 text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {proposals.map((proposal) => (
            <ProposalRow
              key={proposal.id}
              proposal={proposal}
              onDeleted={handleDeleted}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
