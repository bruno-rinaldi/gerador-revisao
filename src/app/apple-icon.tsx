import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#1a73e8",
          borderRadius: 42,
        }}
      >
        <svg width="144" height="144" viewBox="0 0 64 64">
          <path
            d="M14 42 C21 24, 29 22, 36 32 C41 40, 46 28, 51 19"
            fill="none"
            stroke="#8ab4f8"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path
            d="M20 35 L29 44 L47 22"
            fill="none"
            stroke="#ffffff"
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    ),
    { ...size },
  );
}
