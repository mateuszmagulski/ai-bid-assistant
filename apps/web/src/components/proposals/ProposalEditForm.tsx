'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@clerk/nextjs';
import { toast } from 'sonner';
import type { ProposalDTO, ProposalLineDTO, ProposalStatus, UpdateProposalDTO } from '@repo/types';
import { updateProposal, updateLineOverride } from '../../lib/proposals-api';
import { ApiError } from '../../lib/api-client';
import { AddLineForm } from './AddLineForm';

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

// ---------------------------------------------------------------------------
// Helpers — effective price / grand total
// ---------------------------------------------------------------------------

function effectivePrice(line: ProposalLineDTO): number {
  const raw = line.overridePrice !== null ? line.overridePrice : line.basePrice;
  return parseFloat(raw);
}

function grandTotal(lines: ProposalLineDTO[]): number {
  return lines.reduce((sum, l) => sum + effectivePrice(l) * l.quantity, 0);
}

// ---------------------------------------------------------------------------
// Inline override-price row
// ---------------------------------------------------------------------------

interface LineRowProps {
  line: ProposalLineDTO;
  onOverrideSaved: (updated: ProposalLineDTO) => void;
}

function LineRow({ line, onOverrideSaved }: LineRowProps) {
  const { getToken } = useAuth();

  const [editing, setEditing] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [rowError, setRowError] = useState<string | null>(null);

  const effective = effectivePrice(line);
  const hasOverride = line.overridePrice !== null;

  function startEdit() {
    setInputValue(effective.toFixed(2));
    setRowError(null);
    setEditing(true);
  }

  function cancelEdit() {
    setEditing(false);
    setRowError(null);
  }

  async function commitEdit() {
    const parsed = parseFloat(inputValue);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setRowError('Enter a valid price (0 or greater).');
      return;
    }

    setSaving(true);
    setRowError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');
      const updated = await updateLineOverride(
        line.proposalId,
        line.id,
        { overridePrice: parsed },
        token,
      );
      onOverrideSaved(updated);
      setEditing(false);
    } catch (err) {
      if (err instanceof ApiError) {
        const body = err.body as Record<string, unknown> | null;
        setRowError(typeof body?.message === 'string' ? body.message : err.message);
      } else {
        setRowError('Failed to save override. Please try again.');
      }
    } finally {
      setSaving(false);
    }
  }

  async function clearOverride() {
    setSaving(true);
    setRowError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');
      const updated = await updateLineOverride(
        line.proposalId,
        line.id,
        { overridePrice: null },
        token,
      );
      onOverrideSaved(updated);
    } catch (err) {
      if (err instanceof ApiError) {
        const body = err.body as Record<string, unknown> | null;
        setRowError(typeof body?.message === 'string' ? body.message : err.message);
      } else {
        setRowError('Failed to clear override. Please try again.');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <tr className="border-b last:border-0">
      <td className="py-2 pr-4 text-sm text-gray-800">{line.name}</td>
      <td className="py-2 pr-4 text-sm text-gray-500 text-right">
        {parseFloat(line.basePrice).toFixed(2)}
      </td>
      <td className="py-2 pr-4 text-sm text-right">
        {editing ? (
          <span className="inline-flex items-center gap-1">
            <input
              type="number"
              min={0}
              step="0.01"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void commitEdit();
                if (e.key === 'Escape') cancelEdit();
              }}
              autoFocus
              aria-label="Override price input"
              className="w-24 rounded border border-indigo-400 px-1.5 py-0.5 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
              disabled={saving}
            />
            <button
              type="button"
              onClick={() => void commitEdit()}
              disabled={saving}
              aria-label="Save override price"
              className="rounded bg-indigo-600 px-2 py-0.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? '…' : 'Save'}
            </button>
            <button
              type="button"
              onClick={cancelEdit}
              disabled={saving}
              aria-label="Cancel override price edit"
              className="rounded border border-gray-300 px-2 py-0.5 text-xs text-gray-600 hover:bg-gray-50 disabled:opacity-50"
            >
              Cancel
            </button>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={startEdit}
              aria-label={`Edit override price for ${line.name}`}
              className={`rounded px-1.5 py-0.5 text-sm tabular-nums hover:bg-indigo-50 ${
                hasOverride ? 'font-semibold text-indigo-700' : 'text-gray-400 italic'
              }`}
            >
              {hasOverride
                ? parseFloat(line.overridePrice!).toFixed(2)
                : 'Set override'}
            </button>
            {hasOverride && (
              <button
                type="button"
                onClick={() => void clearOverride()}
                disabled={saving}
                aria-label={`Clear override price for ${line.name}`}
                className="text-xs text-gray-400 hover:text-red-500 disabled:opacity-50"
                title="Revert to base price"
              >
                ×
              </button>
            )}
          </span>
        )}
        {rowError && (
          <p className="mt-0.5 text-xs text-red-600" role="alert">
            {rowError}
          </p>
        )}
      </td>
      <td className="py-2 pr-4 text-sm text-right text-gray-700 tabular-nums">
        {line.quantity}
      </td>
      <td
        className="py-2 text-sm text-right font-medium text-gray-900 tabular-nums"
        data-testid={`line-effective-total-${line.id}`}
      >
        {(effective * line.quantity).toFixed(2)}
      </td>
    </tr>
  );
}

