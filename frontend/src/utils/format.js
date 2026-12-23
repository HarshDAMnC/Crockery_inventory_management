export const number = (value) => new Intl.NumberFormat("en-IN").format(Number(value || 0));
export const date = (value) => value ? new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(value)) : "—";
export const dateTimeLocal = (value = new Date()) => { const d = new Date(value); const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return local.toISOString().slice(0, 16); };
export const isoFromLocal = (value) => new Date(value).toISOString();
export const monthLabel = (value) => new Intl.DateTimeFormat("en-IN", { month: "short", year: "2-digit" }).format(new Date(`${value}T12:00:00`));