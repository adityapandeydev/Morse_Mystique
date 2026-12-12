/** How each level looks and reads. */
const weather: Record<string, { name: string; about: string }> = {
  calm: { name: "Calm", about: "Short words" },
  swell: { name: "Swell", about: "Letters and digits" },
  storm: { name: "Storm", about: "Longer letters and digits" },
};

export const weatherOf = (level: string) => weather[level] ?? { name: level, about: "" };
