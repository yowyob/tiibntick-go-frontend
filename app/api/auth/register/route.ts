import { NextRequest, NextResponse } from 'next/server'
import {
  coreBearerPost,
  gatewayAuthPost,
  GatewayConfigError,
  getDefaultServiceZoneIds,
  getSignupOrganizationCode,
} from '@/lib/server/tnt-gateway'
import {
  buildUsername,
  enrichSession,
  mapDiscoverContexts,
  mapDiscoverSignUpContexts,
  mapSessionFromSelect,
  pickPreferredLoginContext,
  type AuthSession,
  type UiUserType,
} from '@/lib/auth-mapper'

type RegisterRole = 'client' | 'freelancer'

async function createBusinessProfile(
  role: RegisterRole,
  accessToken: string,
  tenantId?: string
): Promise<{ clientId?: string; deliveryPersonId?: string; actorId?: string; tenantId?: string }> {
  const headers: Record<string, string> = {}
  if (tenantId) headers['X-Tenant-Id'] = tenantId

  if (role === 'client') {
    const res = await coreBearerPost<any>('/api/v1/clients', {}, accessToken, headers)
    if (!res.ok) {
      // Profile may already exist
      if (res.status === 409 || res.status === 400) {
        return {}
      }
      throw new Error(res.message || 'Échec création profil client Core.')
    }
    const p = res.data || {}
    return {
      clientId: p.id ? String(p.id) : p.actorId ? String(p.actorId) : undefined,
      actorId: p.actorId ? String(p.actorId) : undefined,
      tenantId: p.tenantId ? String(p.tenantId) : undefined,
    }
  }

  const zones = getDefaultServiceZoneIds()
  const res = await coreBearerPost<any>(
    '/api/v1/freelancers',
    {
      serviceZoneIds: zones,
      availabilitySlots: [],
    },
    accessToken,
    headers
  )
  if (!res.ok) {
    if (res.status === 409 || res.status === 400) {
      return {}
    }
    throw new Error(res.message || 'Échec création profil livreur Core.')
  }
  const p = res.data || {}
  return {
    deliveryPersonId: p.actorId
      ? String(p.actorId)
      : p.id
        ? String(p.id)
        : undefined,
    actorId: p.actorId ? String(p.actorId) : undefined,
    tenantId: p.tenantId ? String(p.tenantId) : undefined,
  }
}

