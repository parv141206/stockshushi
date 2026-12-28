/** The user's calendar day. Servers online run on UTC, so APP_TZ (say "Asia/Kolkata") decides there; at home it is the computer's zone. */
const zone = process.env.APP_TZ || undefined;
const DAY = 86_400_000;
const date = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" });
const clock = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });

export const dayKey = (t = Date.now()) => date.format(t);
/** Moves a YYYY-MM-DD key by whole days. */
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export const mondayOf = (day: string) => addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
/** Epoch milliseconds at which the user's day began. */
export function startOfDay(t = Date.now()) {
  const [h, m, s] = clock.format(t).split(":").map(Number);
  return Math.floor(t / 1000) * 1000 - (h! * 3600 + m! * 60 + s!) * 1000;
}
