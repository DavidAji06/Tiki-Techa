"use client";

import { useRouter } from "next/navigation";
import ClubGate from "@/components/ClubGate";
import ChooseColours from "@/components/ChooseColours";
import { Page, Panel } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useClub } from "@/context/ClubContext";
import { clickPoint, setTheme, useTheme } from "@/lib/theme";

export default function SettingsPage() {
  const { username, demo, logout } = useAuth();
  const { reload } = useClub();
  const theme = useTheme();
  const router = useRouter();
  return (
    <ClubGate title="Settings">
      {() => (
        <Page>
          <h1 className="mb-6">Settings</h1>
          <div className="grid max-w-2xl gap-4">
            <Panel title="Your colours">
              <p className="mb-4 text-dim">You can change sides until a season starts, and again when it&apos;s over. You move to the other side&apos;s league.</p>
              <ChooseColours />
            </Panel>
            <Panel title="Appearance">
              <div className="flex gap-2" role="group" aria-label="Theme">
                {(["dark", "light"] as const).map((t) => <button key={t} aria-pressed={theme === t} className={`btn ${theme === t ? "" : "btn-quiet"}`} onClick={(e) => setTheme(t, clickPoint(e))}>{t === "dark" ? "Dark" : "Light"}</button>)}
              </div>
              <p className="mt-3 text-dim">Animations follow your device&apos;s reduced motion setting.</p>
            </Panel>
            <Panel title="Account">
              <p className="mb-4 text-dim">Signed in as <strong className="text-ink">{username}</strong></p>
              <div className="flex flex-wrap gap-2">
                {demo && <button className="btn btn-quiet" onClick={async () => { (await import("@/lib/demo")).resetDemo(); await reload(); router.push("/"); }}>Restart demo</button>}
                <button className="btn btn-danger" onClick={() => { logout(); router.push("/"); }}>{demo ? "Leave demo" : "Log out"}</button>
              </div>
            </Panel>
          </div>
        </Page>
      )}
    </ClubGate>
  );
}
