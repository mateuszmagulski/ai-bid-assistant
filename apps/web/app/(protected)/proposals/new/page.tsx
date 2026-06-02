'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@clerk/nextjs';
import type { CreateProposalDTO } from '@repo/types';
import { createProposal } from '../../../../src/lib/proposals-api';
import { ApiError } from '../../../../src/lib/api-client';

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
// Helpers
// ---------------------------------------------------------------------------

/**
 * Returns today's date formatted as YYYY-MM-DD for the date input default.
 */
function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Extract field-level validation messages from an ApiError body.
 */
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

export default function NewProposalPage() {
  const router = useRouter();
  const { getToken } = useAuth();

  const [form, setForm] = useState<FormState>({
    clientName: '',
    date: todayISO(),
    description: '',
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
      errors.date = 'Date is required.';
    }

    return errors;
  }

  // ---------------------------------------------------------------------------
  // Submit
  // ---------------------------------------------------------------------------

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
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

      const payload: CreateProposalDTO = {
        clientName: form.clientName.trim(),
        date: form.date,
        ...(form.description.trim() ? { description: form.description.trim() } : {}),
      };

      const newProposal = await createProposal(payload, token);
      router.push(`/proposals/${newProposal.id}/edit`);
    } catch (err) {
      setFieldErrors(parseApiErrors(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">New Proposal</h1>
        <p className="mt-1 text-sm text-gray-500">
          Fill in the details below to create a new proposal.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        noValidate
        aria-label="New proposal form"
        className="space-y-6 rounded-lg border border-gray-200 bg-white px-6 py-6 shadow-sm"
      >
        {/* Client Name */}
        <div>
          <label
            htmlFor="clientName"
            className="block text-sm font-medium text-gray-700"
          >
            Client Name <span aria-hidden="true" className="text-red-500">*</span>
          </label>
          <input
            id="clientName"
            name="clientName"
            type="text"
            value={form.clientName}
            onChange={handleChange}
            placeholder="e.g. Acme Corp"
            autoComplete="organization"
            className="mt-1 block w-full rounded border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            aria-describedby={fieldErrors.clientName ? 'clientName-error' : undefined}
          />
          {fieldErrors.clientName && (
            <p
              id="clientName-error"
              className="mt-1 text-xs text-red-600"
              role="alert"
            >
              {fieldErrors.clientName}
            </p>
          )}
        </div>

        {/* Date */}
        <div>
          <label
            htmlFor="date"
            className="block text-sm font-medium text-gray-700"
          >
            Date <span aria-hidden="true" className="text-red-500">*</span>
          </label>
          <input
            id="date"
            name="date"
            type="date"
            value={form.date}
            onChange={handleChange}
            className="mt-1 block w-full rounded border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            aria-describedby={fieldErrors.date ? 'date-error' : undefined}
          />
          {fieldErrors.date && (
            <p
              id="date-error"
              className="mt-1 text-xs text-red-600"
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
            className="block text-sm font-medium text-gray-700"
          >
            Description
          </label>
          <textarea
            id="description"
            name="description"
            value={form.description}
            onChange={handleChange}
            rows={4}
            placeholder="Optional — describe the scope of work, objectives, etc."
            className="mt-1 block w-full rounded border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            aria-describedby={fieldErrors.description ? 'description-error' : undefined}
          />
          {fieldErrors.description && (
            <p
              id="description-error"
              className="mt-1 text-xs text-red-600"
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

        {/* Actions */}
        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={submitting}
            className="rounded bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {submitting ? 'Creating…' : 'Create proposal'}
          </button>
          <button
            type="button"
            onClick={() => router.back()}
            disabled={submitting}
            className="rounded border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
      </form>
    </main>
  );
}
