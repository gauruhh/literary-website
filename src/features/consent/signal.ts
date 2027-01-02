export type PrivacySignals = {
  globalPrivacyControl?: boolean;
  doNotTrack?: string | null;
};

/** Global Privacy Control or Do Not Track: the browser has already said no for its reader (D1). */
export function asksNotToBeCounted(
  navigator: PrivacySignals,
  windowDoNotTrack?: string | null,
): boolean {
  return (
    navigator.globalPrivacyControl === true ||
    navigator.doNotTrack === "1" ||
    navigator.doNotTrack === "yes" ||
    windowDoNotTrack === "1"
  );
}
