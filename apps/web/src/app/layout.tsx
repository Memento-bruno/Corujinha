import type { Metadata, Viewport } from "next";
import "@fontsource-variable/plus-jakarta-sans";
import "./globals.css";

export const metadata: Metadata = {
  title: "Corujinha",
  description: "Faturas de cartão do casal, divisão e encontro de contas.",
  applicationName: "Corujinha",
  appleWebApp: { capable: true, title: "Corujinha", statusBarStyle: "default" },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  // Ícone da tela de início do iPhone (o Safari não usa o manifest para isso).
  icons: { icon: "/icon.svg", apple: "/apple-touch-icon.png" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#f4f5f7",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-dvh bg-app font-sans antialiased">{children}</body>
    </html>
  );
}
