import { XMLParser } from "fast-xml-parser";
import { TcxActivity, TcxLap, TcxSport, TcxTrackpoint } from "./types.js";

const parser = new XMLParser({
  removeNSPrefix: true,
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  parseTagValue: true,
  parseAttributeValue: true,
  isArray: (name) =>
    ["Activity", "Lap", "Track", "Trackpoint"].includes(name),
});

export function parseTcx(xmlContent: string): TcxActivity[] {
  const parsed = parser.parse(xmlContent);
  const activitiesRaw = parsed?.TrainingCenterDatabase?.Activities?.Activity;

  if (!activitiesRaw) {
    throw new Error("No <Activities> found in TCX file");
  }

  const activities = Array.isArray(activitiesRaw)
    ? activitiesRaw
    : [activitiesRaw];

  return activities.map((act: any) => parseActivity(act));
}

function parseActivity(act: any): TcxActivity {
  const sportStr = act["@_Sport"] as string;
  let sport: TcxSport;
  switch (sportStr) {
    case "Running":
      sport = TcxSport.Running;
      break;
    case "Biking":
      sport = TcxSport.Biking;
      break;
    default:
      sport = TcxSport.Other;
      break;
  }

  const id = new Date(act.Id);

  const lapsRaw = Array.isArray(act.Lap) ? act.Lap : [act.Lap];
  const laps = lapsRaw.map((lap: any) => parseLap(lap));

  return { sport, id, laps };
}

function parseLap(lap: any): TcxLap {
  const startTime = new Date(lap["@_StartTime"]);
  const totalTimeSeconds = Number(lap.TotalTimeSeconds);
  const distanceMeters = Number(lap.DistanceMeters);
  const maximumSpeed = lap.MaximumSpeed != null ? Number(lap.MaximumSpeed) : undefined;
  const calories = lap.Calories != null ? Number(lap.Calories) : undefined;
  const averageHeartRate = lap.AverageHeartRateBpm?.Value != null ? Number(lap.AverageHeartRateBpm.Value) : undefined;
  const maximumHeartRate = lap.MaximumHeartRateBpm?.Value != null ? Number(lap.MaximumHeartRateBpm.Value) : undefined;
  const intensity = lap.Intensity ?? undefined;
  const cadence = lap.Cadence != null ? Number(lap.Cadence) : undefined;
  const triggerMethod = lap.TriggerMethod ?? undefined;

  const tracksRaw = Array.isArray(lap.Track) ? lap.Track : (lap.Track ? [lap.Track] : []);
  const tracks: TcxTrackpoint[] = [];
  for (const track of tracksRaw) {
    const points = Array.isArray(track.Trackpoint) ? track.Trackpoint : (track.Trackpoint ? [track.Trackpoint] : []);
    for (const tp of points) {
      const trackpoint = parseTrackpoint(tp);
      if (trackpoint) {
        tracks.push(trackpoint);
      }
    }
  }

  return {
    startTime,
    totalTimeSeconds,
    distanceMeters,
    maximumSpeed,
    calories,
    averageHeartRate,
    maximumHeartRate,
    intensity,
    cadence,
    triggerMethod,
    tracks,
  };
}

function parseTrackpoint(tp: any): TcxTrackpoint | null {
  if (!tp.Time) return null;

  const time = new Date(tp.Time);
  const latitude = tp.Position?.LatitudeDegrees != null ? Number(tp.Position.LatitudeDegrees) : undefined;
  const longitude = tp.Position?.LongitudeDegrees != null ? Number(tp.Position.LongitudeDegrees) : undefined;
  const altitudeMeters = tp.AltitudeMeters != null ? Number(tp.AltitudeMeters) : undefined;
  const distanceMeters = tp.DistanceMeters != null ? Number(tp.DistanceMeters) : undefined;
  const heartRate = tp.HeartRateBpm?.Value != null ? Number(tp.HeartRateBpm.Value) : undefined;
  const cadence = tp.Cadence != null ? Number(tp.Cadence) : undefined;

  // TPX extensions (speed, run cadence, watts)
  const tpx = tp.Extensions?.TPX;
  const speed = tpx?.Speed != null ? Number(tpx.Speed) : undefined;
  const runCadence = tpx?.RunCadence != null ? Number(tpx.RunCadence) : undefined;
  const watts = tpx?.Watts != null ? Number(tpx.Watts) : undefined;

  return {
    time,
    latitude,
    longitude,
    altitudeMeters,
    distanceMeters,
    heartRate,
    cadence,
    speed,
    runCadence,
    watts,
  };
}
