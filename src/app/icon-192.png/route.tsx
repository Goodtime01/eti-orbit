import { ImageResponse } from "next/og";

export async function GET() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0a0a0a",
          color: "#ffffff",
          fontSize: 88,
          fontWeight: 700,
          letterSpacing: -4,
        }}
      >
        EO
      </div>
    ),
    { width: 192, height: 192 }
  );
}