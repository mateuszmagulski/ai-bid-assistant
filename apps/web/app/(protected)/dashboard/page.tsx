import Link from 'next/link';

export const metadata = {
  title: 'Dashboard',
};

export default function DashboardPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="mt-1 text-sm text-gray-500">Welcome back</p>
      </div>

      <div className="grid grid-cols-2 gap-4 mt-6">
        <Link
          href="/proposals/new"
          className="rounded-xl bg-indigo-600 p-6 text-white shadow-sm hover:bg-indigo-700 transition-colors"
        >
          <p className="text-base font-semibold">New Proposal</p>
          <p className="mt-1 text-sm opacity-75">
            Create a new client proposal from your rate card
          </p>
        </Link>

        <Link
          href="/rate-card"
          className="rounded-xl bg-white border border-gray-200 p-6 text-gray-900 shadow-sm hover:bg-gray-50 transition-colors"
        >
          <p className="text-base font-semibold">Manage Rate Card</p>
          <p className="mt-1 text-sm opacity-75">
            Add, edit, or deactivate your service items
          </p>
        </Link>
      </div>
    </div>
  );
}
