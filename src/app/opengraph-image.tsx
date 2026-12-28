import { ImageResponse } from "next/og";

export const alt =
  "Gerador de Revisão — Revisão espaçada inteligente e análise estatística para Residência Médica";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

const BAR_COLORS = [
  "#1a73e8",
  "#d93025",
  "#c2185b",
  "#1e8e3e",
  "#e37400",
  "#7627bb",
];

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "linear-gradient(135deg, #ffffff 0%, #f4f8ff 58%, #e8f0fe 100%)",
          padding: "56px 68px",
          position: "relative",
          fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
        }}
      >
        {/* Barra superior das 6 Grandes Áreas */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: 14,
            display: "flex",
          }}
        >
          {BAR_COLORS.map((c) => (
            <div key={c} style={{ flex: 1, height: "100%", background: c }} />
          ))}
        </div>

        {/* Selo superior */}
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div
            style={{
              width: 72,
              height: 72,
              borderRadius: 18,
              background: "#1a73e8",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <svg width="56" height="56" viewBox="0 0 64 64">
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
          <span
            style={{
              fontSize: 22,
              fontWeight: 700,
              letterSpacing: 1.5,
              textTransform: "uppercase",
              color: "#174ea6",
            }}
          >
            Residência Médica · Estudo Baseado em Evidências
          </span>
        </div>

        {/* Título e descrição */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div
            style={{
              fontSize: 72,
              fontWeight: 800,
              color: "#202124",
              lineHeight: 1.08,
            }}
          >
            Gerador de Revisão
          </div>
          <div
            style={{
              fontSize: 30,
              color: "#5f6368",
              lineHeight: 1.35,
              maxWidth: 960,
            }}
          >
            Revisão espaçada adaptativa (FSRS), 6 Grandes Áreas e predição de
            desempenho nas suas provas-alvo.
          </div>
        </div>

        {/* Rodapé com pílulas */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", gap: 14 }}>
            {["Motor FSRS", "6 Grandes Áreas", "Predição por Banca"].map(
              (pill) => (
                <div
                  key={pill}
                  style={{
                    background: "#ffffff",
                    border: "2px solid #d2e3fc",
                    color: "#174ea6",
                    padding: "10px 22px",
                    borderRadius: 999,
                    fontSize: 22,
                    fontWeight: 700,
                  }}
                >
                  {pill}
                </div>
              ),
            )}
          </div>
          <span style={{ fontSize: 22, color: "#5f6368", fontWeight: 600 }}>
            gerador-revisao.vercel.app
          </span>
        </div>
      </div>
    ),
    { ...size },
  );
}
