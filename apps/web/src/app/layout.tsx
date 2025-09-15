import { Providers } from '@/components/providers';
import { UserNav } from '@/components/user-nav';
import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: {
    default: 'ShitakeLearn - AI-Powered Flashcard Generator',
    template: '%s | ShitakeLearn'
  },
  description: 'Convert your documents, presentations, and images into language-learning flashcards using AI. Support for multiple languages and file formats.',
  keywords: ['flashcards', 'language learning', 'AI', 'OCR', 'education', 'study'],
  authors: [{ name: 'ShitakeLearn Team' }],
  creator: 'ShitakeLearn',
  publisher: 'ShitakeLearn',
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'),
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
    title: 'ShitakeLearn - AI-Powered Flashcard Generator',
    description: 'Convert your documents into language-learning flashcards with AI',
    siteName: 'ShitakeLearn',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'ShitakeLearn - AI-Powered Flashcard Generator',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ShitakeLearn - AI-Powered Flashcard Generator',
    description: 'Convert your documents into language-learning flashcards with AI',
    images: ['/og-image.png'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
    ],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
    other: [
      {
        rel: 'mask-icon',
        url: '/safari-pinned-tab.svg',
        color: '#3b82f6',
      },
    ],
  },
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={inter.className}>
        <Providers>
          <div className="min-h-screen bg-background font-sans antialiased">
            <div className="relative flex min-h-screen flex-col">
              <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
                <div className="container flex h-14 items-center">
                  {/* Logo and main nav */}
                  <div className="mr-4 flex md:hidden">
                    <a className="flex items-center space-x-2" href="/">
                      <span className="text-2xl">🍄</span>
                      <span className="font-bold">ShitakeLearn</span>
                    </a>
                  </div>
                  
                  <div className="mr-4 hidden md:flex">
                    <a className="mr-6 flex items-center space-x-2" href="/">
                      <span className="text-2xl">🍄</span>
                      <span className="hidden font-bold sm:inline-block">
                        ShitakeLearn
                      </span>
                    </a>
                    <nav className="flex items-center space-x-6 text-sm font-medium">
                      <a
                        className="transition-colors hover:text-foreground/80 text-foreground"
                        href="/"
                      >
                        Generate
                      </a>
                      <a
                        className="transition-colors hover:text-foreground/80 text-foreground/60"
                        href="/history"
                      >
                        History
                      </a>
                      <a
                        className="transition-colors hover:text-foreground/80 text-foreground/60"
                        href="/test"
                      >
                        Test
                      </a>
                      <a
                        className="transition-colors hover:text-foreground/80 text-foreground/60"
                        href="/dev"
                      >
                        Dev
                      </a>
                    </nav>
                  </div>
                  
                  {/* User nav and mobile menu */}
                  <div className="flex flex-1 items-center justify-end space-x-2">
                    <UserNav />
                  </div>
                </div>
              </header>
              <main className="flex-1">
                {children}
              </main>
              <footer className="border-t py-6 md:px-8 md:py-0">
                <div className="container flex flex-col items-center justify-between gap-4 md:h-24 md:flex-row">
                  <div className="flex flex-col items-center gap-4 px-8 md:flex-row md:gap-2 md:px-0">
                    <span className="text-2xl">🍄</span>
                    <p className="text-center text-sm leading-loose text-muted-foreground md:text-left">
                      Built with Next.js, Supabase, and AI. Open source on{" "}
                      <a
                        href="#"
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium underline underline-offset-4"
                      >
                        GitHub
                      </a>
                      .
                    </p>
                  </div>
                  <div className="flex items-center space-x-4 text-sm text-muted-foreground">
                    <a href="/privacy" className="hover:text-foreground transition-colors">
                      Privacy
                    </a>
                    <a href="/terms" className="hover:text-foreground transition-colors">
                      Terms
                    </a>
                    <div className="text-xs">
                      v{process.env.NEXT_PUBLIC_APP_VERSION || '1.0.0'}
                    </div>
                  </div>
                </div>
              </footer>
            </div>
          </div>
        </Providers>
      </body>
    </html>
  );
}
