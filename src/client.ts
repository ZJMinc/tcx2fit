// Client-side entry point — bundles parser + converter for browser use
import { Encoder, Profile } from "@garmin/fitsdk";
import { XMLParser } from "fast-xml-parser";

// ── types.ts ──
enum TcxSport { Running = "Running", Biking = "Biking", Other = "Other" }
interface TcxActivity { sport: TcxSport; id: Date; laps: TcxLap[] }
interface TcxLap {
  startTime: Date; totalTimeSeconds: number; distanceMeters: number;
  maximumSpeed?: number; calories?: number; averageHeartRate?: number;
  maximumHeartRate?: number; intensity?: string; cadence?: number;
  triggerMethod?: string; tracks: TcxTrackpoint[];
}
interface TcxTrackpoint {
  time: Date; latitude?: number; longitude?: number; altitudeMeters?: number;
  distanceMeters?: number; heartRate?: number; cadence?: number;
  speed?: number; runCadence?: number; watts?: number;
}

// ── utils.ts ──
function degreesToSemicircles(degrees: number): number {
  return Math.round(degrees * (2147483648 / 180));
}
function mapSport(s: TcxSport) {
  if (s === TcxSport.Running) return { sport: "running", subSport: "street" };
  if (s === TcxSport.Biking) return { sport: "cycling", subSport: "road" };
  return { sport: "generic", subSport: "generic" };
}
function mapIntensity(i?: string) { return i === "Resting" ? "rest" : "active"; }
function mapLapTrigger(t?: string) {
  const m: Record<string, string> = { Manual: "manual", Distance: "distance", Time: "time", Location: "positionLap", HeartRate: "manual", FitnessEquipment: "fitnessEquipment" };
  return m[t ?? ""] ?? "manual";
}

// ── parser.ts ──
const xmlParser = new XMLParser({
  removeNSPrefix: true, ignoreAttributes: false, attributeNamePrefix: "@_",
  parseTagValue: true, parseAttributeValue: true,
  isArray: (n) => ["Activity", "Lap", "Track", "Trackpoint"].includes(n),
});

function parseTcx(xml: string): TcxActivity[] {
  const parsed = xmlParser.parse(xml);
  const acts = parsed?.TrainingCenterDatabase?.Activities?.Activity;
  if (!acts) throw new Error("No <Activities> found in TCX file");
  return (Array.isArray(acts) ? acts : [acts]).map((a: any) => {
    const sport = a["@_Sport"] === "Running" ? TcxSport.Running : a["@_Sport"] === "Biking" ? TcxSport.Biking : TcxSport.Other;
    const laps = (Array.isArray(a.Lap) ? a.Lap : [a.Lap]).map((l: any): TcxLap => {
      const tracks: TcxTrackpoint[] = [];
      const trks = Array.isArray(l.Track) ? l.Track : (l.Track ? [l.Track] : []);
      for (const t of trks) {
        const tps = Array.isArray(t.Trackpoint) ? t.Trackpoint : (t.Trackpoint ? [t.Trackpoint] : []);
        for (const tp of tps) {
          if (!tp.Time) continue;
          const tpx = tp.Extensions?.TPX;
          tracks.push({
            time: new Date(tp.Time),
            latitude: tp.Position?.LatitudeDegrees != null ? Number(tp.Position.LatitudeDegrees) : undefined,
            longitude: tp.Position?.LongitudeDegrees != null ? Number(tp.Position.LongitudeDegrees) : undefined,
            altitudeMeters: tp.AltitudeMeters != null ? Number(tp.AltitudeMeters) : undefined,
            distanceMeters: tp.DistanceMeters != null ? Number(tp.DistanceMeters) : undefined,
            heartRate: tp.HeartRateBpm?.Value != null ? Number(tp.HeartRateBpm.Value) : undefined,
            cadence: tp.Cadence != null ? Number(tp.Cadence) : undefined,
            speed: tpx?.Speed != null ? Number(tpx.Speed) : undefined,
            runCadence: tpx?.RunCadence != null ? Number(tpx.RunCadence) : undefined,
            watts: tpx?.Watts != null ? Number(tpx.Watts) : undefined,
          });
        }
      }
      return {
        startTime: new Date(l["@_StartTime"]),
        totalTimeSeconds: Number(l.TotalTimeSeconds),
        distanceMeters: Number(l.DistanceMeters),
        maximumSpeed: l.MaximumSpeed != null ? Number(l.MaximumSpeed) : undefined,
        calories: l.Calories != null ? Number(l.Calories) : undefined,
        averageHeartRate: l.AverageHeartRateBpm?.Value != null ? Number(l.AverageHeartRateBpm.Value) : undefined,
        maximumHeartRate: l.MaximumHeartRateBpm?.Value != null ? Number(l.MaximumHeartRateBpm.Value) : undefined,
        intensity: l.Intensity ?? undefined,
        cadence: l.Cadence != null ? Number(l.Cadence) : undefined,
        triggerMethod: l.TriggerMethod ?? undefined,
        tracks,
      };
    });
    return { sport, id: new Date(a.Id), laps };
  });
}

// ── converter.ts ──
type FitMesg = { mesgNum: number; [key: string]: unknown };

