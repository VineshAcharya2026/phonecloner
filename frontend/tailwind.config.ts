import type { Config } from "tailwindcss";

export default {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "#071428",
          900: "#0B1F3A",
          800: "#123056",
          700: "#1B3F6E",
        },
        electric: {
          DEFAULT: "#2F6BFF",
          soft: "#E8F0FF",
          dark: "#1E4FD6",
        },
      },
      fontFamily: {
        display: ["var(--font-display)", "Segoe UI", "sans-serif"],
        body: ["var(--font-body)", "Segoe UI", "sans-serif"],
      },
      boxShadow: {
        card: "0 10px 30px rgba(11, 31, 58, 0.08)",
      },
    },
  },
  plugins: [],
} satisfies Config;
