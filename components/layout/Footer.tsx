import Link from "next/link";
import { ArrowUpRight, Scissors } from "lucide-react";
import { Brand, Barcode } from "@/components/ui/Brand";
import { ActionLink } from "@/components/ui/ActionLink";

export function Footer({
  hideMobileCTA = false,
}: { hideMobileCTA?: boolean } = {}) {
  return (
    <>
      <footer
        className={`site-footer ${hideMobileCTA ? "" : "with-mobile-cta"}`}
      >
        <div className="site-container">
          <div className="footer-top">
            <div>
              <span className="section-kicker">NEXT UP: YOU.</span>
              <h2 className="footer-title">
                Make it
                <br />
                <span>a fresh one.</span>
              </h2>
            </div>
            <ActionLink href="/booking">Book your cut</ActionLink>
          </div>
          <div className="footer-middle">
            <p>
              Built for sharp cuts
              <br />
              and sharper presence.
            </p>
            <nav aria-label="Footer navigation">
              <Link href="/pricing">Pricing</Link>
              <Link href="/gallery">Gallery</Link>
              <Link href="/account">Account</Link>
              <Link href="/terms">Terms of Service</Link>
            </nav>
            <Barcode />
          </div>
          <div className="footer-brand">
            <Brand />
            <Scissors aria-hidden="true" />
          </div>
          <div className="footer-bottom">
            <span>© {new Date().getFullYear()} Pasto Hair</span>
            <span>GOOD HAIR. GOOD ENERGY.</span>
          </div>
        </div>
      </footer>
      {!hideMobileCTA && (
        <div className="mobile-book-bar">
          <span>
            Your next
            <br />
            <strong>fresh start.</strong>
          </span>
          <Link href="/booking" className="action-link action-primary">
            Book a cut
            <ArrowUpRight size={20} aria-hidden="true" />
          </Link>
        </div>
      )}
    </>
  );
}