function convertActivityToFit(activity: TcxActivity): Uint8Array {
  const encoder = new Encoder();
  const sm = mapSport(activity.sport);
  const allTp = activity.laps.flatMap(l => l.tracks);
  const first = allTp[0], last = allTp[allTp.length - 1];
  if (!first || !last) throw new Error("Activity has no trackpoints");

  const w = (m: FitMesg) => encoder.writeMesg(m);

  w({ mesgNum: Profile.MesgNum.FILE_ID, type: "activity", manufacturer: "development", product: 0, timeCreated: activity.id, productName: "tcx2fit" });
  w({ mesgNum: Profile.MesgNum.DEVICE_INFO, timestamp: activity.id, manufacturer: "development", product: 0, softwareVersion: 1.0, deviceIndex: 0 });
  w({ mesgNum: Profile.MesgNum.EVENT, timestamp: first.time, event: "timer", eventType: "start", eventGroup: 0 });

  for (const tp of allTp) {
    const m: FitMesg = { mesgNum: Profile.MesgNum.RECORD, timestamp: tp.time };
    if (tp.latitude != null && tp.longitude != null) { m.positionLat = degreesToSemicircles(tp.latitude); m.positionLong = degreesToSemicircles(tp.longitude); }
    if (tp.altitudeMeters != null) m.altitude = tp.altitudeMeters;
    if (tp.heartRate != null) m.heartRate = tp.heartRate;
    if (tp.cadence != null) m.cadence = tp.cadence;
    if (tp.distanceMeters != null) m.distance = tp.distanceMeters;
    if (tp.speed != null) m.speed = tp.speed;
    if (tp.watts != null) m.power = tp.watts;
    w(m);
  }

  w({ mesgNum: Profile.MesgNum.EVENT, timestamp: last.time, event: "timer", eventType: "stop", eventGroup: 0 });

  for (const lap of activity.laps) {
    const lt = lap.tracks, lf = lt[0], ll = lt[lt.length - 1] ?? last;
    w({
      mesgNum: Profile.MesgNum.LAP, timestamp: ll.time, event: "lap", eventType: "stop",
      startTime: lap.startTime, totalElapsedTime: lap.totalTimeSeconds, totalTimerTime: lap.totalTimeSeconds,
      totalDistance: lap.distanceMeters, totalCalories: lap.calories,
      avgSpeed: lap.totalTimeSeconds > 0 ? lap.distanceMeters / lap.totalTimeSeconds : 0,
      maxSpeed: lap.maximumSpeed, avgHeartRate: lap.averageHeartRate, maxHeartRate: lap.maximumHeartRate,
      avgCadence: lap.cadence, intensity: mapIntensity(lap.intensity),
      lapTrigger: mapLapTrigger(lap.triggerMethod), sport: sm.sport, eventGroup: 0,
      ...(lf?.latitude != null && { startPositionLat: degreesToSemicircles(lf.latitude), startPositionLong: degreesToSemicircles(lf.longitude!) }),
      ...(ll?.latitude != null && { endPositionLat: degreesToSemicircles(ll.latitude), endPositionLong: degreesToSemicircles(ll.longitude!) }),
    });
  }

  const te = activity.laps.reduce((s, l) => s + l.totalTimeSeconds, 0);
  const td = activity.laps.reduce((s, l) => s + l.distanceMeters, 0);
  const tc = activity.laps.reduce((s, l) => s + (l.calories ?? 0), 0);
  const ms = activity.laps.reduce((m, l) => Math.max(m, l.maximumSpeed ?? 0), 0);
  const hrs = activity.laps.filter(l => l.averageHeartRate != null).map(l => l.averageHeartRate!);
  const ahr = hrs.length > 0 ? Math.round(hrs.reduce((s, v) => s + v, 0) / hrs.length) : undefined;
  const mhr = activity.laps.reduce((m, l) => Math.max(m, l.maximumHeartRate ?? 0), 0) || undefined;

  w({
    mesgNum: Profile.MesgNum.SESSION, timestamp: last.time, event: "session", eventType: "stop",
    startTime: activity.laps[0].startTime, sport: sm.sport, subSport: sm.subSport,
    totalElapsedTime: te, totalTimerTime: te, totalDistance: td, totalCalories: tc,
    avgSpeed: te > 0 ? td / te : 0, maxSpeed: ms || undefined, avgHeartRate: ahr, maxHeartRate: mhr || undefined,
    numLaps: activity.laps.length, firstLapIndex: 0, eventGroup: 0,
    ...(first.latitude != null && { startPositionLat: degreesToSemicircles(first.latitude), startPositionLong: degreesToSemicircles(first.longitude!) }),
    ...(last.latitude != null && { endPositionLat: degreesToSemicircles(last.latitude), endPositionLong: degreesToSemicircles(last.longitude!) }),
  });

  w({ mesgNum: Profile.MesgNum.ACTIVITY, timestamp: last.time, totalTimerTime: te, numSessions: 1, type: "manual", event: "activity", eventType: "stop" });
  w({ mesgNum: Profile.MesgNum.FILE_CREATOR, softwareVersion: 1 });

  return encoder.close();
}

// ── public API ──
function convertTcxToFit(tcxContent: string): Uint8Array[] {
  return parseTcx(tcxContent).map(a => convertActivityToFit(a));
}

// Expose to global scope for the HTML page
(window as any).convertTcxToFit = convertTcxToFit;
