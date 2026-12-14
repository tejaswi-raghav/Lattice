import React from "react";
import ReactDOM from "react-dom/client";
// Fonts are bundled, so opening Lattice makes no third-party requests.
import "@fontsource-variable/bodoni-moda";
import "@fontsource-variable/bodoni-moda/wght-italic.css";
import "@fontsource-variable/anybody/wdth.css";
import "@fontsource-variable/instrument-sans";
import "@fontsource/ibm-plex-mono";
import "./theme/lattice.css";
import App from "./App.jsx";

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
