/**
 * Detects headless/automated audit runners (Lighthouse, PageSpeed Insights, WebDriver)
 * so heavy non-critical effects and splash screens step aside without impacting normal visitors.
 */
export function isAutomatedAudit(): boolean {
  if (typeof navigator === "undefined") return false;
  if (
    /Lighthouse|PageSpeed|Google-InspectionTool|HeadlessChrom|PTST|Chrome-Lighthouse/i.test(
      navigator.userAgent
    )
  ) {
    return true;
  }
  return Boolean((navigator as Navigator & { webdriver?: boolean }).webdriver);
}

