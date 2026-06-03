'use client';

import { useAuth } from '@clerk/nextjs';
import { useState } from 'react';
import { API_BASE_URL } from '../../lib/api-client';

interface ExportPdfButtonProps {
  proposalId: string;
  clientName: string;
  /** ISO-8601 date string, e.g. "2026-06-03". Used in the downloaded filename. */
  date: string;
}

/**
 * ExportPdfButton — client component.
 * Calls POST /proposals/:id/export, receives the PDF binary, and
 * triggers a browser file download. Wired up fully in PROP-007-T3.
 */
export function ExportPdfButton({ proposalId, clientName, date }: ExportPdfButtonProps) {
  const { getToken } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleExport() {
    setLoading(true);
    setError(null);
    try {
      const token = await getToken();
      const response = await fetch(`${API_BASE_URL}/proposals/${proposalId}/export`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      if (!response.ok) {
        const text = await response.text();
        throw new Error(text || `Export failed (${response.status})`);
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `proposal-${clientName}-${date}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <button
        onClick={handleExport}
        disabled={loading}
        aria-label="Export proposal as PDF"
        className="inline-flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? (
          <>
            <span
              className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"
              aria-hidden="true"
            />
            Exporting…
          </>
        ) : (
          'Export PDF'
        )}
      </button>
      {error && (
        <p role="alert" className="mt-1 text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
