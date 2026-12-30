import localFont from "next/font/local";

// Keep the first painted typeface for the whole visit, even on a slow connection.
export const publicFont = localFont({
  src: "../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  weight: "100 900",
  display: "optional",
  variable: "--public-font",
  fallback: ["system-ui", "sans-serif"],
});
