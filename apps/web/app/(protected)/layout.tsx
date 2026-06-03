import { auth } from '@clerk/nextjs/server';
import AppSidebar from '../../src/components/layout/AppSidebar';

export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await auth();
  return (
    <div className="flex min-h-screen">
      <AppSidebar />
      <main className="flex-1 bg-gray-50">{children}</main>
    </div>
  );
}
