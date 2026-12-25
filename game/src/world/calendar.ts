// The year of sumo: six tournaments of 15 days, from the second Sunday of each odd month.

export interface DateOnly {
  year: number;
  month: number; // 1 to 12
  day: number;
}

export interface Birth {
  year: number;
  month: number;
}

export const TOURNAMENTS_A_YEAR = 6;
export const DAYS = 15;

/** The days of each tournament of a year. */
export function tournamentDates(year: number): DateOnly[][] {
  return Array.from({ length: TOURNAMENTS_A_YEAR }, (_, index) => {
    const month = 2 * index + 1;
    const start = 8 + ((7 - weekday(year, month, 1)) % 7); // the second Sunday
    return Array.from({ length: DAYS }, (_, day) => ({ year, month, day: start + day }));
  });
}

/** The day of the week, where Sunday is 0. Tomohiko Sakamoto's method, from the year 1583. */
function weekday(year: number, month: number, day: number): number {
  const shift = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4][month - 1];
  const y = month < 3 ? year - 1 : year;
  return (y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) + shift + day) % 7;
}

/** A person's age in years. Birthdays are known to the month. */
export const ageAt = (birth: Birth, date: DateOnly): number =>
  date.year - birth.year + (date.month - birth.month) / 12;

/** A date as 2027-01-10. */
export const dateText = ({ year, month, day }: DateOnly): string =>
  `${year}-${two(month)}-${two(day)}`;

const two = (value: number): string => (value < 10 ? `0${value}` : `${value}`);
