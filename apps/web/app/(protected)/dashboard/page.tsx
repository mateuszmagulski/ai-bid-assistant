import { auth } from '@clerk/nextjs/server';
import { apiFetch } from '../../../src/lib/api-client';

export default async function DashboardPage() {
  const { userId } = await auth();
  const health = await apiFetch<{ status: string }>('/health');

  return (
    <main>
      <p>Logged in as {userId}</p>
      <p>API status: {health.status}</p>
    </main>
  );
}
