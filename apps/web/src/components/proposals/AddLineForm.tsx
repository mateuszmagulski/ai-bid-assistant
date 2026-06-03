'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@clerk/nextjs';
import type { ProposalLineDTO, ServiceItemDTO } from '@repo/types';
import { listServiceItems } from '../../lib/rate-card-api';
import { addLine } from '../../lib/proposals-api';
import { ApiError } from '../../lib/api-client';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface AddLineFormProps {
  proposalId: string;
  onLineAdded: (newLine: ProposalLineDTO) => void;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function AddLineForm({ proposalId, onLineAdded }: AddLineFormProps) {
  const { getToken } = useAuth();

  const [serviceItems, setServiceItems] = useState<ServiceItemDTO[]>([]);
  const [loadingItems, setLoadingItems] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedServiceItemId, setSelectedServiceItemId] = useState('');
  const [quantity, setQuantity] = useState(1);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // ---------------------------------------------------------------------------
  // Load active service items on mount
  // ---------------------------------------------------------------------------

  useEffect(() => {
    let cancelled = false;

    async function fetchItems() {
      try {
        const token = await getToken();
        if (!token) throw new Error('Not authenticated');

        const items = await listServiceItems(token);
        if (cancelled) return;

        const active = items.filter((item) => item.active);
        setServiceItems(active);
        if (active.length > 0) {
          setSelectedServiceItemId(active[0].id);
        }
      } catch {
        if (!cancelled) {
          setLoadError('Failed to load service items. Please refresh and try again.');
        }
      } finally {
        if (!cancelled) setLoadingItems(false);
      }
    }

    void fetchItems();
    return () => {
      cancelled = true;
    };
  }, [getToken]);

  // ---------------------------------------------------------------------------
  // Submit
  // ---------------------------------------------------------------------------

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedServiceItemId) return;

    setSubmitting(true);
    setSubmitError(null);

    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      const newLine = await addLine(
        proposalId,
        { serviceItemId: selectedServiceItemId, quantity },
        token,
      );
      onLineAdded(newLine);

      // Reset quantity to default after successful add
      setQuantity(1);
    } catch (err) {
      if (err instanceof ApiError) {
        const body = err.body as Record<string, unknown> | null;
        const message =
          typeof body?.message === 'string' ? body.message : err.message;
        setSubmitError(message);
      } else {
        setSubmitError('An unexpected error occurred. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  if (loadError) {
    return (
      <p className="text-sm text-red-600" role="alert">
        {loadError}
      </p>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label="Add line form"
      className="flex flex-wrap items-end gap-3"
    >
      {/* Service item selector */}
      <div className="flex-1 min-w-48">
        <label
          htmlFor="add-line-service"
          className="block text-xs font-medium text-gray-700 mb-1"
        >
          Service item <span aria-hidden="true" className="text-red-500">*</span>
        </label>
        <select
          id="add-line-service"
          value={selectedServiceItemId}
          onChange={(e) => setSelectedServiceItemId(e.target.value)}
          disabled={loadingItems || submitting || serviceItems.length === 0}
          className="block w-full rounded border border-gray-300 px-2 py-1.5 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:bg-gray-50 disabled:text-gray-400"
        >
          {loadingItems ? (
            <option value="">Loading…</option>
          ) : serviceItems.length === 0 ? (
            <option value="">No active services available</option>
          ) : (
            serviceItems.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} — {Number(item.basePrice).toFixed(2)} PLN
              </option>
            ))
          )}
        </select>
      </div>

      {/* Quantity input */}
      <div className="w-24">
        <label
          htmlFor="add-line-quantity"
          className="block text-xs font-medium text-gray-700 mb-1"
        >
          Quantity <span aria-hidden="true" className="text-red-500">*</span>
        </label>
        <input
          id="add-line-quantity"
          type="number"
          min={1}
          value={quantity}
          onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value, 10) || 1))}
          disabled={submitting}
          className="block w-full rounded border border-gray-300 px-2 py-1.5 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:bg-gray-50"
        />
      </div>

      {/* Submit button */}
      <div className="pb-0.5">
        <button
          type="submit"
          disabled={submitting || loadingItems || serviceItems.length === 0}
          className="inline-flex items-center gap-2 rounded bg-indigo-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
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
          {submitting ? 'Adding…' : 'Add'}
        </button>
      </div>

      {/* Inline error */}
      {submitError && (
        <p className="w-full text-sm text-red-600" role="alert">
          {submitError}
        </p>
      )}
    </form>
  );
}