/**
 * End-to-end signup:
 * 1) discover-sign-up-contexts
 * 2) sign-up Kernel
 * 3) login (discover-contexts → select-context) en réutilisant le tenant choisi
 * 4) étape 6 — profil métier Core (/clients ou /freelancers)
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const role = (body?.role === 'freelancer' ? 'freelancer' : 'client') as RegisterRole
    const firstName = String(body?.firstName || body?.prenom || '').trim()
    const lastName = String(body?.lastName || body?.nom || '').trim()
    const email = String(body?.email || '').trim().toLowerCase()
    const password = String(body?.password || body?.motDePasse || '')
    const phone = String(body?.phone || body?.telephone || '').trim()
    const username = String(body?.username || buildUsername(email, firstName, lastName)).trim()

    // Continuation multi-contexte inscription
    let signUpSelectionToken = body?.signUpSelectionToken
      ? String(body.signUpSelectionToken)
      : ''
    let contextId = body?.contextId ? String(body.contextId) : ''
    let signupTenantId = body?.tenantId ? String(body.tenantId) : undefined
    let signupOrgId = body?.organizationId ? String(body.organizationId) : undefined

    if (!firstName || !lastName || !email || !password) {
      return NextResponse.json(
        { message: 'Prénom, nom, email et mot de passe sont requis.' },
        { status: 400 }
      )
    }

    // ── 1. Discover sign-up contexts (si pas déjà choisi) ──
    if (!signUpSelectionToken || !contextId) {
      const organizationCode = String(
        body?.organizationCode || getSignupOrganizationCode() || ''
      ).trim()
      if (!organizationCode) {
        return NextResponse.json(
          {
            message:
              'TNT_SIGNUP_ORGANIZATION_CODE manquant. Impossible de rattacher le compte à une organisation.',
          },
          { status: 503 }
        )
      }

      const discovered = await gatewayAuthPost('/discover-sign-up-contexts', {
        organizationCode,
      })
      if (!discovered.ok) {
        return NextResponse.json(
          {
            message: discovered.message || 'Impossible de découvrir les contextes d’inscription.',
            errorCode: discovered.errorCode,
          },
          { status: discovered.status || 502 }
        )
      }

      const mapped = mapDiscoverSignUpContexts(discovered.data)
      if (!mapped.selectionToken || mapped.contexts.length === 0) {
        return NextResponse.json(
          { message: 'Aucun contexte d’inscription disponible pour cette organisation.' },
          { status: 403 }
        )
      }

      if (mapped.contexts.length > 1 && !contextId) {
        return NextResponse.json({
          needsSignUpContextSelection: true,
          selectionToken: mapped.selectionToken,
          expiresInSeconds: mapped.expiresInSeconds,
          contexts: mapped.contexts,
        })
      }

      const chosen = contextId
        ? mapped.contexts.find((c) => c.contextId === contextId) || mapped.contexts[0]
        : mapped.contexts[0]

      signUpSelectionToken = mapped.selectionToken
      contextId = chosen.contextId
      signupTenantId = chosen.tenantId
      signupOrgId = chosen.organizationId
    }

    // ── 2. Kernel sign-up ──
    const intendedRole: UiUserType = role === 'freelancer' ? 'LIVREUR' : 'CLIENT'
    const signUpBody = {
      firstName,
      lastName,
      username,
      email,
      password,
      phoneNumber: phone || undefined,
      signUpSelectionToken,
      contextId,
      tenantId: signupTenantId,
      onboardingData: {
        platform: 'GO',
        intendedRole: role === 'freelancer' ? 'FREELANCER' : 'CLIENT',
      },
    }

    const signedUp = await gatewayAuthPost('/sign-up', signUpBody)
    if (!signedUp.ok) {
      return NextResponse.json(
        {
          message: signedUp.message || 'Échec de l’inscription Kernel.',
          errorCode: signedUp.errorCode,
        },
        { status: signedUp.status || 502 }
      )
    }

    // ── 3. Login immédiat (réutilise les credentials) ──
    const loginDiscover = await gatewayAuthPost('/discover-contexts', {
      principal: email,
      password,
    })
    if (!loginDiscover.ok) {
      return NextResponse.json(
        {
          message:
            signedUp.message ||
            'Compte créé, mais connexion automatique impossible. Connectez-vous manuellement.',
          accountCreated: true,
          errorCode: loginDiscover.errorCode,
        },
        { status: 201 }
      )
    }

    const loginMapped = mapDiscoverContexts(loginDiscover.data)
    if (!loginMapped.selectionToken || loginMapped.contexts.length === 0) {
      return NextResponse.json(
        {
          message: 'Compte créé, mais aucun contexte de connexion. Connectez-vous manuellement.',
          accountCreated: true,
        },
        { status: 201 }
      )
    }

    const preferred = pickPreferredLoginContext(loginMapped.contexts, signupTenantId)
    if (!preferred) {
      return NextResponse.json(
        {
          needsLoginContextSelection: true,
          accountCreated: true,
          selectionToken: loginMapped.selectionToken,
          contexts: loginMapped.contexts,
        },
        { status: 201 }
      )
    }

    // Si plusieurs contextes et aucun tenant préféré clair → laisser l’UI choisir
    if (loginMapped.contexts.length > 1 && !signupTenantId) {
      return NextResponse.json({
        needsLoginContextSelection: true,
        accountCreated: true,
        selectionToken: loginMapped.selectionToken,
        contexts: loginMapped.contexts,
      })
    }

    const selected = await gatewayAuthPost('/select-context', {
      selectionToken: loginMapped.selectionToken,
      contextId: preferred.contextId,
    })
    if (!selected.ok) {
      return NextResponse.json(
        {
          message:
            'Compte créé, mais sélection de contexte échouée. Connectez-vous manuellement.',
          accountCreated: true,
          errorCode: selected.errorCode,
        },
        { status: 201 }
      )
    }

    let session: AuthSession = enrichSession(mapSessionFromSelect(selected.data), {
      firstName,
      lastName,
      email,
      phone,
      userType: intendedRole,
      tenantId: signupTenantId || preferred.tenantId,
      organizationId: signupOrgId || preferred.organizationId,
    })

    // ── 4. Étape 6 — profil métier Core ──
    try {
      const profile = await createBusinessProfile(role, session.token, session.tenantId)
      session = enrichSession(session, {
        userType: intendedRole,
        clientId: profile.clientId,
        deliveryPersonId: profile.deliveryPersonId,
        actorId: profile.actorId,
        tenantId: profile.tenantId || session.tenantId,
      })
    } catch (profileErr: any) {
      // Compte auth OK : on renvoie la session quand même, avec avertissement
      console.warn('[auth/register] profil métier:', profileErr?.message)
      return NextResponse.json({
        needsContextSelection: false,
        session,
        profileWarning:
          profileErr?.message ||
          'Compte créé et connecté, mais le profil métier n’a pas pu être initialisé.',
      })
    }

    return NextResponse.json({
      needsContextSelection: false,
      session,
      kernelSignUp: signedUp.data ?? null,
    })
  } catch (err: any) {
    if (err instanceof GatewayConfigError) {
      return NextResponse.json({ message: err.message }, { status: 503 })
    }
    console.error('[auth/register]', err)
    return NextResponse.json(
      { message: err?.message || 'Erreur lors de l’inscription.' },
      { status: 500 }
    )
  }
}
