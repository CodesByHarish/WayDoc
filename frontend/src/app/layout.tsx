import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "WayDoc Govt — Your way through govt documents",
  description:
    "Your way through govt documents. Map conflicting government certificate requirements, uncover published legal exceptions, and generate an actionable resolution roadmap.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable} dark h-full scroll-smooth antialiased`}
    >
      <body className="min-h-full bg-[#09090B] text-zinc-100 font-sans selection:bg-emerald-500/20 selection:text-emerald-200 flex flex-col">
        {children}
      </body>
    </html>
  );
}
