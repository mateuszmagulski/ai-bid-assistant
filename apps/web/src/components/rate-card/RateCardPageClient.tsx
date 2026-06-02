'use client';

import { useState } from 'react';
import type { ServiceItemDTO } from '@repo/types';
import { RateCardTable } from './RateCardTable';
import { AddServiceForm } from './AddServiceForm';

interface RateCardPageClientProps {
  initialItems: ServiceItemDTO[];
}

export function RateCardPageClient({ initialItems }: RateCardPageClientProps) {
  const [items, setItems] = useState<ServiceItemDTO[]>(initialItems);
  const [showForm, setShowForm] = useState(false);

  function handleCreated(newItem: ServiceItemDTO) {
    setItems((prev) => [...prev, newItem]);
    setShowForm(false);
  }

  function handleUpdated(updated: ServiceItemDTO) {
    setItems((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item)),
    );
  }

  function handleDeactivated(id: string) {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, active: false } : item)),
    );
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white shadow-sm">
      {/* Table — fully controlled; parent owns the items state */}
      <RateCardTable
        items={items}
        onUpdated={handleUpdated}
        onDeactivated={handleDeactivated}
      />

      {/* Add service toggle */}
      <div className="border-t border-gray-200 px-4 py-3">
        {!showForm ? (
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="rounded bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Add service
          </button>
        ) : (
          <div>
            <div className="flex items-center justify-between mb-0">
              <span />
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="text-xs text-gray-500 hover:text-gray-700 underline"
              >
                Cancel
              </button>
            </div>
            <AddServiceForm onCreated={handleCreated} />
          </div>
        )}
      </div>
    </div>
  );
}
