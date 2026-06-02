export enum TcxSport {
  Running = "Running",
  Biking = "Biking",
  Other = "Other",
}

export interface TcxActivity {
  sport: TcxSport;
  id: Date;
  laps: TcxLap[];
}

export interface TcxLap {
  startTime: Date;
  totalTimeSeconds: number;
  distanceMeters: number;
  maximumSpeed?: number;
  calories?: number;
  averageHeartRate?: number;
  maximumHeartRate?: number;
  intensity?: string;
  cadence?: number;
  triggerMethod?: string;
  tracks: TcxTrackpoint[];
}

export interface TcxTrackpoint {
  time: Date;
  latitude?: number;
  longitude?: number;
  altitudeMeters?: number;
  distanceMeters?: number;
  heartRate?: number;
  cadence?: number;
  speed?: number;
  runCadence?: number;
  watts?: number;
}
