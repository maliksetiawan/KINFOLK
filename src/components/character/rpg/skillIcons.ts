// Ikon tiap skill tree (lucide) — dipakai HUD pertarungan & menu profil.
import {
  Atom,
  Axe,
  BatteryCharging,
  Bomb,
  Droplets,
  Eye,
  Flame,
  Footprints,
  Ghost,
  Hammer,
  HeartPulse,
  Link,
  Moon,
  Mountain,
  Orbit,
  Satellite,
  Shield,
  Sparkles,
  Swords,
  Target,
  Zap,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  iron_slash: Swords,
  crimson_dash: Droplets,
  bloodlust: HeartPulse,
  ragnarok: Axe,
  aegis_bash: Shield,
  stone_skin: Mountain,
  earthshatter: Hammer,
  rapid_shot: Target,
  piercing_rail: Zap,
  eagle_eye: Eye,
  orbital_snipe: Satellite,
  backflip_trap: Bomb,
  quickstep: Footprints,
  starfall: Sparkles,
  arcane_bolt: Orbit,
  void_nova: Atom,
  arcane_overload: BatteryCharging,
  eclipse: Moon,
  shadow_chains: Link,
  soul_siphon: Ghost,
  astral_meteor: Flame,
};

export function skillIcon(id: string | null | undefined): LucideIcon {
  return (id && ICONS[id.split(".")[1]]) || Sparkles;
}
