import { createTheme } from "@mui/material/styles";

export const theme = createTheme({
  palette: {
    mode: "dark",
    primary: { main: "#2f81f7" },
    success: { main: "#3fb950" },
    error: { main: "#f85149" },
    background: { default: "#0d1117", paper: "rgba(13, 17, 23, 0.94)" },
    divider: "#30363d",
    text: { primary: "#e6edf3", secondary: "#8b949e" },
  },
  shape: { borderRadius: 10 },
  typography: {
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif',
    fontSize: 13,
  },
  components: {
    MuiPaper: {
      styleOverrides: {
        root: { backgroundImage: "none" },
      },
    },
  },
});
