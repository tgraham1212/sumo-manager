// Our own maths, built only from plus, minus, times and divide.
//
// A computer may round the last digit of its built-in maths in its own way. These give the same
// digits everywhere, so a world can be repeated on another computer (World.2).

const LN2 = 0.6931471805599453;
const SQRT_HALF = 0.7071067811865476;

/** e to the power x (Calc 11). */
export function exp(x: number): number {
  if (!(x <= 700)) throw new Error(`exp: ${x} is too large`);
  if (x < -700) return 0;
  // e^x = 2^n * e^rest, with a small rest that a short series can follow.
  const n = Math.round(x / LN2);
  const rest = x - n * LN2;
  let term = 1;
  let sum = 1;
  for (let i = 1; i <= 18; i++) {
    term = (term * rest) / i;
    sum += term;
  }
  return sum * powerOfTwo(n);
}

/** The natural logarithm of x (Calc 11). */
export function log(x: number): number {
  if (!(x > 0) || x === Infinity) throw new Error(`log: ${x} is not a number above 0`);
  // x = part * 2^n, with the part near 1.
  let part = x;
  let n = 0;
  for (; part > 2 * SQRT_HALF; n++) part /= 2;
  for (; part < SQRT_HALF; n--) part *= 2;
  const ratio = (part - 1) / (part + 1);
  const square = ratio * ratio;
  let power = ratio;
  let sum = 0;
  for (let i = 1; i <= 41; i += 2) {
    sum += power / i;
    power *= square;
  }
  return 2 * sum + n * LN2;
}

/** The square root of x (Calc 11). */
export function sqrt(x: number): number {
  if (!(x >= 0) || x === Infinity) throw new Error(`sqrt: ${x} is below 0 or not a number`);
  if (x === 0) return 0;
  // Bring x between 1 and 4, then improve a guess until it stands still.
  let part = x;
  let scale = 1;
  for (; part >= 4; scale *= 2) part /= 4;
  for (; part < 1; scale /= 2) part *= 4;
  let guess = (1 + part) / 2;
  for (let i = 0; i < 6; i++) guess = (guess + part / guess) / 2;
  return guess * scale;
}

/** A value kept between two limits. */
export const within = (low: number, value: number, high: number): number =>
  Math.max(low, Math.min(high, value));

/** Reads a value from a line drawn through points, flat beyond both ends. */
export function onLine(at: readonly number[], values: readonly number[], x: number): number {
  if (x <= at[0]) return values[0];
  for (let i = 1; i < at.length; i++) {
    if (x <= at[i]) {
      return values[i - 1] + ((values[i] - values[i - 1]) * (x - at[i - 1])) / (at[i] - at[i - 1]);
    }
  }
  return values[at.length - 1];
}

function powerOfTwo(n: number): number {
  let result = 1;
  for (let i = 0; i < Math.abs(n); i++) result *= 2;
  return n < 0 ? 1 / result : result;
}
