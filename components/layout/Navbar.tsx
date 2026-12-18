"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { Brand } from "@/components/ui/Brand";
import { ThemeToggle } from "./ThemeToggle";

const links = [
  { href: "/pricing", label: "The menu" },
  { href: "/gallery", label: "The cuts" },
  { href: "/account", label: "Your account" },
];

export function Navbar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLElement>(null);
  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    const outside = (event: PointerEvent) => {
      if (!header.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", escape);
    document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("keydown", escape);
      document.removeEventListener("pointerdown", outside);
    };
  }, [open]);

  return (
    <header
      ref={header}
      className="site-header"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
    >
      <div className="nav-inner">
        <Link
          href="/"
          className="nav-brand"
          aria-label="Pasto Hair home"
          onClick={close}
        >
          <Brand />
        </Link>
        <nav className="desktop-nav" aria-label="Main navigation">
          {links.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname.startsWith(href) ? "page" : undefined}
            >
              {label}
            </Link>
          ))}
        </nav>
        <div className="nav-controls">
          <ThemeToggle />
          <Link href="/booking" className="nav-book" onClick={close}>
            Book<span className="nav-book-extra"> a cut</span>
            <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
          <button
            ref={trigger}
            type="button"
            className="menu-toggle"
            onClick={() => setOpen(!open)}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-menu"
          >
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>
      <nav
        id="mobile-menu"
        className="mobile-nav"
        aria-label="Mobile navigation"
        hidden={!open}
      >
        {links.map(({ href, label }, i) => (
          <Link
            key={href}
            href={href}
            onClick={close}
            aria-current={pathname.startsWith(href) ? "page" : undefined}
          >
            <span className="nav-index">0{i + 1}</span>
            {label}
            <ArrowUpRight size={22} aria-hidden="true" />
          </Link>
        ))}
        <p>Sharp cuts. Your own way.</p>
      </nav>
    </header>
  );
}
