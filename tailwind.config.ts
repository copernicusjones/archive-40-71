import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        obsidian: "#08080A",
        charcoal: "#111114",
        paper: "#EAE6DF",
        ash: "#888580",
      },
      fontFamily: {
        display: ["var(--font-display)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      letterSpacing: {
        technical: "0.12em",
        wide2: "0.22em",
      },
      transitionTimingFunction: {
        gallery: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
      borderColor: {
        hair: "rgba(234, 230, 223, 0.10)",
      },
    },
  },
  plugins: [],
};

export default config;
