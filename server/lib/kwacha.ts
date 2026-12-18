/**
 * Kwacha with at most two decimals. Exact for every such amount up to K1,000,000:
 * rounding to ngwee and dividing back gives the same double the browser parsed
 * from "131072.02", while 10.005 comes back as 10 or 10.01. A fixed tolerance
 * (1e-9) is smaller than floating-point error above about K131,072.
 */
export const hasAtMostTwoDecimals = (value: number) => Math.round(value * 100) / 100 === value;
