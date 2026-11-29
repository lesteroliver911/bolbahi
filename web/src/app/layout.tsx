import type { Metadata, Viewport } from "next";
import "@fontsource/mukta/400.css";
import "@fontsource/mukta/500.css";
import "@fontsource/mukta/600.css";
import "@fontsource/mukta/700.css";
import "./globals.css";
import { LangProvider } from "@/lib/lang";

export const metadata: Metadata = {
  title: "बोल बही · BolBahi",
  description: "Voice-first record book for Self-Help Group bookkeepers",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" };

export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="hi">
      <body><LangProvider>{children}</LangProvider></body>
    </html>
  );
}
