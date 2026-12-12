import type { CSSProperties } from "react";

/** Passes custom properties such as --n to CSS. */
export const vars = (values: Record<`--${string}`, string | number>) => values as CSSProperties;
