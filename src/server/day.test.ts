import { expect, it, vi } from "vitest";
it("uses the user's day, not the server's", async () => {
  vi.stubEnv("APP_TZ", "Asia/Kolkata");
  const { addDays, dayKey, mondayOf, startOfDay } = await import("./day");
  const t = Date.UTC(2026, 11, 28, 19, 0, 5); // 00:30:05 on the 29th in India
  expect(dayKey(t)).toBe("2026-12-29");
  expect(startOfDay(t)).toBe(Date.UTC(2026, 11, 28, 18, 30));
  expect(addDays("2026-12-29", 5)).toBe("2027-01-03");
  expect(mondayOf("2026-12-29")).toBe("2026-12-28");
  expect(mondayOf("2027-01-03")).toBe("2026-12-28");
});
