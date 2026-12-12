/** 1298000 becomes "21:38". */
export function clock(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

const words = ["none", "one", "two", "three", "four", "five"];
export const word = (n: number) => words[n] ?? String(n);
export const capital = (text: string) => text[0].toUpperCase() + text.slice(1);
