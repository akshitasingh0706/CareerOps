import type { Metadata } from "next";
import { Suspense } from "react";
import { Geist_Mono, Nunito } from "next/font/google";
import "./globals.css";
import Nav from "@/components/Nav";
import DemoBanner from "@/components/DemoBanner";
import { ToastProvider } from "@/components/Toast";

const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: process.env.NEXT_PUBLIC_DEMO === "1" ? "CareerOps (demo)" : "CareerOps",
  description: "A friendly co-pilot for your job search.",
  ...(process.env.NEXT_PUBLIC_DEMO === "1" ? { robots: { index: false, follow: false } } : {}),
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${nunito.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ToastProvider>
          <DemoBanner />
          <Suspense fallback={<div className="h-12 border-b border-zinc-200 dark:border-zinc-800" />}>
            <Nav />
          </Suspense>
          {children}
        </ToastProvider>
      </body>
    </html>
  );
}
