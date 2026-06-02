'use client';

import { useState } from 'react';
import { useAuth } from '@clerk/nextjs';
import type { ServiceItemDTO, CreateServiceItemDTO } from '@repo/types';
import { createServiceItem } from '../../lib/rate-card-api';
import { ApiError } from '../../lib/api-client';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface AddServiceFormProps {
  onCreated: (newItem: ServiceItemDTO) => void;
}

interface FormState {
  name: string;
  description: string;
  basePrice: string;
}

interface FieldErrors {
  name?: string;
  basePrice?: string;
  general?: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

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

  if (/name/i.test(message)) return { name: message };
  if (/basePrice|base_price|price/i.test(message)) return { basePrice: message };

  return { general: message };
}

const INITIAL_FORM: FormState = { name: '', description: '', basePrice: '' };

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function AddServiceForm({ onCreated }: AddServiceFormProps) {
  const { getToken } = useAuth();
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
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

    if (!form.name.trim()) {
      errors.name = 'Name is required.';
    }

    const price = parseFloat(form.basePrice);
    if (!form.basePrice.trim() || isNaN(price) || price <= 0) {
      errors.basePrice = 'Base price must be greater than 0.';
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

      const payload: CreateServiceItemDTO = {
        name: form.name.trim(),
        basePrice: form.basePrice.trim(),
        ...(form.description.trim() ? { description: form.description.trim() } : {}),
      };

      const newItem = await createServiceItem(payload, token);
      onCreated(newItem);
      setForm(INITIAL_FORM);
    } catch (err) {
      setFieldErrors(parseApiErrors(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label="Add service form"
      className="border-t border-gray-200 px-4 py-5 bg-gray-50"
    >
      <h2 className="text-sm font-semibold text-gray-700 mb-4">New service item</h2>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {/* Name */}
        <div>
          <label
            htmlFor="add-service-name"
            className="block text-xs font-medium text-gray-700 mb-1"
          >
            Name <span aria-hidden="true" className="text-red-500">*</span>
          </label>
          <input
            id="add-service-name"
            name="name"
            type="text"
            value={form.name}
            onChange={handleChange}
            placeholder="e.g. Logo design"
            autoComplete="off"
            className="block w-full rounded border border-gray-300 px-2 py-1.5 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
          {fieldErrors.name && (
            <p id="add-service-name-error" className="mt-1 text-xs text-red-600" role="alert">
              {fieldErrors.name}
            </p>
          )}
        </div>

        {/* Description */}
        <div>
          <label
            htmlFor="add-service-description"
            className="block text-xs font-medium text-gray-700 mb-1"
          >
            Description
          </label>
          <input
            id="add-service-description"
            name="description"
            type="text"
            value={form.description}
            onChange={handleChange}
            placeholder="Optional"
            autoComplete="off"
            className="block w-full rounded border border-gray-300 px-2 py-1.5 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        {/* Base Price */}
        <div>
          <label
            htmlFor="add-service-basePrice"
            className="block text-xs font-medium text-gray-700 mb-1"
          >
            Base Price (PLN) <span aria-hidden="true" className="text-red-500">*</span>
          </label>
          <input
            id="add-service-basePrice"
            name="basePrice"
            type="number"
            step="0.01"
            min="0.01"
            value={form.basePrice}
            onChange={handleChange}
            placeholder="0.00"
            className="block w-full rounded border border-gray-300 px-2 py-1.5 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
          {fieldErrors.basePrice && (
            <p id="add-service-basePrice-error" className="mt-1 text-xs text-red-600" role="alert">
              {fieldErrors.basePrice}
            </p>
          )}
        </div>
      </div>

      {/* General API error */}
      {fieldErrors.general && (
        <p className="mt-3 text-sm text-red-600" role="alert">
          {fieldErrors.general}
        </p>
      )}

      {/* Submit button */}
      <div className="mt-4">
        <button
          type="submit"
          disabled={submitting}
          className="rounded bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {submitting ? 'Adding…' : 'Add service'}
        </button>
      </div>
    </form>
  );
}
