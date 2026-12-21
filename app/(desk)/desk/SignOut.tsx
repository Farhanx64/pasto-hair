"use client";

import { useRouter } from "next/navigation";

export function SignOut() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={async () => {
        await fetch("/api/users/logout", { method: "POST", credentials: "include" });
        router.refresh();
      }}
      className="h-11 px-2 text-sm text-muted"
    >
      Sign out
    </button>
  );
}
