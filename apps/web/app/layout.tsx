import { ClerkProvider } from '@clerk/nextjs';
import './global.css';

export const metadata = {
  title: 'AI Bid Assistant',
  description: 'Generate professional client proposals in minutes',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ClerkProvider>
      <html lang="en">
        <body>{children}</body>
      </html>
    </ClerkProvider>
  );
}
