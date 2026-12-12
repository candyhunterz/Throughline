import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";
import { Navbar } from "@/components/navbar";
import { auth } from "@/lib/auth";
import { ClientProviders } from "@/components/client-providers";
import { countPending } from "@/lib/life/pending";
import { getLifeSettings } from "@/lib/life/common";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Throughline",
  description: "A life remembered, not a life scored.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Throughline",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#14b8a6",
};

/** What the navbar needs about life data. A failure here never takes the whole page down. */
async function navState(userId: string) {
  try {
    const [pendingCount, settings] = await Promise.all([countPending(userId), getLifeSettings(userId)]);
    return { pendingCount, aiUsageEnabled: settings.aiUsageEnabled };
  } catch (error) {
    console.error(`[layout] navbar state unavailable: ${error instanceof Error ? error.name : typeof error}`);
    return null;
  }
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await auth();
  const nav = session?.user?.id ? await navState(session.user.id) : null;

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="apple-touch-icon" href="/icons/icon-192x192.png" />
      </head>
      <body
        className={`${inter.variable} ${jetbrainsMono.variable} font-sans antialiased`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
        >
          {session?.user && (
            <Navbar user={session.user} pendingCount={nav?.pendingCount ?? 0} aiUsageEnabled={nav?.aiUsageEnabled ?? false} />
          )}
          <main className={session?.user ? "pt-16" : ""}>
            {children}
          </main>
          {session?.user && <ClientProviders />}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
