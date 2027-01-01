type ServiceRef = string | { id?: string | null } | null | undefined;

export interface AddonServiceLimits {
  services?: ServiceRef[] | null;
}

export function addonServiceIds(addon: AddonServiceLimits): string[] {
  return (addon.services ?? [])
    .map((ref) => (typeof ref === "string" ? ref : ref?.id ?? null))
    .filter((id): id is string => typeof id === "string" && id.length > 0);
}

export function addonAllowedFor(addon: AddonServiceLimits, serviceId: string): boolean {
  const ids = addonServiceIds(addon);
  return ids.length === 0 || ids.includes(serviceId);
}
