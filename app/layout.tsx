import type { Metadata, Viewport } from "next";
import { Fraunces, Geist, Geist_Mono } from "next/font/google";

import { AppStateProvider } from "@/components/app-state";
import { Shell } from "@/components/shell";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const display = Fraunces({
  variable: "--font-display-family",
  subsets: ["latin"],
});

const themeScript = `
try {
  var theme = localStorage.getItem("meridian-theme");
  if (theme === "light") document.documentElement.classList.remove("dark");
  else document.documentElement.classList.add("dark");
} catch (e) {}
`;

export const metadata: Metadata = {
  title: "Meridian",
  description: "A personal agent for a model you host, with sessions, skills, and bounded memory.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${display.variable} dark h-dvh antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="h-dvh overflow-hidden">
        <AppStateProvider>
          <Shell>{children}</Shell>
        </AppStateProvider>
      {/* impeccable-live-start */}
      <script
        dangerouslySetInnerHTML={{
          __html: `(function(){var h=location.hostname;if(h!=="localhost"&&h!=="127.0.0.1"&&h!=="::1")return;var s=document.createElement("script");s.src="http://localhost:8400/live.js?token=6f107925-6ec9-4617-bfcd-1091b4905605";s.async=true;document.body.appendChild(s);})();`,
        }}
      />
      {/* impeccable-live-end */}
</body>
    </html>
  );
}
