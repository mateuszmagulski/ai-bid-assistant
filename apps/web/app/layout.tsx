import { ClerkProvider } from '@clerk/nextjs';
import { Toaster } from 'sonner';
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
        <body>
          {children}
          <Toaster position="bottom-right" />
        </body>
      </html>
    </ClerkProvider>
  );
}
