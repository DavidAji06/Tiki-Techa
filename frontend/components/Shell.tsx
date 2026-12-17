"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode, useState } from "react";
import ChooseColours from "@/components/ChooseColours";
import ColoursBadge from "@/components/ColoursBadge";
import Crest from "@/components/Crest";
import Icon, { IconName } from "@/components/Icon";
import { useAccount } from "@/context/AccountContext";
import { useAuth } from "@/context/AuthContext";
import { Page } from "@/components/ui";
import { useClub } from "@/context/ClubContext";
import { formatPrice } from "@/lib/api";
import { COLOURS } from "@/lib/colours";
import { clickPoint, setTheme, useTheme } from "@/lib/theme";

const NAV: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "Club", icon: "club" },
  { href: "/squad", label: "Squad", icon: "squad" },
  { href: "/league", label: "Leagues", icon: "league" },
  { href: "/matches", label: "Play", icon: "play" },
  { href: "/players", label: "Market", icon: "market" },
  { href: "/fixtures", label: "Fixtures", icon: "fixtures" },
  { href: "/transfers", label: "My transfers", icon: "history" },
  { href: "/scout", label: "AI scout", icon: "scout" },
  { href: "/settings", label: "Settings", icon: "settings" },
];
const SIDEBAR = ["/", "/squad", "/league", "/fixtures", "/matches", "/players", "/transfers", "/scout", "/settings"].map((h) => NAV.find((n) => n.href === h)!);

function Wordmark() {
  return (
    <Link href="/" className="flex items-center gap-2 font-display text-[1.75rem] font-extrabold leading-none">
      <Icon name="ball" size={22} className="text-turf" />Tiki-Techa
    </Link>
  );
}

function ThemeButton() {
  const theme = useTheme();
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button onClick={(e) => setTheme(next, clickPoint(e))} aria-label={`Switch to ${next} theme`} className="grid size-11 place-items-center rounded-md text-dim hover:bg-raised hover:text-ink">
      <Icon name={theme === "dark" ? "sun" : "moon"} />
    </button>
  );
}

/** Accounts from before colours existed choose theirs before carrying on. */
function PickFirst() {
  return (
    <Page>
      <div className="max-w-3xl">
        <h1>Pick your colours</h1>
        <p className="mb-6 mt-2 max-w-[60ch] text-dim">Every manager now belongs to Tempo, Riot or Bastion. Your colours decide how your game looks and which league you play in. None is stronger than the others, and your squad stays as it is.</p>
        <ChooseColours />
      </div>
    </Page>
  );
}

export default function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { token, username, demo, ready, logout } = useAuth();
  const { state } = useClub();
  const { colours } = useAccount();
  const [moreOpen, setMoreOpen] = useState(false);
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  // visitors only have the front page, the market and the two forms, so they get a simple top bar
  if (!ready || !token) {
    return (
      <>
        <header className="flex items-center justify-between gap-4 px-4 py-3 sm:px-8">
          <Wordmark />
          <nav className="flex items-center gap-1 sm:gap-3" aria-label="Main">
            <Link href="/players" className="hidden px-3 py-2 font-semibold hover:text-turf sm:block">Player market</Link>
            <ThemeButton />
            <Link href="/login" className="btn btn-quiet btn-small">Log in</Link>
          </nav>
        </header>
        <main>{children}</main>
      </>
    );
  }

  const signOut = () => {
    setMoreOpen(false);
    logout();
    router.push("/");
  };

  return (
    <div className="lg:grid lg:grid-cols-[13.5rem_minmax(0,1fr)]">
      <a href="#content" className="btn sr-only z-50 focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Skip to content</a>

      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-surface lg:flex">
        <div className="px-5 pb-5 pt-6"><Wordmark /></div>
        <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3" aria-label="Main">
          {SIDEBAR.map((n) => (
            <Link key={n.href} href={n.href} aria-current={isActive(n.href) ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-md px-3 font-semibold ${isActive(n.href) ? "bg-raised text-turf" : "text-dim hover:bg-raised hover:text-ink"}`}>
              <Icon name={n.icon} />{n.label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-line p-3">
          {colours && <Link href="/settings" className="mb-3 flex items-center gap-3 rounded-md px-2 py-1 font-semibold text-turf hover:bg-raised"><ColoursBadge colours={colours} />{COLOURS[colours].name}</Link>}
          <div className="flex items-center gap-3 px-2">
            <Crest name={username ?? "?"} size={38} colours={colours} />
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold">{username}</div>
              <div className="truncate text-sm text-dim">{state.status === "ready" ? `${formatPrice(state.club.squad.budgetRemaining)} to spend` : "Manager"}</div>
            </div>
          </div>
          <div className="mt-2 flex items-center gap-1">
            <button onClick={signOut} className="btn btn-quiet btn-small flex-1">{demo ? "Leave demo" : "Log out"}</button>
            <ThemeButton />
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="flex items-center justify-between border-b border-line bg-surface px-4 py-2 lg:hidden">
          <Wordmark /><ThemeButton />
        </header>
        {demo && (
          <p className="border-b border-line bg-raised px-4 py-2 text-sm sm:px-6 lg:px-8">
            You&apos;re in the demo club. The players and rivals are invented, and nothing is saved to the server.
          </p>
        )}
        <main id="content" tabIndex={-1} className="outline-none">{colours === null ? <PickFirst /> : children}</main>
      </div>

      {moreOpen && (
        <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={() => setMoreOpen(false)}>
          <div id="more-menu" className="absolute inset-x-0 bottom-16 border-t border-line bg-surface p-3" onClick={(e) => e.stopPropagation()}>
            {NAV.slice(5).map((n) => (
              <Link key={n.href} href={n.href} onClick={() => setMoreOpen(false)} className="flex min-h-12 items-center gap-3 rounded-md px-3 font-semibold hover:bg-raised"><Icon name={n.icon} />{n.label}</Link>
            ))}
            <button onClick={signOut} className="btn btn-quiet mt-2 w-full">{demo ? "Leave demo" : "Log out"}</button>
          </div>
        </div>
      )}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-6 border-t border-line bg-surface lg:hidden" aria-label="Main">
        {NAV.slice(0, 5).map((n) => (
          <Link key={n.href} href={n.href} onClick={() => setMoreOpen(false)} aria-current={isActive(n.href) ? "page" : undefined}
            className={`flex flex-col items-center justify-center gap-1 text-xs font-semibold ${isActive(n.href) ? "text-turf" : "text-dim"}`}>
            <Icon name={n.icon} size={20} />{n.label}
          </Link>
        ))}
        <button onClick={() => setMoreOpen((o) => !o)} aria-expanded={moreOpen} aria-controls="more-menu"
          className={`flex flex-col items-center justify-center gap-1 text-xs font-semibold ${moreOpen || NAV.slice(5).some((n) => isActive(n.href)) ? "text-turf" : "text-dim"}`}>
          <Icon name={moreOpen ? "close" : "more"} size={20} />More
        </button>
      </nav>
    </div>
  );
}
