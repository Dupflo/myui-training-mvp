import { redirect } from "next/navigation"

// L'ancienne connexion automatique par e-mail (/autosignin?email=…) permettait
// d'entrer dans le compte de n'importe quel client : elle est supprimée.
// Les liens déjà envoyés mènent désormais à la page de connexion.
export default function AutosigninPage() {
  redirect("/login")
}
