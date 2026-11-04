import { LogOut, PauseCircle, ShieldOff, TimerOff } from "lucide-react";
import { BrandLogo } from "@/components/shell/brand-mark";
import { BRAND } from "@/lib/brand";
import { signOutAction } from "@/app/login/actions";

/** What a signed-in person sees when the evaluation is paused or has ended, or their access was removed. */
export function AccessBlocked({ reason, message, contact }: { reason: "paused" | "ended" | "revoked"; message: string; contact: string }) {
  const Icon = reason === "paused" ? PauseCircle : reason === "ended" ? TimerOff : ShieldOff;
  const text = contact ? message.replace(` Contact ${contact}.`, "") : message;
  const title = reason === "paused" ? "The evaluation is paused" : reason === "ended" ? "The evaluation has ended" : "Your access has been removed";
  return (
    <main className="grid min-h-screen place-items-center p-6">
      <div className="w-full max-w-md rounded-2xl border bg-card p-6 text-center shadow-sm">
        <div className="mb-5 flex justify-center"><BrandLogo height={36} /></div>
        <Icon className="mx-auto size-8 text-brand-amber" aria-hidden />
        <h1 className="mt-3 text-xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{text || `Thank you for trying the ${BRAND.productName}.`}</p>
        {contact && <a href={`mailto:${contact}`} className="mt-4 inline-block text-sm font-medium text-brand-violet-soft hover:underline">{contact}</a>}
        <form action={signOutAction} className="mt-6">
          <button type="submit" className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm hover:bg-muted"><LogOut className="size-4" /> Sign out</button>
        </form>
      </div>
    </main>
  );
}
