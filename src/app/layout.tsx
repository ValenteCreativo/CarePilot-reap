import type { Metadata, Viewport } from "next";
import { PwaSetup } from "@/components/pwa/install";
import { Toaster } from "@/components/ui/sonner";
import localFont from "next/font/local";
import "./globals.css";
import "./fonts/font-classes.css";

const dmSans = localFont({
  src: "./fonts/DMSans-VariableFont_opsz,wght.ttf",
  variable: "--font-dm-sans",
  weight: "100 900",
  style: "normal",
  display: "swap",
});

const parisienne = localFont({
  src: "./fonts/Parisienne-Regular.ttf",
  variable: "--font-parisienne",
  weight: "400",
  style: "normal",
  display: "swap",
});

const ultra = localFont({
  src: "./fonts/Ultra-Regular.ttf",
  variable: "--font-ultra",
  weight: "400",
  style: "normal",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://carepilot-2.vercel.app"),
  openGraph: { title: "CarePilot — Cuidamos juntos", description: "Organiza el cuidado, comparte responsabilidades y gastos, y conversa con Quak.", locale: "es_MX", type: "website" },
  twitter: { card: "summary_large_image" },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "CarePilot" },
  icons: { apple: "/icon.png" },
  title: "CarePilot — Cuidamos juntos",
  description:
    "Organiza el cuidado, comparte responsabilidades y gastos, y conversa con Quak. Un mismo espacio para quienes cuidan en equipo.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#1d6559" };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className={`${dmSans.variable} ${parisienne.variable} ${ultra.variable}`} suppressHydrationWarning>
      <body className="font-dm-sans antialiased min-h-screen bg-background">
        <PwaSetup />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
