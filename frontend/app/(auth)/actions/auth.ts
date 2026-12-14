'use server'

import { loginSchema, registerSchema, resetPasswordLinkSchema, resetPasswordSchema } from "@/lib/validations/auth";
import { fetchCMS } from "@/utils/fetchers";
import console from "console";
import { cookies } from "next/headers";

const STRAPI_URL = process.env.API_URL || "http://localhost:1337"

function generateRandomPassword(length: number): string {
  const charset = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let password = "";
  for (let i = 0; i < length; i++) {
    const randomIndex = Math.floor(Math.random() * charset.length);
    password += charset[randomIndex];
  }
  return password;
}

export async function register(prevState: unknown, formData: FormData) {
  const cookiesList = await cookies()

  const tempPassword = generateRandomPassword(7)

  const rawFormData = {
    email: formData.get("email"),
    username: formData.get("email"),
    password: tempPassword,
    temp_password: tempPassword
  }

  const validatedFields = registerSchema.safeParse(rawFormData)

  if (!validatedFields.success) {
    return {
      errors: validatedFields.error.flatten().fieldErrors,
    }
  }

  try {
    const response = await fetch(`${STRAPI_URL}/auth/local/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(rawFormData),
    })

    if (response.ok) {
      const data = await response.json()
      const { jwt } = data

      // Stocker le JWT dans un cookie HttpOnly
      cookiesList.set("token", jwt, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        maxAge: 60 * 60 * 24 * 7, // 1 semaine
        path: "/",
      })

      return { success: true }
    } else {
      const error = await response.json()
      console.error(error)
      return { error: "Un compte existe déjà avec ces identifiants" }
    }
  } catch (error) {
    console.error(error)
    return { error: "Une erreur est survenue lors d'inscription" }
  }
}

export async function login(prevState: unknown, formData: FormData) {
  const cookiesList = await cookies()

  const validatedFields = loginSchema.safeParse({
    identifier: formData.get("email"),
    password: formData.get("password"),
  })

  if (!validatedFields.success) {
    return {
      errors: validatedFields.error.flatten().fieldErrors,
    }
  }

  const { identifier, password } = validatedFields.data

  try {
    const response = await fetch(`${STRAPI_URL}/auth/local`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier, password }),
    })

    if (response.ok) {
      const data = await response.json()

      const { jwt } = data

      // Stocker le JWT dans un cookie HttpOnly
      cookiesList.set("token", jwt, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        maxAge: 60 * 60 * 24 * 7, // 1 semaine
        path: "/",
      })

      return { success: true }
    } else {
      const error = await response.json()
      console.error(error)
      return { error: "Identifiants invalides" }
    }
  } catch (error) {
    console.error(error)
    return { error: "Une erreur est survenue lors de la connexion" }
  }
}

export async function getCurrentUser() {
  const cookiesList = await cookies()
  const token = cookiesList.get("token")?.value

  if (!token) {
    return null
  }

  try {
    const response = await fetch(`${STRAPI_URL}/users/me`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })

    if (!response.ok) {
      return null
    }

    const user = await response.json()
    return user
  } catch (error) {
    console.error("Error fetching user:", error)
    return null
  }
}
/**
 * Enregistre le premier mot de passe d'un compte créé au paiement.
 * Le backend n'exige pas le mot de passe temporaire tant que
 * `createdPassword` est à false : le JWT suffit, et il efface le mot de passe
 * temporaire au passage.
 */
export async function changeUserPassword(_user: null, formData: FormData) {
  const cookiesList = await cookies()
  const token = cookiesList.get("token")?.value

  if (!token) {
    return { error: "Votre session a expiré, veuillez vous reconnecter." }
  }

  const password = formData.get("password")

  if (typeof password !== "string" || password.length < 6) {
    return { error: "Le mot de passe doit contenir au moins 6 caractères." }
  }

  try {
    const response = await fetch(`${STRAPI_URL}/auth/change-password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        // Ignoré par le backend pour un premier mot de passe
        currentPassword: "",
        password,
        passwordConfirmation: password,
      }),
    })

    if (!response.ok) {
      const body = await response.json().catch(() => null)
      console.error("change-password failed", response.status, body)
      return {
        error:
          "Impossible d'enregistrer ce mot de passe. Réessayez, ou contactez contact@myui-training.com.",
      }
    }

    return { success: true }
  } catch (error) {
    console.error("changeUserPassword error:", error)
    return {
      error: "Une erreur est survenue. Réessayez dans quelques instants.",
    }
  }
}

