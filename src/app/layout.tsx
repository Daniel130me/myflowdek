import type { Metadata } from "next";
import React from "react";
import { ThemeProvider } from "next-themes";
import "./globals.css";
import { SessionProvider } from "@/components/providers/SessionProvider";

export const metadata: Metadata = {
  title: "Flowdek - Workflow & Task Management",
  description: "Modern workflow and task management application built with Next.js, TypeScript, and Tailwind CSS.",
  keywords: ["Flowdek", "workflow", "task management", "Next.js", "TypeScript", "Tailwind CSS"],
  authors: [{ name: "Flowdek Team" }],
  openGraph: {
    title: "Flowdek",
    description: "Workflow and task management",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Flowdek",
    description: "Workflow and task management",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased bg-background text-foreground" suppressHydrationWarning>
        {/* Theme lives on <html> as a `dark` class (see globals.css tokens).
            storageKey matches the legacy localStorage key so existing users'
            saved preference survives the migration. `suppressHydrationWarning`
            on <html> is required by next-themes' no-flash script. */}
        <ThemeProvider
          attribute="class"
          storageKey="flowdeck-theme"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <SessionProvider>
            {children}
          </SessionProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}