export function ProposalEditForm({ proposal, initialLines = [] }: ProposalEditFormProps) {
  const router = useRouter();
  const { getToken } = useAuth();

  const [lines, setLines] = useState<ProposalLineDTO[]>(initialLines);

  const [form, setForm] = useState<FormState>({
    clientName: proposal.clientName,
    date: proposal.date.slice(0, 10),
    description: proposal.description ?? '',
  });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);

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

  function handleLineUpdated(updated: ProposalLineDTO) {
    setLines((prev) =>
      prev.map((l) => (l.id === updated.id ? updated : l)),
    );
  }

  function handleLineAdded(newLine: ProposalLineDTO) {
    setLines((prev) => [...prev, newLine]);
  }

  const total = grandTotal(lines);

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
          <div className="mt-6 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => router.push(`/proposals/${proposal.id}`)}
              disabled={submitting}
              className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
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
        </form>
      </div>

      {/* Line items card */}
      <div className="rounded-2xl bg-white p-8 shadow-sm">
        <h2 className="mb-4 text-lg font-semibold text-gray-900">Line items</h2>

        {lines.length === 0 ? (
          <p className="text-sm text-gray-400 italic">
            No line items yet. Add services below.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left" aria-label="Proposal line items">
              <thead>
                <tr className="border-b text-xs font-medium uppercase tracking-wide text-gray-500">
                  <th className="pb-2 pr-4">Service</th>
                  <th className="pb-2 pr-4 text-right">Base price</th>
                  <th className="pb-2 pr-4 text-right">Override</th>
                  <th className="pb-2 pr-4 text-right">Qty</th>
                  <th className="pb-2 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((line) => (
                  <LineRow
                    key={line.id}
                    line={line}
                    onOverrideSaved={handleLineUpdated}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Grand total */}
        {lines.length > 0 && (
          <div className="mt-4 flex justify-end border-t pt-4">
            <span className="text-sm font-medium text-gray-600 mr-4">Grand total</span>
            <span
              className="text-base font-bold text-gray-900 tabular-nums"
              data-testid="grand-total"
            >
              {total.toFixed(2)}
            </span>
          </div>
        )}

        {/* Add a new line */}
        <div className="mt-6 border-t pt-6">
          <h3 className="mb-3 text-sm font-semibold text-gray-700">Add service</h3>
          <AddLineForm proposalId={proposal.id} onLineAdded={handleLineAdded} />
        </div>
      </div>
    </div>
  );
}
