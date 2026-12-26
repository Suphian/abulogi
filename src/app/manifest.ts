import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AbuLogi",
    short_name: "AbuLogi",
    start_url: "/",
    display: "standalone",
    icons: [
      { src: "/mark-192-44f46ec641.png", sizes: "192x192", type: "image/png" },
      { src: "/mark-512-7830691124.png", sizes: "512x512", type: "image/png" },
      {
        src: "/mark-512-maskable-23e431899f.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
