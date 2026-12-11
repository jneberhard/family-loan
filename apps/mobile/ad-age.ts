/** Runs locally. Callers retain only the age result, never the entered birth date. */
export function adAgeGroup(yearText: string, monthText: string, dayText: string, today = new Date()): "adult" | "minor" {
  if (!/^\d{4}$/.test(yearText) || !/^\d{1,2}$/.test(monthText) || !/^\d{1,2}$/.test(dayText)) {
    throw new Error("Enter a valid date of birth.");
  }
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const birth = new Date(Date.UTC(year, month - 1, day));
  if (year < 1900 || birth.getUTCFullYear() !== year || birth.getUTCMonth() !== month - 1 || birth.getUTCDate() !== day) {
    throw new Error("Enter a valid date of birth.");
  }
  const currentYear = today.getFullYear();
  const currentMonth = today.getMonth() + 1;
  const currentDay = today.getDate();
  if (year > currentYear || (year === currentYear && (month > currentMonth || (month === currentMonth && day > currentDay)))) {
    throw new Error("Enter a date of birth that is not in the future.");
  }
  const age = currentYear - year - (currentMonth < month || (currentMonth === month && currentDay < day) ? 1 : 0);
  return age >= 18 ? "adult" : "minor";
}
