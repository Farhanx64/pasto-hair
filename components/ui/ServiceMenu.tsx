import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { Service } from "@/payload-types";

export function ServiceMenu({ services }: { services: Service[] }) {
  if (!services.length)
    return (
      <div className="empty-state">
        <span className="section-kicker">THE MENU</span>
        <h3>Fresh lineup loading.</h3>
        <p>Services will appear here as soon as the shop publishes them.</p>
      </div>
    );
  return (
    <div className="service-menu">
      {services.map((service, i) => (
        <Link
          className="service-row"
          key={service.id}
          href={`/booking?service=${service.id}`}
          aria-label={`Book ${service.name}, ${service.durationMinutes} minutes, $${service.price}`}
        >
          <span className="service-number" aria-hidden="true">
            {String(i + 1).padStart(2, "0")}
          </span>
          <div className="service-detail">
            <h3>{service.name}</h3>
            {service.description && <p>{service.description}</p>}
            <span className="service-duration">
              {service.durationMinutes} min
            </span>
          </div>
          <span className="service-price">${service.price}</span>
          <span className="service-arrow">
            <ArrowUpRight size={24} aria-hidden="true" />
          </span>
        </Link>
      ))}
    </div>
  );
}
