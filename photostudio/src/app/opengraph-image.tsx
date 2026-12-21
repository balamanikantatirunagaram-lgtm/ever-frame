import { ImageResponse } from "next/og";

export const alt = "Everframe — Event Photography Delivery";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#f4f1e8",
          padding: "72px",
          color: "#1a1d1b",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <div
            style={{
              width: "56px",
              height: "56px",
              borderRadius: "14px",
              backgroundColor: "#0e4332",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              position: "relative",
            }}
          >
            <div
              style={{
                width: "22px",
                height: "22px",
                borderRadius: "4px",
                backgroundColor: "#b68436",
              }}
            />
          </div>
          <span style={{ fontSize: "34px", fontWeight: 700, color: "#0e4332" }}>Everframe</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", maxWidth: "900px" }}>
          <div style={{ fontSize: "64px", fontWeight: 700, lineHeight: 1.08, letterSpacing: "-0.02em" }}>
            Upload once. Every guest finds their moments.
          </div>
          <div style={{ fontSize: "26px", color: "#5d6058", marginTop: "24px", lineHeight: 1.4 }}>
            Branded QR galleries, Google Drive sync, and private on-device selfie search — zero app install required.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "2px solid #d7d2c4",
            paddingTop: "24px",
            fontSize: "22px",
            color: "#0e4332",
            fontWeight: 600,
          }}
        >
          <span>Privacy-first event photography delivery</span>
          <span style={{ color: "#b68436" }}>Early Access</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
