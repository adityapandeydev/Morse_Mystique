import { expect, it } from "vitest";
import { findMarks } from "./sound";

const rate = 8000;

function tone(...stretches: [on: boolean, seconds: number][]) {
  const samples = stretches.flatMap(([on, seconds]) =>
    Array.from({ length: seconds * rate }, (_, i) => (on ? 0.6 * Math.sin((2 * Math.PI * 620 * i) / rate) : 0)),
  );
  return Float32Array.from(samples);
}

it("finds each dit and dah", () => {
  const marks = findMarks(tone([false, 0.2], [true, 0.12], [false, 0.12], [true, 0.36], [false, 0.2]), rate);
  expect(marks).toHaveLength(2);
  expect(marks[0][0]).toBeCloseTo(0.2, 2);
  expect(marks[0][1]).toBeCloseTo(0.32, 2);
  expect(marks[1][0]).toBeCloseTo(0.44, 2);
  expect(marks[1][1]).toBeCloseTo(0.8, 2);
});

it("closes a tone that runs to the end", () => {
  expect(findMarks(tone([true, 0.1]), rate)).toEqual([[0, 0.1]]);
});

it("finds nothing in silence", () => {
  expect(findMarks(tone([false, 1]), rate)).toEqual([]);
});
