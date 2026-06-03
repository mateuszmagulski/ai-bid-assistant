'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { UserButton } from '@clerk/nextjs';

const navLinks = [
  { label: 'Dashboard', href: '/dashboard' },
  { label: 'Rate Card', href: '/rate-card' },
  { label: 'Proposals', href: '/proposals/new' },
  { label: 'New Proposal', href: '/proposals/new' },
];

export default function AppSidebar() {
  const pathname = usePathname();

  return (
    <aside className="w-56 shrink-0 bg-slate-900 text-white flex flex-col sticky top-0 h-screen">
      <div className="px-5 py-5 text-sm font-bold tracking-wide">
        AI Bid Assistant
      </div>

      <nav className="flex-1 px-2 py-2 space-y-0.5">
        {navLinks.map((link) => {
          const isActive = pathname === link.href;
          return (
            <Link
              key={`${link.label}-${link.href}`}
              href={link.href}
              className={
                isActive
                  ? 'flex items-center gap-3 px-3 py-2 text-sm rounded-lg transition-colors bg-slate-800 text-white'
                  : 'flex items-center gap-3 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 hover:text-white rounded-lg transition-colors'
              }
            >
              {link.label}
            </Link>
          );
        })}
      </nav>

      <div className="px-4 py-4 border-t border-slate-700">
        <UserButton />
      </div>
    </aside>
  );
}
