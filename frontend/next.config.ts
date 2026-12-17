import type { NextConfig } from "next";

// Bascule de KD Training vers Teachuno (déc. 2026) : toutes les pages de MYUI renvoient vers leur équivalent.
// Les ventes, les pages de vente et les connexions se font désormais sur Teachuno (page KD Rings publiée le 16 déc. 2026).
// Redirections temporaires (307) pendant la bascule : un retour arrière reste possible sans cache navigateur.
const ESPACE = "https://app.kd-training.com";
const CONNEXION = `${ESPACE}/connexion`;
const KD_RINGS = "https://learn.kd-training.com/kd-rings";
const KD_RINGS_COMMANDE = "https://learn.kd-training.com/kd-rings/commande";
const KD_HANDSTAND = "https://learn.kd-training.com/kd-handstand";
const KD_HANDSTAND_COMMANDE = "https://learn.kd-training.com/kd-handstand/commande";
// Espace KD Training sur Teachuno (catalogue des formations, pages légales)
const SITE = "https://learn.kd-training.com";

const nextConfig: NextConfig = {
  images: {
    domains: ['res.cloudinary.com'],
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  async redirects() {
    return [
      // Anciens liens (vidéos YouTube) vers la nouvelle page de vente KD Handstand
      {
        source: "/kd-handstand-tiens-tes-premieres-secondes-sans-support",
        destination:
          "https://kd-training.com/tiens-tes-premieres-secondes-sans-support-kd-handstand/",
        permanent: true,
      },
      // Connexion et compte : la connexion à Teachuno
      { source: "/login", destination: CONNEXION, permanent: false },
      { source: "/forgot-password", destination: CONNEXION, permanent: false },
      { source: "/reset-password", destination: CONNEXION, permanent: false },
      { source: "/set-password", destination: CONNEXION, permanent: false },
      { source: "/autosignin", destination: CONNEXION, permanent: false },
      { source: "/profile", destination: CONNEXION, permanent: false },
      // Salle de classe, formations, factures : l'espace élève sur Teachuno
      // Programmes (identifiants Strapi) : la formation correspondante dans la salle de classe Teachuno
      { source: "/app/trainings/r440p52r8660d5wdc544rov9/:path*", destination: `${ESPACE}/kd-rings`, permanent: false },
      { source: "/app/trainings/yec6f7nxucoqpx63yopl5ezf/:path*", destination: `${ESPACE}/kd-handstand`, permanent: false },
      // Profil : la page profil ; factures et tout le reste : « Mes formations » (les factures y sont listées)
      { source: "/app/information", destination: `${ESPACE}/profil`, permanent: false },
      { source: "/app", destination: ESPACE, permanent: false },
      { source: "/app/:path*", destination: ESPACE, permanent: false },
      // Pages de vente et paiement : la page /kd-rings de MYUI reste en ligne le temps que sa page Teachuno soit publiée,
      // mais tout achat (/checkout/<id>) se fait sur Teachuno.
      { source: "/kd-rings", destination: KD_RINGS, permanent: false },
      { source: "/kd-handstand", destination: KD_HANDSTAND, permanent: false },
      // Identifiants des programmes dans Strapi : KD Handstand et KD Rings ; tout autre achat va à KD Rings (seul programme vendu par MYUI)
      { source: "/checkout/yec6f7nxucoqpx63yopl5ezf", destination: KD_HANDSTAND_COMMANDE, permanent: false },
      { source: "/checkout/r440p52r8660d5wdc544rov9", destination: KD_RINGS_COMMANDE, permanent: false },
      { source: "/checkout/:id*", destination: KD_RINGS_COMMANDE, permanent: false },
      // Pages publiques
      { source: "/mentions-legales", destination: `${SITE}/mentions-legales`, permanent: false },
      { source: "/", destination: SITE, permanent: false },
      // Tout le reste (hors /api, fichiers de Next, fichiers statiques et page /kd-rings) : l'espace KD Training sur Teachuno
      { source: "/:path((?!api/|_next/|kd-rings$|.*\\.[a-zA-Z0-9]+$).+)", destination: SITE, permanent: false },
    ];
  },
};

export default nextConfig;
