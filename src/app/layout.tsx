import type { ReactNode } from "react";

export const metadata = { title: "SketchBoard" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
