import type { PhotoFocus } from "@/data/kinfolk-data";

/** Data tim ringkas (aman dikirim ke komponen klien). */
export interface TeamLite {
  id: number;
  name: string;
  tag: string;
  color: string;
  players: { name: string; nickname: string; avatar: string; cutout: string; face?: { x: number; y: number; w: number }; focus?: PhotoFocus }[];
}

export interface MatchLite {
  id: string;
  round: number;
  home: TeamLite;
  away: TeamLite;
  score: [number, number] | null;
}

export interface WeekLite {
  week: number;
  dateLabel: string;
  played: boolean;
  sessions: { label: string; time: string; round: number; matches: MatchLite[] }[];
}
