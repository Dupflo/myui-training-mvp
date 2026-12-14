import Stripe from "stripe";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, null)

// Une session de paiement ne permet de se connecter que pendant 24 h
const CHECKOUT_LOGIN_MAX_AGE_S = 60 * 60 * 24

export default function (plugin) {
  const sanitizeOutput = (user) => {
    const {
      password, resetPasswordToken, confirmationToken, temp_password, ...sanitizedUser
    } = user;
    return sanitizedUser;
  };

  const contentType = 'plugin::users-permissions.user'
  const getService = (name: string) => strapi.plugin('users-permissions').service(name)

  plugin.controllers.user.me = async (ctx) => {
    if (!ctx.state.user) {
      return ctx.unauthorized();
    }

    const users = await strapi.documents(contentType).findMany({
      filters: { id: ctx.state.user.id },
      populate: { programs: { fields: ["id", "title"] } }
    });

    ctx.body = sanitizeOutput(users[0]);
  };

  /**
   * GET /api/users?session_id=cs_…  (route publique)
   *
   * Retour de paiement Stripe : connecte l'acheteur qui n'a pas encore choisi
   * son mot de passe en renvoyant un JWT. L'ID de session Stripe fait office
   * de secret (il n'est connu que de l'acheteur, via l'URL de retour).
   * Ne renvoie jamais la fiche utilisateur ni le mot de passe temporaire.
   * La recherche par e-mail (?email=) a été supprimée : elle exposait le
   * mot de passe temporaire de n'importe quel client.
   */
  plugin.controllers.user.find = async (ctx) => {
    const sessionId = ctx.query.session_id

    if (typeof sessionId !== 'string' || !sessionId.startsWith('cs_')) {
      return ctx.badRequest('session_id is required')
    }

    try {
      const session = await stripe.checkout.sessions.retrieve(sessionId);

      const isPaid = session.status === 'complete'
        && ['paid', 'no_payment_required'].includes(session.payment_status)
      const isRecent = Date.now() / 1000 - session.created < CHECKOUT_LOGIN_MAX_AGE_S

      if (!isPaid || !isRecent) {
        return ctx.notFound('no user for this session')
      }

      let email = session.customer_details?.email
      if (!email && session.customer) {
        const customer: any = await stripe.customers.retrieve(session.customer as string);
        email = customer?.email
      }

      const user = await strapi.documents(contentType).findFirst({
        filters: {
          $or: [
            ...(session.customer ? [{ customer_id: session.customer as string }] : []),
            ...(email ? [{ email: email.toLowerCase() }] : []),
          ]
        }
      });

      // Un compte qui a déjà son mot de passe passe par /login
      if (!user || user.createdPassword || user.blocked) {
        return ctx.notFound('no user for this session')
      }

      ctx.body = { jwt: getService('jwt').issue({ id: user.id }) }
    } catch (error) {
      strapi.log.error(`users.find (session) failed: ${error?.message}`)
      return ctx.notFound('no user for this session')
    }
  };

  const authFactory = plugin.controllers.auth

  plugin.controllers.auth = (deps) => {
    const auth = authFactory(deps)
    const originalChangePassword = auth.changePassword
    const originalResetPassword = auth.resetPassword

    /**
     * Premier mot de passe (compte créé par le webhook Stripe,
     * createdPassword = false) : pas besoin du mot de passe actuel, le JWT
     * suffit. Le mot de passe temporaire est effacé.
     * Sinon : comportement standard de Strapi.
     */
    auth.changePassword = async (ctx) => {
      if (ctx.state.user) {
        const user = await strapi.db.query(contentType).findOne({
          where: { id: ctx.state.user.id }
        });

        if (user && !user.createdPassword) {
          const { password, passwordConfirmation } = ctx.request.body || {}

          if (typeof password !== 'string' || password.length < 6) {
            return ctx.badRequest('Password must be at least 6 characters')
          }
          if (password !== passwordConfirmation) {
            return ctx.badRequest('Passwords do not match')
          }

          await getService('user').edit(user.id, {
            password,
            createdPassword: true,
            temp_password: null,
          })

          ctx.send({
            jwt: getService('jwt').issue({ id: user.id }),
            user: sanitizeOutput(user),
          })
          return
        }
      }

      return originalChangePassword(ctx)
    }

    /**
     * Réinitialisation par e-mail : l'utilisateur vient de choisir son mot de
     * passe, on le marque donc comme créé (sinon il boucle sur /set-password).
     */
    auth.resetPassword = async (ctx) => {
      const code = ctx.request.body?.code
      const user = typeof code === 'string' && code
        ? await strapi.db.query(contentType).findOne({ where: { resetPasswordToken: code } })
        : null

      await originalResetPassword(ctx)

      if (user && ctx.status >= 200 && ctx.status < 300) {
        await strapi.db.query(contentType).update({
          where: { id: user.id },
          data: { createdPassword: true, temp_password: null },
        })
      }
    }

    return auth
  }

  return plugin;
};
