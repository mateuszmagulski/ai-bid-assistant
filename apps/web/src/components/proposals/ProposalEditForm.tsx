'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@clerk/nextjs';
import { toast } from 'sonner';
import type { ProposalDTO, ProposalLineDTO, ProposalStatus, UpdateProposalDTO } from '@repo/types';
import { deleteProposal, updateProposal } from '../../lib/proposals-api';
import { ApiError } from '../../lib/api-client';
import { ProposalLinesTable } from './ProposalLinesTable';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface FormState {
  clientName: string;
  date: string;
  description: string;
}

interface FieldErrors {
  clientName?: string;
  date?: string;
  description?: string;
  general?: string;
}

// ---------------------------------------------------------------------------
// Status badge helpers
// ---------------------------------------------------------------------------

const STATUS_STYLES: Record<ProposalStatus, string> = {
  DRAFT: 'bg-gray-100 text-gray-700',
  SENT: 'bg-blue-100 text-blue-700',
  ACCEPTED: 'bg-green-100 text-green-700',
  REJECTED: 'bg-red-100 text-red-700',
  EXPIRED: 'bg-yellow-100 text-yellow-700',
};

function StatusBadge({ status }: { status: ProposalStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide ${STATUS_STYLES[status]}`}
    >
      {status}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Error parsing
// ---------------------------------------------------------------------------

function parseApiErrors(error: unknown): FieldErrors {
  if (!(error instanceof ApiError)) {
    return { general: 'An unexpected error occurred. Please try again.' };
  }

  const body = error.body as Record<string, unknown> | null;
  const message =
    typeof body?.message === 'string' ? body.message : error.message;

  if (/clientName|client_name|client/i.test(message)) return { clientName: message };
  if (/date/i.test(message)) return { date: message };
  if (/description/i.test(message)) return { description: message };

  return { general: message };
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export interface ProposalEditFormProps {
  proposal: ProposalDTO;
  initialLines?: ProposalLineDTO[];
}

export function ProposalEditForm({ proposal, initialLines = [] }: ProposalEditFormProps) {
  const router = useRouter();
  const { getToken } = useAuth();

  const [form, setForm] = useState<FormState>({
    clientName: proposal.clientName,
    date: proposal.date.slice(0, 10),
    description: proposal.description ?? '',
  });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => ({ ...prev, [name]: undefined, general: undefined }));
  }

  // ---------------------------------------------------------------------------
  // Client-side validation
  // ---------------------------------------------------------------------------

  function validate(): FieldErrors {
    const errors: FieldErrors = {};

    if (!form.clientName.trim()) {
      errors.clientName = 'Client name is required.';
    }

    if (!form.date) {
      errors.date = 'Proposal date is required.';
    }

    return errors;
  }

  // ---------------------------------------------------------------------------
  // Submit
  // ---------------------------------------------------------------------------

  async function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();

    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      return;
    }

    setSubmitting(true);
    setFieldErrors({});

    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      const payload: UpdateProposalDTO = {
        clientName: form.clientName.trim(),
        date: form.date,
        description: form.description.trim() || null,
      };

      await updateProposal(proposal.id, payload, token);
      toast.success('Proposal updated');
    } catch (err) {
      setFieldErrors(parseApiErrors(err));
    } finally {
      setSubmitting(false);
    }
  }

  // ---------------------------------------------------------------------------
  // Delete
  // ---------------------------------------------------------------------------

  async function handleDelete() {
    const confirmed = window.confirm(
      'Are you sure you want to delete this proposal? This cannot be undone.',
    );
    if (!confirmed) return;

    setDeleting(true);
    setDeleteError(null);

    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');
      await deleteProposal(proposal.id, token);
      router.push('/proposals');
    } catch (err) {
      const message =
        err instanceof ApiError
          ? ((err.body as Record<string, unknown> | null)?.message as string | undefined) ??
            err.message
          : 'Failed to delete the proposal. Please try again.';
      setDeleteError(message);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 space-y-6">
      {/* Proposal header card */}
      <div className="rounded-2xl bg-white p-8 shadow-sm">
        {/* Header row */}
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-2xl font-semibold text-gray-900">Edit Proposal</h1>
          <StatusBadge status={proposal.status} />
        </div>

        <form onSubmit={handleSubmit} noValidate aria-label="Edit proposal form">
          <div className="space-y-6">
            {/* Client Name */}
            <div>
              <label
                htmlFor="clientName"
                className="block text-sm text-gray-500"
              >
                Client name
              </label>
              <input
                id="clientName"
                name="clientName"
                type="text"
                value={form.clientName}
                onChange={handleChange}
                autoComplete="organization"
                className="mt-1 border border-gray-200 rounded-lg px-3 py-2 w-full focus:outline-none focus:ring-2 focus:ring-indigo-500"
                aria-describedby={fieldErrors.clientName ? 'clientName-error' : undefined}
              />
              {fieldErrors.clientName && (
                <p
                  id="clientName-error"
                  className="mt-1 text-sm text-red-600"
                  role="alert"
                >
                  {fieldErrors.clientName}
                </p>
              )}
            </div>

            {/* Date — half width */}
            <div className="w-1/2">
              <label
                htmlFor="date"
                className="block text-sm text-gray-500"
              >
                Proposal date
              </label>
              <input
                id="date"
                name="date"
                type="date"
                value={form.date}
                onChange={handleChange}
                className="mt-1 border border-gray-200 rounded-lg px-3 py-2 w-full focus:outline-none focus:ring-2 focus:ring-indigo-500"
                aria-describedby={fieldErrors.date ? 'date-error' : undefined}
              />
              {fieldErrors.date && (
                <p
                  id="date-error"
                  className="mt-1 text-sm text-red-600"
                  role="alert"
                >
                  {fieldErrors.date}
                </p>
              )}
            </div>

            {/* Description */}
            <div>
              <label
                htmlFor="description"
                className="block text-sm text-gray-500"
              >
                Description
              </label>
              <textarea
                id="description"
                name="description"
                value={form.description}
                onChange={handleChange}
                rows={4}
                className="mt-1 border border-gray-200 rounded-lg px-3 py-2 w-full focus:outline-none focus:ring-2 focus:ring-indigo-500"
                aria-describedby={fieldErrors.description ? 'description-error' : undefined}
              />
              {fieldErrors.description && (
                <p
                  id="description-error"
                  className="mt-1 text-sm text-red-600"
                  role="alert"
                >
                  {fieldErrors.description}
                </p>
              )}
            </div>

            {/* General API error */}
            {fieldErrors.general && (
              <p className="text-sm text-red-600" role="alert">
                {fieldErrors.general}
              </p>
            )}
          </div>

          {/* Actions */}
          <div className="mt-6 flex items-center justify-between gap-3">
            {/* Danger zone — delete */}
            <button
              type="button"
              onClick={handleDelete}
              disabled={submitting || deleting}
              className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
            >
              {deleting ? 'Deleting…' : 'Delete proposal'}
            </button>

            {/* Save / cancel */}
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => router.push(`/proposals/${proposal.id}`)}
                disabled={submitting || deleting}
                className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || deleting}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {submitting && (
                  <svg
                    className="h-4 w-4 animate-spin"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                    />
                  </svg>
                )}
                {submitting ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </div>

          {/* Delete error */}
          {deleteError && (
            <p className="mt-3 text-sm text-red-600" role="alert">
              {deleteError}
            </p>
          )}
        </form>
      </div>

      {/* Line items card */}
      <div className="rounded-2xl bg-white p-8 shadow-sm">
        <h2 className="mb-4 text-lg font-semibold text-gray-900">Line items</h2>
        <ProposalLinesTable
          proposalId={proposal.id}
          initialLines={initialLines}
        />
      </div>
    </div>
  );
}
