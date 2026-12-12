import Link from "next/link";
import { ReactNode } from "react";

/** Page title with an optional subtitle and right-hand slot (stats, actions). */
export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-6">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-wide text-chalk">{title}</h1>
        {subtitle && <p className="mt-1 font-mono text-sm text-chalk-dim">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-end gap-8">{children}</div>}
    </div>
  );
}

/** A single figure with a small label underneath, right-aligned like the squad budget. */
export function Stat({ value, label, tone = "pulse" }: { value: ReactNode; label: string; tone?: "pulse" | "chalk" | "red" }) {
  const color = tone === "pulse" ? "text-pulse" : tone === "red" ? "text-card-red" : "text-chalk";
  return (
    <div className="text-right">
      <div className={`font-mono text-2xl ${color}`}>{value}</div>
      <div className="font-mono text-xs text-chalk-dim">{label}</div>
    </div>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="font-display text-lg font-bold tracking-wide text-chalk">{children}</h2>;
}

/** Bordered panel used for grouped content. */
export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`border border-pulse/30 bg-pitch-panel p-5 ${className}`}>{children}</div>;
}

/** Inline notice: "info" for hints, "warn" for things that block the user. */
export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warn" }) {
  const style = tone === "warn" ? "border-card-red/60 text-card-red" : "border-pulse/40 text-chalk-dim";
  return <div className={`border-l-2 bg-pitch-panel px-4 py-3 font-mono text-sm ${style}`}>{children}</div>;
}

export function Tag({ children, tone = "dim" }: { children: ReactNode; tone?: "dim" | "pulse" | "red" }) {
  const style =
    tone === "pulse" ? "border-pulse text-pulse" : tone === "red" ? "border-card-red text-card-red" : "border-chalk-dim text-chalk-dim";
  return <span className={`border px-1.5 py-0.5 font-mono text-xs ${style}`}>{children}</span>;
}

export function FieldLabel({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="font-mono text-xs uppercase tracking-wider text-chalk-dim">
      {children}
    </label>
  );
}

/** Base for links styled as buttons (matches the global button rule in globals.css). */
export const linkButtonBase = "inline-block rounded-[2px] px-4 py-2 font-mono font-semibold";

/** A link that looks like the primary (teal) button. */
export const primaryLink = `${linkButtonBase} bg-pulse text-pitch hover:opacity-90`;

/** Secondary (outlined) button style, for actions next to a primary button. */
export const secondaryButton =
  "bg-transparent text-chalk-dim border border-chalk-dim hover:text-chalk hover:border-chalk transition-colors";

/** Destructive (outlined red) button style, as used by Sell and Logout. */
export const dangerButton =
  "bg-transparent text-card-red border border-card-red hover:bg-card-red hover:text-pitch transition-colors";

/** Full-width message for pages that need a login. */
export function LoginPrompt({ title, action }: { title: string; action: string }) {
  return (
    <div className="mx-auto max-w-5xl px-6 py-16">
      <h1 className="font-display text-3xl font-bold tracking-wide text-chalk">{title}</h1>
      <p className="mt-3 font-mono text-sm text-chalk-dim">
        <Link href="/login" className="text-pulse underline">Log in</Link> or{" "}
        <Link href="/register" className="text-pulse underline">register</Link> to {action}.
      </p>
    </div>
  );
}

/** For logged-in users who haven't created a squad yet. */
export function NoSquadPrompt({ title, action }: { title: string; action: string }) {
  return (
    <div className="mx-auto max-w-5xl px-6 py-16">
      <h1 className="font-display text-3xl font-bold tracking-wide text-chalk">{title}</h1>
      <p className="mt-3 font-mono text-sm text-chalk-dim">
        <Link href="/squad" className="text-pulse underline">Create your squad</Link> first to {action}.
      </p>
    </div>
  );
}

export function LoadingText({ children }: { children: ReactNode }) {
  return <p className="mx-auto max-w-5xl px-6 py-16 font-mono text-chalk-dim">{children}</p>;
}

export function ErrorText({ children }: { children: ReactNode }) {
  return <p className="mx-auto max-w-5xl px-6 py-16 font-mono text-card-red">Error: {children}</p>;
}
