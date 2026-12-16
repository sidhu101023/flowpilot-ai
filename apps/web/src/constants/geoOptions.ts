export const COUNTRY_OPTIONS: string[] = [
  'United States',
  'India',
  'United Kingdom',
  'Canada',
  'Germany',
  'Australia',
  'France',
  'Singapore',
  'Japan',
  'Netherlands',
  'Brazil',
  'Spain',
  'Sweden',
  'Switzerland',
  'South Korea',
  'United Arab Emirates',
  'Other',
];

export const TIMEZONE_OPTIONS: string[] = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'America/Sao_Paulo',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Paris',
  'Europe/Amsterdam',
  'Europe/Stockholm',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Australia/Sydney',
];

export function getTimezoneOptionsWithDetected(currentTz: string): string[] {
  if (!currentTz || TIMEZONE_OPTIONS.includes(currentTz)) {
    return TIMEZONE_OPTIONS;
  }
  return [currentTz, ...TIMEZONE_OPTIONS];
}
