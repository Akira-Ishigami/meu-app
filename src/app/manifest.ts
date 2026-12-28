import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Meu Dia",
    short_name: "Meu Dia",
    description: "Horários, tarefas, lembretes e anotações.",
    lang: "pt-BR",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#121312",
    theme_color: "#121312",
    icons: [
      { src: "/icons/app-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/app-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/app-mask.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
