import Link from "next/link";
import { ReactNode } from "react";
import Icon from "@/components/Icon";
import { formatChange } from "@/lib/api";
import { Outcome } from "@/lib/match";

export function Page({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-[84rem] px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">{children}</div>;
}

export function PageHeader({ title, children, aside }: { title: string; children?: ReactNode; aside?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div>
        <h1>{title}</h1>
        {children && <p className="mt-2 max-w-[60ch] text-dim">{children}</p>}
      </div>
      {aside}
    </header>
  );
}

export function Panel({ title, action, children, className = "", flush = false }: { title?: string; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={`panel min-w-0 ${className}`}>
      {title && (
        <div className="flex items-center justify-between gap-4 px-5 pb-3 pt-4">
          <h2>{title}</h2>
          {action}
        </div>
      )}
      <div className={flush ? "" : title ? "px-5 pb-5" : "p-5"}>{children}</div>
    </section>
  );
}

/** Figures that belong together, in one strip rather than a card each. */
export function Figures({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="flex flex-wrap gap-x-8 gap-y-3">
      {items.map((i) => (
        <div key={i.label} className="flex flex-col-reverse">
          <dt className="text-sm text-dim">{i.label}</dt>
          <dd className="font-display text-3xl font-bold leading-none">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}

const OUTCOME = { W: ["Won", "bg-up text-ground"], D: ["Drew", "bg-level text-ground"], L: ["Lost", "bg-down text-ground"] } as const;

export function OutcomeMark({ outcome }: { outcome: Outcome }) {
  const [label, style] = OUTCOME[outcome];
  return <span title={label} className={`inline-grid size-6 place-items-center rounded text-sm font-bold ${style}`}>{outcome}</span>;
}

/** Recent results, latest last. The last `added` are new since they were last seen: they pop in and the others make room. */
export function Form({ form, added = 0 }: { form: string; added?: number }) {
  if (!form) return <span className="text-dim">None yet</span>;
  const fresh = Math.min(added, form.length);
  // the row only moves along once it is full; until then new results land in empty space
  const moves = fresh > 0 && form.length === 5;
  return (
    <span className="inline-flex gap-1">
      {[...form].map((o, i) => (
        <span key={i} className={`inline-flex ${i >= form.length - fresh ? "pop-in" : moves ? "form-shift" : ""}`} style={moves ? { "--added": fresh } as React.CSSProperties : undefined}>
          <OutcomeMark outcome={o as Outcome} />
        </span>
      ))}
    </span>
  );
}

export function Change({ value, className = "" }: { value: number; className?: string }) {
  if (!value) return <span className={`text-dim ${className}`}>No change</span>;
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap font-semibold ${value > 0 ? "text-up" : "text-down"} ${className}`}>
      <Icon name={value > 0 ? "up" : "down"} size={11} />{formatChange(value)}
    </span>
  );
}

export function Movement({ from, to }: { from: number; to: number }) {
  if (!from || from === to) return <span className="inline-block w-7 text-center text-dim" title="No movement today">=</span>;
  const up = from > to;
  return (
    <span className={`inline-flex w-7 items-center justify-center gap-0.5 text-sm font-semibold ${up ? "text-up" : "text-down"}`} title={`${up ? "Up" : "Down"} ${Math.abs(from - to)} today`}>
      <Icon name={up ? "up" : "down"} size={10} />{Math.abs(from - to)}
    </span>
  );
}

export function Kind({ league }: { league: boolean }) {
  return <span className={`whitespace-nowrap rounded px-2 py-0.5 text-sm font-semibold ${league ? "bg-raised text-turf" : "bg-raised text-dim"}`}>{league ? "League" : "Friendly"}</span>;
}

export function EmptyState({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 py-4">
      <h3 className="text-2xl">{title}</h3>
      <p className="max-w-[52ch] text-dim">{children}</p>
      {action}
    </div>
  );
}

export function Skeleton() {
  return (
    <Page>
      <div role="status" aria-label="Loading">
        <div className="bone h-12 w-64" />
        <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_22rem]">
          <div className="bone h-80" />
          <div className="bone h-80" />
          <div className="bone h-40" />
          <div className="bone h-40" />
        </div>
      </div>
    </Page>
  );
}

export function LeagueMissing() {
  return (
    <EmptyState title="The league isn't available" action={<Link href="/matches" className="btn">Play a friendly</Link>}>
      The game server didn&apos;t send the table. You can still play friendlies.
    </EmptyState>
  );
}
