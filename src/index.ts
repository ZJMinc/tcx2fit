export { parseTcx } from "./parser.js";
export { convertActivityToFit } from "./converter.js";
export type { TcxActivity, TcxLap, TcxTrackpoint, TcxSport } from "./types.js";

import { parseTcx } from "./parser.js";
import { convertActivityToFit } from "./converter.js";

/**
 * Convert TCX content to FIT file(s).
 * Returns one Uint8Array per activity found in the TCX file.
 */
export function convertTcxToFit(
  tcxContent: string | Buffer
): Uint8Array[] {
  const xml =
    typeof tcxContent === "string" ? tcxContent : tcxContent.toString("utf-8");
  const activities = parseTcx(xml);
  return activities.map((activity) => convertActivityToFit(activity));
}
