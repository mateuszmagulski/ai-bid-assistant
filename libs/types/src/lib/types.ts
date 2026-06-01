// Placeholder export — real types will be added in subsequent tasks.
export type Placeholder = Record<string, never>;

// ─── Rate Card DTOs ──────────────────────────────────────────────────────────

/**
 * Represents a single service item as returned by the API.
 * basePrice is a string to avoid floating-point precision loss
 * when serialising a Prisma Decimal.
 * Currency is always PLN — it is not exposed in this DTO.
 */
export interface ServiceItemDTO {
  id: string;
  name: string;
  description: string | null;
  basePrice: string;
  active: boolean;
  createdAt: string;
}

/** Payload for creating a new service item. */
export interface CreateServiceItemDTO {
  name: string;
  description?: string;
  basePrice: string | number;
}

/** Payload for patching an existing service item. All fields are optional. */
export interface UpdateServiceItemDTO {
  name?: string;
  description?: string | null;
  basePrice?: string | number;
  active?: boolean;
}
