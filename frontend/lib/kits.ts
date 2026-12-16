// Plain two-colour shirts by club short name: enough to recognise a side without using badges.
const KITS: Record<string, [string, string]> = {
  ARS: ["#c8202f", "#f3f1ec"], AVL: ["#6d1a36", "#8fb8d8"], BOU: ["#b3212c", "#1b1b1d"], BRE: ["#c92a2f", "#f3f1ec"],
  BHA: ["#1f5fae", "#f3f1ec"], BUR: ["#6b1d38", "#8ab4d6"], CHE: ["#1c4a9c", "#1c4a9c"], COV: ["#7fb2dc", "#f3f1ec"],
  CRY: ["#1f4f9e", "#c22a35"], EVE: ["#22459c", "#f3f1ec"], FUL: ["#f3f1ec", "#1c1c1e"], HUL: ["#e09a2b", "#1c1c1e"],
  IPS: ["#2a55a5", "#f3f1ec"], LEE: ["#f3f1ec", "#26488f"], LEI: ["#234c9f", "#f3f1ec"], LIV: ["#b51f2d", "#b51f2d"],
  MCI: ["#7db4dc", "#f3f1ec"], MUN: ["#c1272d", "#1c1c1e"], NEW: ["#1f1f22", "#f3f1ec"], NFO: ["#c62630", "#f3f1ec"],
  SHU: ["#c4242e", "#f3f1ec"], SOU: ["#c62630", "#f3f1ec"], SUN: ["#c9252f", "#f3f1ec"], TOT: ["#f3f1ec", "#1d2a4d"],
  WHU: ["#73203b", "#8ab4d6"], WOL: ["#dd9c2c", "#1c1c1e"],
};
export const kitFor = (shortName: string): [string, string] => KITS[shortName] ?? ["#5d7365", "#f3f1ec"];
