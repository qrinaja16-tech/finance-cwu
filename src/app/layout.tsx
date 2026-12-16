import type { Metadata, Viewport } from 'next';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { VisitTracker } from '@/components/VisitTracker';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
  weight: ['500', '600', '700', '800'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Transparansi Sisa Kas | CWU UNUJA',
  description:
    'Sistem transparansi, aspirasi penggunaan dana, dan penyetoran sisa kas resmi Club Wirausaha UNUJA (Universitas Nurul Jadid).',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#064E3B',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`${inter.variable} ${jakarta.variable}`}>
      <body className="flex min-h-screen flex-col bg-slate-50 font-sans text-slate-900">
        <VisitTracker />
        <Navbar />
        <main className="w-full min-w-0 flex-1 overflow-x-clip pb-20 md:pb-0">{children}</main>
        <div className="pb-16 md:pb-0">
          <Footer />
        </div>
      </body>
    </html>
  );
}
