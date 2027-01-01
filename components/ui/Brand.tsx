export function Brand({ className = "" }: { className?: string }) {
  return <span className={`brand-wordmark ${className}`}>PASTO.HAIR</span>;
}

export function Barcode({ className = "" }: { className?: string }) {
  return <span className={`brand-barcode ${className}`} aria-hidden="true" />;
}
