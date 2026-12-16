import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: "#173f7a", dark: "#12325f", soft: "#eaf1ff" },
        teal2: "#0f766e",
        ink: "#17202b",
      },
      boxShadow: { card: "0 10px 30px rgba(23,32,43,.10)" },
    },
  },
  plugins: [],
};
export default config;
