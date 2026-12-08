import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mini DPP",
  description: "Denim ürünleri için dijital ürün pasaportu: JSON-LD, QR ve rol bazlı karbon verisi.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
