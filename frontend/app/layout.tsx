import "./globals.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";

import { APP_DESCRIPTION, APP_TITLE } from "@/lib/app-config";

export const metadata: Metadata = {
  title: APP_TITLE,
  description: APP_DESCRIPTION,
};

/** Root application layout for the Next.js App Router shell. */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
