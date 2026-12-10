import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import SignupForm from "@/components/SignupForm";
import { DISCLAIMER, PRODUCT_NAME } from "@/lib/catalog";

export const metadata: Metadata = {
  title: PRODUCT_NAME,
  description: "Screen drone parts against public US supply-chain rules. A screening aid, not a certification.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <div className="header-row">
            <div>
              <p className="wordmark">{PRODUCT_NAME}</p>
              <p className="tagline">Screening desk for drone parts</p>
            </div>
            <nav>
              <Link href="/">Lookup</Link>
              <Link href="/bom">BOM</Link>
              <Link href="/lists">Lists</Link>
              <Link href="/privacy">Privacy</Link>
              <Link href="/terms">Terms</Link>
            </nav>
          </div>
        </header>
        <main className="wrap">
          <p className="banner">
            <strong>Screening result, not a certification.</strong> {DISCLAIMER}
          </p>
          {children}
        </main>
        <footer className="site-footer">
          <div className="wrap">
            <div>
              <h2>List-change updates</h2>
              <p className="small">
                Leave an email if you want to hear when a loaded list changes. Nothing is sent from this build. Saved projects and accounts are not in this version.
              </p>
            </div>
            <SignupForm source="footer" />
          </div>
        </footer>
      </body>
    </html>
  );
}
