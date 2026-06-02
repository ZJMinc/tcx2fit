import { Encoder, Profile } from "@garmin/fitsdk";
import { TcxActivity, TcxTrackpoint } from "./types.js";
import {
  degreesToSemicircles,
  mapSport,
  mapIntensity,
  mapLapTrigger,
} from "./utils.js";

// The SDK's type definitions are overly strict.
// At runtime, writeMesg() accepts any object with mesgNum and arbitrary field names.
type FitMesg = { mesgNum: number; [key: string]: unknown };

export function convertActivityToFit(activity: TcxActivity): Uint8Array {
  const encoder = new Encoder();
  const sportMapping = mapSport(activity.sport);
  const allTrackpoints = activity.laps.flatMap((l) => l.tracks);
  const firstTp = allTrackpoints[0];
  const lastTp = allTrackpoints[allTrackpoints.length - 1];

  if (!firstTp || !lastTp) {
    throw new Error("Activity has no trackpoints");
  }

  // 1. file_id
  encoder.writeMesg({
    mesgNum: Profile.MesgNum.FILE_ID,
    type: "activity",
    manufacturer: "development",
    product: 0,
    timeCreated: activity.id,
    productName: "tcx2fit",
  } as FitMesg);

  // 2. device_info
  encoder.writeMesg({
    mesgNum: Profile.MesgNum.DEVICE_INFO,
    timestamp: activity.id,
    manufacturer: "development",
    product: 0,
    softwareVersion: 1.0,
    deviceIndex: 0,
  } as FitMesg);

  // 3. event (timer start)
  encoder.writeMesg({
    mesgNum: Profile.MesgNum.EVENT,
    timestamp: firstTp.time,
    event: "timer",
    eventType: "start",
    eventGroup: 0,
  } as FitMesg);

  // 4. record messages
  for (const tp of allTrackpoints) {
    writeRecord(encoder, tp);
  }

  // 5. event (timer stop)
  encoder.writeMesg({
    mesgNum: Profile.MesgNum.EVENT,
    timestamp: lastTp.time,
    event: "timer",
    eventType: "stop",
    eventGroup: 0,
  } as FitMesg);

  // 6. lap messages
  let lapStartTime = activity.laps[0].startTime;
  for (let i = 0; i < activity.laps.length; i++) {
    const lap = activity.laps[i];
    const lapTracks = lap.tracks;
    const lapFirstTp = lapTracks[0];
    const lapLastTp = lapTracks[lapTracks.length - 1] ?? lastTp;

    encoder.writeMesg({
      mesgNum: Profile.MesgNum.LAP,
      timestamp: lapLastTp.time,
      event: "lap",
      eventType: "stop",
      startTime: lap.startTime,
      totalElapsedTime: lap.totalTimeSeconds,
      totalTimerTime: lap.totalTimeSeconds,
      totalDistance: lap.distanceMeters,
      totalCalories: lap.calories,
      avgSpeed: lap.totalTimeSeconds > 0 ? lap.distanceMeters / lap.totalTimeSeconds : 0,
      maxSpeed: lap.maximumSpeed,
      avgHeartRate: lap.averageHeartRate,
      maxHeartRate: lap.maximumHeartRate,
      avgCadence: lap.cadence,
      intensity: mapIntensity(lap.intensity),
      lapTrigger: mapLapTrigger(lap.triggerMethod),
      sport: sportMapping.sport,
      eventGroup: 0,
      ...(lapFirstTp?.latitude != null && {
        startPositionLat: degreesToSemicircles(lapFirstTp.latitude),
        startPositionLong: degreesToSemicircles(lapFirstTp.longitude!),
      }),
      ...(lapLastTp?.latitude != null && {
        endPositionLat: degreesToSemicircles(lapLastTp.latitude),
        endPositionLong: degreesToSemicircles(lapLastTp.longitude!),
      }),
    } as FitMesg);
  }

  // 7. session
  const totalElapsed = activity.laps.reduce((s, l) => s + l.totalTimeSeconds, 0);
  const totalDistance = activity.laps.reduce((s, l) => s + l.distanceMeters, 0);
  const totalCalories = activity.laps.reduce((s, l) => s + (l.calories ?? 0), 0);
  const maxSpeed = activity.laps.reduce((m, l) => Math.max(m, l.maximumSpeed ?? 0), 0);

  const hrValues = activity.laps
    .filter((l) => l.averageHeartRate != null)
    .map((l) => l.averageHeartRate!);
  const avgHeartRate = hrValues.length > 0
    ? Math.round(hrValues.reduce((s, v) => s + v, 0) / hrValues.length)
    : undefined;
  const maxHeartRate = activity.laps.reduce(
    (m, l) => Math.max(m, l.maximumHeartRate ?? 0),
    0
  ) || undefined;

  encoder.writeMesg({
    mesgNum: Profile.MesgNum.SESSION,
    timestamp: lastTp.time,
    event: "session",
    eventType: "stop",
    startTime: activity.laps[0].startTime,
    sport: sportMapping.sport,
    subSport: sportMapping.subSport,
    totalElapsedTime: totalElapsed,
    totalTimerTime: totalElapsed,
    totalDistance: totalDistance,
    totalCalories: totalCalories,
    avgSpeed: totalElapsed > 0 ? totalDistance / totalElapsed : 0,
    maxSpeed: maxSpeed || undefined,
    avgHeartRate,
    maxHeartRate: maxHeartRate || undefined,
    numLaps: activity.laps.length,
    firstLapIndex: 0,
    eventGroup: 0,
    ...(firstTp.latitude != null && {
      startPositionLat: degreesToSemicircles(firstTp.latitude),
      startPositionLong: degreesToSemicircles(firstTp.longitude!),
    }),
    ...(lastTp.latitude != null && {
      endPositionLat: degreesToSemicircles(lastTp.latitude),
      endPositionLong: degreesToSemicircles(lastTp.longitude!),
    }),
  } as FitMesg);

  // 8. activity
  encoder.writeMesg({
    mesgNum: Profile.MesgNum.ACTIVITY,
    timestamp: lastTp.time,
    totalTimerTime: totalElapsed,
    numSessions: 1,
    type: "manual",
    event: "activity",
    eventType: "stop",
  } as FitMesg);

  // 9. file_creator
  encoder.writeMesg({
    mesgNum: Profile.MesgNum.FILE_CREATOR,
    softwareVersion: 1,
  } as FitMesg);

  return encoder.close();
}

function writeRecord(encoder: Encoder, tp: TcxTrackpoint): void {
  const mesg: Record<string, unknown> = {
    mesgNum: Profile.MesgNum.RECORD,
    timestamp: tp.time,
  };

  if (tp.latitude != null && tp.longitude != null) {
    mesg.positionLat = degreesToSemicircles(tp.latitude);
    mesg.positionLong = degreesToSemicircles(tp.longitude);
  }

  if (tp.altitudeMeters != null) {
    mesg.altitude = tp.altitudeMeters;
  }

  if (tp.heartRate != null) {
    mesg.heartRate = tp.heartRate;
  }

  if (tp.cadence != null) {
    mesg.cadence = tp.cadence;
  }

  if (tp.distanceMeters != null) {
    mesg.distance = tp.distanceMeters;
  }

  if (tp.speed != null) {
    mesg.speed = tp.speed;
  }

  if (tp.watts != null) {
    mesg.power = tp.watts;
  }

  encoder.writeMesg(mesg as FitMesg);
}