export async function signOut() {
  const cookiesList = await cookies()

  cookiesList.delete("token")

  return { success: true }
}

/**
 * Retour de paiement Stripe : le backend vérifie la session de paiement et
 * renvoie un JWT si le compte n'a pas encore de mot de passe choisi.
 * Le webhook Stripe peut arriver après la redirection : on réessaie un peu.
 */
export async function loggedUserFromSession(session_id: string) {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const response = await fetch(
        `${STRAPI_URL}/users?session_id=${encodeURIComponent(session_id)}`,
        { headers: { "Content-Type": "application/json" }, cache: "no-store" }
      )

      if (response.ok) {
        const { jwt } = await response.json()
        if (jwt) {
          const cookiesList = await cookies()
          cookiesList.set("token", jwt, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            maxAge: 60 * 60 * 24 * 7, // 1 semaine
            path: "/",
          })
          return { success: true }
        }
      }
    } catch (error) {
      console.error("loggedUserFromSession error:", error)
    }

    await new Promise((resolve) => setTimeout(resolve, 1500))
  }

  return { success: false }
}


export async function sendResetPasswordLink(_: unknown, formData: FormData) {
  try {

    const validatedFields = resetPasswordLinkSchema.safeParse({
      email: formData.get("email"),
    })

    if (!validatedFields.success) {
      return {
        errors: validatedFields.error.flatten().fieldErrors,
      }
    }

    const { email } = validatedFields.data

    const response = await fetch(`${STRAPI_URL}/auth/forgot-password`, {
      method: 'POST',
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    })

    if (!response.ok) {
      console.error(
        "forgot-password failed",
        response.status,
        await response.text()
      )
      return {
        error:
          "L'envoi du lien a échoué. Réessayez, ou contactez contact@myui-training.com.",
      }
    }

    return { success: true }
  } catch (error) {
    console.error("sendResetPasswordLink error:", error)
    return {
      error: "Une erreur est survenue. Réessayez dans quelques instants.",
    }
  }
}

export async function resetPasswordAndSignIn(_: unknown, formData: FormData) {
  try {


    const validatedFields = resetPasswordSchema.safeParse({
      "password": formData.get("password"),
      "passwordConfirmation": formData.get("password"),
      "code": formData.get("code"),
    })

    if (!validatedFields.success) {
      return {
        errors: validatedFields.error.flatten().fieldErrors,
      }
    }

    const response = await fetch(`${STRAPI_URL}/auth/reset-password`, {

      method: 'POST',
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(validatedFields.data)
    })

    if (response.ok) {
      const cookiesList = await cookies()
      const data = await response.json()
      const { jwt } = data

      // Stocker le JWT dans un cookie HttpOnly
      cookiesList.set("token", jwt, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        maxAge: 60 * 60 * 24 * 7, // 1 semaine
        path: "/",
      })

      // Le backend marque le compte createdPassword=true lors du reset.

      return { success: true }
    } else {
      const body = await response.json().catch(() => null)
      console.error("reset-password failed", response.status, body)
      return {
        error:
          body?.error?.message === "Incorrect code provided"
            ? "Ce lien de réinitialisation n'est plus valide. Demandez-en un nouveau."
            : "Impossible de réinitialiser le mot de passe. Demandez un nouveau lien, ou contactez contact@myui-training.com.",
      }
    }
  } catch (error) {
    console.error("resetPasswordAndSignIn error:", error)
    return {
      error: "Une erreur est survenue. Réessayez dans quelques instants.",
    }
  }
}


export async function generateCheckoutPage({ programId, email, customerId, coupon, promotion_code, }: { programId: string, email?: string, customerId?: string, coupon?: string, promotion_code?: string }) {
  try {
    const checkoutPage = await fetchCMS({
      path: `programs/${programId}/checkout`,
      method: "POST",
      body: { customerId, email, coupon, promotion_code },
      cache: 'no-cache'
    })
    return checkoutPage
  } catch (error) {
    console.error(error)
    return error
  }
}

export async function addUserToWaitList(formData: FormData) {
  try {
    const rawFormData = { name: formData.get('name'), email: formData.get('email'), organization: formData.get('organization') }

    const response = await fetchCMS({
      path: `transactional/waitlist`,
      method: "POST",
      body: rawFormData,
    })
    return response
  } catch (error) {
    console.error(error)
    return error
  }
}

