import { auth } from '@clerk/nextjs/server';
import { listServiceItems } from '../../../src/lib/rate-card-api';
import { RateCardTable } from '../../../src/components/rate-card/RateCardTable';

export const metadata = {
  title: 'Rate Card',
};

export default async function RateCardPage() {
  // auth() is called for defensive explicitness; the (protected) layout's
  // clerkMiddleware guarantees the user is authenticated before reaching here.
  await auth();

  const items = await listServiceItems();

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Rate Card</h1>
        <p className="mt-1 text-sm text-gray-500">
          Manage your service items and their base prices.
        </p>
      </div>

      <div className="rounded-lg border border-gray-200 bg-white shadow-sm">
        <RateCardTable initialItems={items} />
      </div>
    </main>
  );
}
