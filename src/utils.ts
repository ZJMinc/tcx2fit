import { TcxSport } from "./types.js";

export function degreesToSemicircles(degrees: number): number {
  return Math.round(degrees * (2147483648 / 180));
}

export interface SportMapping {
  sport: string;
  subSport?: string;
}

const SPORT_MAP: Record<TcxSport, SportMapping> = {
  [TcxSport.Running]: { sport: "running", subSport: "street" },
  [TcxSport.Biking]: { sport: "cycling", subSport: "road" },
  [TcxSport.Other]: { sport: "generic", subSport: "generic" },
};

export function mapSport(tcxSport: TcxSport): SportMapping {
  return SPORT_MAP[tcxSport] ?? SPORT_MAP[TcxSport.Other];
}

export function mapIntensity(tcxIntensity?: string): string {
  switch (tcxIntensity) {
    case "Active":
      return "active";
    case "Resting":
      return "rest";
    default:
      return "active";
  }
}

export function mapLapTrigger(tcxTrigger?: string): string {
  switch (tcxTrigger) {
    case "Manual":
      return "manual";
    case "Distance":
      return "distance";
    case "Time":
      return "time";
    case "Location":
      return "positionLap";
    case "HeartRate":
      return "manual";
    case "FitnessEquipment":
      return "fitnessEquipment";
    default:
      return "manual";
  }
}
