import { ImageResponse } from "next/og";
export const alt = "CarePilot — Organizar, compartir y conversar";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export default function OpenGraphImage() {
    return new ImageResponse(<div style={{ background: "#f7f8f3", color: "#203f38", width: "100%", height: "100%", display: "flex", flexDirection: "column", padding: "76px 84px", fontFamily: "sans-serif" }}><div style={{ fontSize: 36, fontWeight: 700, letterSpacing: -1 }}>carepilot</div><div style={{ fontSize: 76, lineHeight: 1.12, letterSpacing: -3, marginTop: 64, display: "flex", flexDirection: "column" }}><span>Más claridad.</span><span style={{ color: "#7b915e" }}>Más tiempo juntos.</span></div><div style={{ fontSize: 25, marginTop: 45, color: "#637368" }}>Organiza el cuidado. Comparte responsabilidades y gastos.</div></div>, size);
}
