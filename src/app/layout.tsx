import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
});

export const metadata: Metadata = {
  title: "ALVIORA POS | Cloud Point of Sale by Alviora Technologies",
  description:
    "All-in-one multi-business Point of Sale, Inventory, and Analytics platform by Alviora Technologies.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${plusJakarta.variable}`}>
      <body className="bg-slate-50 font-sans text-slate-900 antialiased selection:bg-cyan-500/20 selection:text-blue-900">
        {children}
      </body>
    </html>
  );
}