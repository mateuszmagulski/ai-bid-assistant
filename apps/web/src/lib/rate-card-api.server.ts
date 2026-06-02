import type { ServiceItemDTO } from '@repo/types';
import { apiFetch } from './api-server';

export async function listServiceItems(): Promise<ServiceItemDTO[]> {
  return apiFetch<ServiceItemDTO[]>('/rate-card');
}
