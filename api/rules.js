export function demand(ok, message, status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
export function grams(kg, allowZero = false) {
  demand(
    typeof kg === "number" &&
      Number.isFinite(kg) &&
      kg < 100000 &&
      (allowZero ? kg >= 0 : kg > 0),
    "Enter a valid weight below 100,000 kg.",
  );
  const value = Math.round(kg * 1000);
  demand(
    Math.abs(kg * 1000 - value) < 0.000001,
    "Use up to three decimal places for weight.",
  );
  return value;
}
export function fee(items, field) {
  return items.reduce(
    (sum, i) => sum + Math.round((i[field] * i.price) / 1000),
    0,
  );
}
export function split(actual, recycled, residual) {
  const r = grams(recycled, true),
    n = grams(residual, true);
  demand(
    r + n === actual,
    "Sorted weights must add up to the actual collected weight.",
  );
  return { recycled: r, residual: n };
}
export const early = ["REQUESTED", "APPROVED", "SCHEDULED"];
export function nextDate(day) {
  demand(
    /^\d{4}-\d{2}-\d{2}$/.test(day) &&
      !Number.isNaN(Date.parse(day)) &&
      new Date(day).toISOString().slice(0, 10) === day &&
      day >= new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" }),
    "Choose today or a future date.",
  );
  return day;
}
