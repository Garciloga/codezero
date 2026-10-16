export const metadata = {
  title: "Garciloga · Laboratorio visual",
  description: "Experiencia de demostración con datos ficticios: sin registro, pagos ni acceso a sistemas productivos.",
  robots: { index: false, follow: false },
};
export default function RootLayout({ children }) {
  return <html lang="es"><body style={{ margin: 0, background: "#f0f5f2", color: "#153d3b", fontFamily: "system-ui, Arial, sans-serif" }}>{children}</body></html>;
}
