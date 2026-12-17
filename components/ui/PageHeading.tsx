import { Barcode } from "./Brand";

export function PageHeading({
  number,
  eyebrow,
  title,
  children,
}: {
  number: string;
  eyebrow: string;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="page-heading">
      <div className="section-meta">
        <span>
          {number} / {eyebrow}
        </span>
        <Barcode />
      </div>
      <h1 className="display-title">{title}</h1>
      {children && <div className="page-intro">{children}</div>}
    </header>
  );
}
