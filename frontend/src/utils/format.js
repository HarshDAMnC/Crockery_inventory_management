export const number = (value) => new Intl.NumberFormat("en-IN").format(Number(value || 0));
export const date = (value) => value ? new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(value)) : "—";

// datetime-local values represent store-local wall time (Asia/Kolkata), not
// the device's timezone. This keeps entries consistent across devices.
export const dateTimeLocal = (value = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(value));
  const part = (type) => parts.find((item) => item.type === type)?.value || "";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
};
export const isoFromLocal = (value) => {
  if (!/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}$/.test(value)) throw new Error("Enter a valid sale date and time.");
  return new Date(`${value}:00+05:30`).toISOString();
};
export const monthLabel = (value) => new Intl.DateTimeFormat("en-IN", { month: "short", year: "2-digit" }).format(new Date(`${value}T12:00:00`));
