import type { Metadata, Viewport } from "next";
import "./globals.css";
import { BackToTop } from "@/components/BackToTop";
import { PwaRegister } from "@/components/PwaRegister";
import { PushPrompt } from "@/components/PushPrompt";
import { PullToRefresh } from "@/components/PullToRefresh";
import { VendorWhatsNew } from "@/components/VendorWhatsNew";
import ChatSupport from "@/components/ChatSupport";
import Navbar from "@/components/Navbar";
import { CookieNotice } from "@/components/CookieNotice";
import { DailyVisitPing } from "@/components/DailyVisitPing";
import CartDrawer from "@/components/CartDrawer";
import { CartProvider } from "@/context/CartContext";
import { AuthProvider } from "@/context/AuthContext";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "FLA Purchase | Exclusive Designs & Quality Brands",
  description: "Your Style, Curated and Delivered.",
  applicationName: "Flamingo",
  // The name iPhones suggest under "Add to Home Screen".
  appleWebApp: {
    capable: true,
    title: "Flamingo",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: '/icons/favicon-48.png', sizes: '48x48', type: 'image/png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    shortcut: '/icons/favicon-48.png',
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180' }],
  },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased bg-white text-slate-800 font-sans">
        <AuthProvider>
          <CartProvider>
            <Suspense fallback={<div className="h-[72px] bg-white border-b border-slate-100" />}>
              <Navbar />
            </Suspense>
            <CartDrawer />
            {children}
            <CookieNotice />
            <DailyVisitPing />
            <ChatSupport />
            <BackToTop />
            <PwaRegister />
            <PullToRefresh />
            <VendorWhatsNew />
            <PushPrompt />
          </CartProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
