'use client';

import { useState } from 'react';
import { useAuth } from '@clerk/nextjs';
import type { ProposalLineDTO, UpdateLineDTO } from '@repo/types';
import { updateLineOverride, removeLineItem } from '../../lib/proposals-api';
import { ApiError } from '../../lib/api-client';
import { AddLineForm } from './AddLineForm';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ProposalLinesTableProps {
  proposalId: string;
  initialLines: ProposalLineDTO[];
}

// ---------------------------------------------------------------------------
// Helpers — effective price / grand total
// ---------------------------------------------------------------------------

function effectivePriceOf(line: ProposalLineDTO): number {
  const raw = line.overridePrice !== null ? line.overridePrice : line.basePrice;
  return parseFloat(raw);
}

function computeGrandTotal(lines: ProposalLineDTO[]): number {
  return lines.reduce((sum, l) => sum + effectivePriceOf(l) * l.quantity, 0);
}

// ---------------------------------------------------------------------------
// LineRow
// ---------------------------------------------------------------------------

interface LineRowProps {
  line: ProposalLineDTO;
  onOverrideSaved: (updated: ProposalLineDTO) => void;
  onRemoved: (lineId: string) => void;
}

function LineRow({ line, onOverrideSaved, onRemoved }: LineRowProps) {
  const { getToken } = useAuth();

  const [editing, setEditing] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [rowError, setRowError] = useState<string | null>(null);

  const effective = effectivePriceOf(line);
  const hasOverride = line.overridePrice !== null;
  const busy = saving || removing;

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
        { overridePrice: parsed } satisfies UpdateLineDTO,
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
        { overridePrice: null } satisfies UpdateLineDTO,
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

  async function handleRemove() {
    setRemoving(true);
    setRowError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');
      await removeLineItem(line.proposalId, line.id, token);
      onRemoved(line.id);
    } catch (err) {
      if (err instanceof ApiError) {
        const body = err.body as Record<string, unknown> | null;
        setRowError(typeof body?.message === 'string' ? body.message : err.message);
      } else {
        setRowError('Failed to remove line item. Please try again.');
      }
      setRemoving(false);
    }
  }

  return (
    <tr className="border-b last:border-0">
      {/* Service Name */}
      <td className="py-2 pr-4 text-sm text-gray-800">{line.name}</td>

      {/* Quantity */}
      <td className="py-2 pr-4 text-sm text-gray-500 text-right tabular-nums">
        {line.quantity}
      </td>

      {/* Base Price */}
      <td className="py-2 pr-4 text-sm text-gray-500 text-right tabular-nums">
        {parseFloat(line.basePrice).toFixed(2)}
      </td>

      {/* Override Price — editable inline, saves on blur */}
      <td className="py-2 pr-4 text-sm text-right">
        {editing ? (
          <span className="inline-flex items-center gap-1">
            <input
              type="number"
              min={0}
              step="0.01"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onBlur={() => void commitEdit()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void commitEdit();
                if (e.key === 'Escape') cancelEdit();
              }}
              autoFocus
              aria-label={`Override price for ${line.name}`}
              className="w-24 rounded border border-indigo-400 px-1.5 py-0.5 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
              disabled={busy}
            />
            <button
              type="button"
              onClick={cancelEdit}
              disabled={busy}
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
                disabled={busy}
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

      {/* Effective Price = overridePrice ?? basePrice */}
      <td
        className="py-2 pr-4 text-sm text-right font-medium text-gray-900 tabular-nums"
        data-testid={`line-effective-price-${line.id}`}
      >
        {effective.toFixed(2)}
      </td>

      {/* Subtotal = effective × quantity */}
      <td
        className="py-2 pr-4 text-sm text-right font-medium text-gray-900 tabular-nums"
        data-testid={`line-effective-total-${line.id}`}
      >
        {(effective * line.quantity).toFixed(2)}
      </td>

      {/* Remove action */}
      <td className="py-2 text-right">
        <button
          type="button"
          onClick={() => void handleRemove()}
          disabled={busy}
          aria-label={`Remove ${line.name}`}
          data-testid={`remove-line-${line.id}`}
          className="rounded px-2 py-0.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
        >
          {removing ? 'Removing…' : 'Remove'}
        </button>
      </td>
    </tr>
  );
}

// ---------------------------------------------------------------------------
// ProposalLinesTable
// ---------------------------------------------------------------------------

export function ProposalLinesTable({
  proposalId,
  initialLines,
}: ProposalLinesTableProps) {
  const [lines, setLines] = useState<ProposalLineDTO[]>(initialLines);

  function handleOverrideSaved(updated: ProposalLineDTO) {
    setLines((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
  }

  function handleRemoved(lineId: string) {
    setLines((prev) => prev.filter((l) => l.id !== lineId));
  }

  function handleLineAdded(newLine: ProposalLineDTO) {
    setLines((prev) => [...prev, newLine]);
  }

  const total = computeGrandTotal(lines);

  return (
    <div data-testid="proposal-lines-table">
      {lines.length === 0 ? (
        <p className="text-sm text-gray-400 italic" data-testid="no-lines-message">
          No line items yet. Add services below.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left" aria-label="Proposal line items">
            <thead>
              <tr className="border-b text-xs font-medium uppercase tracking-wide text-gray-500">
                <th className="pb-2 pr-4">Service Name</th>
                <th className="pb-2 pr-4 text-right">Qty</th>
                <th className="pb-2 pr-4 text-right">Base Price</th>
                <th className="pb-2 pr-4 text-right">Override Price</th>
                <th className="pb-2 pr-4 text-right">Effective Price</th>
                <th className="pb-2 pr-4 text-right">Subtotal</th>
                <th className="pb-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => (
                <LineRow
                  key={line.id}
                  line={line}
                  onOverrideSaved={handleOverrideSaved}
                  onRemoved={handleRemoved}
                />
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td
                  colSpan={5}
                  className="pt-4 border-t text-sm font-medium text-gray-600 text-right pr-4"
                >
                  Grand total
                </td>
                <td
                  colSpan={2}
                  className="pt-4 border-t text-base font-bold text-gray-900 tabular-nums text-right"
                  data-testid="grand-total"
                >
                  {total.toFixed(2)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {/* Add a new line — co-located here so handleLineAdded can update state */}
      <div className="mt-6 border-t pt-6">
        <h3 className="mb-3 text-sm font-semibold text-gray-700">Add service</h3>
        <AddLineForm proposalId={proposalId} onLineAdded={handleLineAdded} />
      </div>
    </div>
  );
}
