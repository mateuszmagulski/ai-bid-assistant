'use client';

import { useState } from 'react';
import { useAuth } from '@clerk/nextjs';
import type { ServiceItemDTO } from '@repo/types';
import { updateServiceItem, deactivateServiceItem } from '../../lib/rate-card-api';
import { ApiError } from '../../lib/api-client';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface RateCardTableProps {
  initialItems: ServiceItemDTO[];
}

interface EditFormState {
  name: string;
  description: string;
  basePrice: string;
}

interface FieldErrors {
  name?: string;
  description?: string;
  basePrice?: string;
  general?: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Extract field-level validation messages from an ApiError body.
 * Fastify AJV errors typically look like:
 *   { message: "body/name must NOT have fewer than 1 characters" }
 * or
 *   { statusCode: 400, error: "Bad Request", message: "..." }
 */
function parseApiErrors(error: unknown): FieldErrors {
  if (!(error instanceof ApiError)) {
    return { general: 'An unexpected error occurred. Please try again.' };
  }

  const body = error.body as Record<string, unknown> | null;
  const message =
    typeof body?.message === 'string' ? body.message : error.message;

  // Try to map the error message to a specific field
  if (/name/i.test(message)) return { name: message };
  if (/description/i.test(message)) return { description: message };
  if (/basePrice|base_price|price/i.test(message)) return { basePrice: message };

  return { general: message };
}

// ---------------------------------------------------------------------------
// Row sub-component
// ---------------------------------------------------------------------------

interface RowProps {
  item: ServiceItemDTO;
  onUpdated: (updated: ServiceItemDTO) => void;
  onDeactivated: (id: string) => void;
  getToken: () => Promise<string | null>;
}

function RateCardRow({ item, onUpdated, onDeactivated, getToken }: RowProps) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deactivating, setDeactivating] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [form, setForm] = useState<EditFormState>({
    name: item.name,
    description: item.description ?? '',
    basePrice: item.basePrice,
  });

  function handleEditClick() {
    // Reset form to current item values whenever edit is opened
    setForm({
      name: item.name,
      description: item.description ?? '',
      basePrice: item.basePrice,
    });
    setFieldErrors({});
    setEditing(true);
  }

  function handleCancel() {
    setEditing(false);
    setFieldErrors({});
  }

  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    // Clear error for the field being edited
    setFieldErrors((prev) => ({ ...prev, [name]: undefined }));
  }

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setFieldErrors({});

    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      const updated = await updateServiceItem(
        item.id,
        {
          name: form.name.trim() || undefined,
          description: form.description.trim() || null,
          basePrice: form.basePrice,
        },
        token,
      );

      onUpdated(updated);
      setEditing(false);
    } catch (err) {
      setFieldErrors(parseApiErrors(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDeactivate() {
    const confirmed = window.confirm(
      `Deactivate "${item.name}"? It will no longer be available for new proposals.`,
    );
    if (!confirmed) return;

    setDeactivating(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      // Optimistic update: mark as inactive immediately so the UI responds
      // without waiting for the network round-trip.
      onDeactivated(item.id);
      await deactivateServiceItem(item.id, token);
      // setDeactivating(false) is intentionally omitted here — the row
      // unmounts from the active section immediately after onDeactivated,
      // so updating its own state would trigger a no-op / unmounted warning.
    } catch {
      // Reactivation on failure is not implemented in this iteration;
      // a page refresh will restore the correct server state.
      setDeactivating(false);
    }
  }

  const rowClass = item.active ? '' : 'opacity-50 bg-gray-50';

  if (editing) {
    return (
      <tr className={rowClass}>
        <td colSpan={5} className="px-4 py-3">
          <form onSubmit={handleSave} noValidate>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {/* Name */}
              <div>
                <label
                  htmlFor={`name-${item.id}`}
                  className="block text-xs font-medium text-gray-700 mb-1"
                >
                  Name
                </label>
                <input
                  id={`name-${item.id}`}
                  name="name"
                  type="text"
                  value={form.name}
                  onChange={handleChange}
                  required
                  className="block w-full rounded border border-gray-300 px-2 py-1.5 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
                {fieldErrors.name && (
                  <p className="mt-1 text-xs text-red-600" role="alert">
                    {fieldErrors.name}
                  </p>
                )}
              </div>

              {/* Description */}
              <div>
                <label
                  htmlFor={`description-${item.id}`}
                  className="block text-xs font-medium text-gray-700 mb-1"
                >
                  Description
                </label>
                <input
                  id={`description-${item.id}`}
                  name="description"
                  type="text"
                  value={form.description}
                  onChange={handleChange}
                  className="block w-full rounded border border-gray-300 px-2 py-1.5 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
                {fieldErrors.description && (
                  <p className="mt-1 text-xs text-red-600" role="alert">
                    {fieldErrors.description}
                  </p>
                )}
              </div>

              {/* Base Price */}
              <div>
                <label
                  htmlFor={`basePrice-${item.id}`}
                  className="block text-xs font-medium text-gray-700 mb-1"
                >
                  Base Price (PLN)
                </label>
                <input
                  id={`basePrice-${item.id}`}
                  name="basePrice"
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.basePrice}
                  onChange={handleChange}
                  required
                  className="block w-full rounded border border-gray-300 px-2 py-1.5 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
                {fieldErrors.basePrice && (
                  <p className="mt-1 text-xs text-red-600" role="alert">
                    {fieldErrors.basePrice}
                  </p>
                )}
              </div>
            </div>

            {/* General error */}
            {fieldErrors.general && (
              <p className="mt-2 text-sm text-red-600" role="alert">
                {fieldErrors.general}
              </p>
            )}

            {/* Action buttons */}
            <div className="mt-3 flex items-center gap-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {saving ? 'Saving…' : 'Save'}
              </button>
              <button
                type="button"
                onClick={handleCancel}
                disabled={saving}
                className="rounded border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </form>
        </td>
      </tr>
    );
  }

  return (
    <tr className={rowClass}>
      <td className="px-4 py-3 font-medium text-gray-900">{item.name}</td>
      <td className="px-4 py-3 text-gray-600">{item.description ?? '—'}</td>
      <td className="px-4 py-3 text-right tabular-nums text-gray-900">
        {Number(item.basePrice).toFixed(2)} PLN
      </td>
      <td className="px-4 py-3">
        {item.active ? (
          <span className="inline-flex items-center rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-800">
            Active
          </span>
        ) : (
          <span className="inline-flex items-center rounded-full bg-gray-200 px-2.5 py-0.5 text-xs font-medium text-gray-500">
            Inactive
          </span>
        )}
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-2">
          {item.active && (
            <>
              <button
                type="button"
                onClick={handleEditClick}
                className="rounded border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={handleDeactivate}
                disabled={deactivating}
                className="rounded border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
              >
                {deactivating ? 'Deactivating…' : 'Deactivate'}
              </button>
            </>
          )}
        </div>
      </td>
    </tr>
  );
}

// ---------------------------------------------------------------------------
// Main table component
// ---------------------------------------------------------------------------

export function RateCardTable({ initialItems }: RateCardTableProps) {
  const { getToken } = useAuth();
  const [items, setItems] = useState<ServiceItemDTO[]>(initialItems);

  function handleUpdated(updated: ServiceItemDTO) {
    setItems((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item)),
    );
  }

  function handleDeactivated(id: string) {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, active: false } : item,
      ),
    );
  }

  if (items.length === 0) {
    return (
      <p className="text-sm text-gray-500 py-4 px-4">
        No service items yet. Add your first service to get started.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-gray-200 text-sm">
        <thead className="bg-gray-50">
          <tr>
            <th className="px-4 py-3 text-left font-semibold text-gray-700">Name</th>
            <th className="px-4 py-3 text-left font-semibold text-gray-700">Description</th>
            <th className="px-4 py-3 text-right font-semibold text-gray-700">Base Price</th>
            <th className="px-4 py-3 text-left font-semibold text-gray-700">Status</th>
            <th className="px-4 py-3 text-left font-semibold text-gray-700">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100 bg-white">
          {items.map((item) => (
            <RateCardRow
              key={item.id}
              item={item}
              onUpdated={handleUpdated}
              onDeactivated={handleDeactivated}
              getToken={getToken}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
