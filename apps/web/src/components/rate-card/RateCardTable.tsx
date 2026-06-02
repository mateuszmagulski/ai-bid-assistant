'use client';

import type { ServiceItemDTO } from '@repo/types';

interface RateCardTableProps {
  items: ServiceItemDTO[];
}

/**
 * Placeholder RateCardTable — renders a simple read-only table of service items.
 * Active vs inactive rows are visually distinguished.
 * Full inline-edit and deactivate actions will be added in RATE-005-T3.
 */
export function RateCardTable({ items }: RateCardTableProps) {
  if (items.length === 0) {
    return (
      <p className="text-sm text-gray-500 py-4">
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
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100 bg-white">
          {items.map((item) => (
            <tr
              key={item.id}
              className={item.active ? '' : 'opacity-50 bg-gray-50'}
            >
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
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
