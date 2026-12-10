import type { Metadata } from "next";
import { Hanken_Grotesk } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/Toast";
import { LOGO_SHARE_SRC } from "@/lib/logo";

// Downloaded at build time and served from this site.
const hanken = Hanken_Grotesk({ subsets: ["latin", "latin-ext"], variable: "--font-hanken" });

export const metadata: Metadata = {
  title: "ACHARIYA Online Examination Portal",
  description: "ACHARIYA Online Examination and Assessment System",
  metadataBase: new URL('https://achariya-assessment-portal.vercel.app/'),
  openGraph: {
    title: "ACHARIYA Assessment Portal",
    description: "ACHARIYA Online Examination and Assessment System",
    url: 'https://achariya-assessment-portal.vercel.app/',
    siteName: 'ACHARIYA Assessment Portal',
    images: [
      {
        url: LOGO_SHARE_SRC,
        width: 1200,
        height: 630,
        alt: 'ACHARIYA Assessment Portal',
      },
    ],
    locale: 'en_US',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: "ACHARIYA Assessment Portal",
    description: "ACHARIYA Online Examination and Assessment System",
    images: [LOGO_SHARE_SRC],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`h-full ${hanken.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        <ToastProvider>
          {children}
        </ToastProvider>
      </body>
    </html>
  );
}

