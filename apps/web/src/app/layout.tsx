import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "barKode",
  description: "Ferry ticketing and passenger boarding with QR codes",
  applicationName: "barKode",
};

export const viewport = { themeColor: "#155e75" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
