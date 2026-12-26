import { createRoot } from "react-dom/client";
import App from "./src/App.jsx";

/* The tag says where live Patram is: "none", "same" for the server that sent this page, or the address of another one. */
const at = document.querySelector("meta[name=yathavat-server]")?.content || "none";
createRoot(document.getElementById("root")).render(<App server={at === "none" ? null : at === "same" ? "" : at} accessKey={new URLSearchParams(location.search).get("key") || ""} />);
