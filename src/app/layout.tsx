import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Gym Up — Your fitness journey, connected",
  description:
    "Abeokuta fitness pilot: verified local gyms, supportive crews, workout logging, and Scan & Track My Calories with Nigerian food intelligence.",
  manifest: "/manifest.json",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0F262E",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#f4f7f7] text-[#0f262e] antialiased">
        {children}
      </body>
    </html>
  );
}
