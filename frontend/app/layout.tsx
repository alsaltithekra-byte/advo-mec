import "./globals.css";
import type { ReactNode } from "react";

export const metadata = {
  title: "ADVO",
  description: "Adventure platform for explorers and guides"
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
