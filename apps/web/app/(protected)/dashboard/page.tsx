import { auth } from '@clerk/nextjs/server';

export default async function DashboardPage() {
  const { userId } = await auth();

  return (
    <main>
      <p>Logged in as {userId}</p>
    </main>
  );
}
