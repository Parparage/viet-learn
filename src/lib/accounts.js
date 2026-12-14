// ─────────────────────────────────────────────────────────────────────────
//  Portail d'accès — couche d'abstraction
//
//  L'autorisation réelle est portée par Supabase :
//    • le mot de passe est vérifié par Supabase Auth (bcrypt, côté serveur) ;
//    • l'accès exige une ligne « profiles » que seul l'administrateur peut
//      créer (Row Level Security) ;
//    • le masquage de l'écran admin côté navigateur n'est que cosmétique.
//
//  Rien ici ne vérifie un mot de passe localement : aucun secret n'est
//  présent dans le code livré au téléphone.
// ─────────────────────────────────────────────────────────────────────────
import { supabase, makeSignupClient } from './supabase'

// Les comptes n'ont pas de vraie adresse de courriel. Le TLD « .app » est
// conservé car Supabase refuse certains TLD réservés à la validation.
// Un seul endroit à changer si besoin.
export const EMAIL_DOMAIN = 'vietlearn.app'

// Tolérance hors ligne, décidée le 14 décembre 2026 : après une connexion
// réussie, l'application reste utilisable 14 jours sans réseau. Au-delà, une
// reconnexion est exigée. C'est le délai maximal d'effet de l'interrupteur.
export const GRACE_DAYS = 14
export const GRACE_MS   = GRACE_DAYS * 24 * 60 * 60 * 1000

const GUARD_KEY = 'viet-access'

// Le portail ne s'active que si la variable est explicitement à « true » ET
// que Supabase est configuré. Tant que le projet Supabase n'existe pas,
// l'application reste utilisable normalement.
export const AUTH_ENABLED =
  import.meta.env.VITE_AUTH_ENABLED === 'true' && !!supabase

// ─── Identifiant → adresse interne ──────────────────────────────────────
// Déterministe : l'écran d'administration et l'écran de connexion doivent
// produire exactement la même adresse pour un identifiant donné.
export function emailFor(login) {
  const slug = String(login || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
  return `${slug}@${EMAIL_DOMAIN}`
}

export function loginIsValid(login) {
  const slug = String(login || '').trim()
  return slug.length >= 2 && /^[A-Za-z0-9._-]+$/.test(slug)
}

// ─── Mémoire locale de l'autorisation (tolérance hors ligne) ────────────
export function readGuard() {
  try {
    const raw = localStorage.getItem(GUARD_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function writeGuard(account) {
  try {
    localStorage.setItem(GUARD_KEY, JSON.stringify({
      id:        account.id,
      login:     account.login,
      label:     account.label,
      role:      account.role,
      expiresAt: account.expires_at ? Date.parse(account.expires_at) : null,
      checkedAt: Date.now(),
    }))
  } catch { /* stockage plein ou refusé : la tolérance sera simplement nulle */ }
}

export function clearGuard() {
  try { localStorage.removeItem(GUARD_KEY) } catch { /* sans conséquence */ }
}

// Jours restants avant qu'une reconnexion ne soit exigée.
export function graceLeft(guard) {
  if (!guard?.checkedAt) return 0
  const left = GRACE_MS - (Date.now() - guard.checkedAt)
  return Math.max(0, Math.ceil(left / (24 * 60 * 60 * 1000)))
}

// ─── Décision hors ligne ────────────────────────────────────────────────
// Appelée quand Supabase est injoignable. Ne fait confiance qu'à ce qui a
// été constaté en ligne lors de la dernière vérification réussie.
export function offlineDecision() {
  const guard = readGuard()
  if (!guard) return { state: 'login', reason: 'offline-unknown' }

  if (guard.expiresAt && Date.now() > guard.expiresAt) {
    return { state: 'denied', reason: 'expired', account: guard }
  }
  if (Date.now() - guard.checkedAt > GRACE_MS) {
    return { state: 'stale', reason: 'grace-over', account: guard }
  }
  return { state: 'granted', account: guard, offline: true }
}

// ─── Vérification en ligne ──────────────────────────────────────────────
// Renvoie l'un des états : login | granted | denied | stale | offline-error
async function inspect(userId) {
  const [profileRes, settingsRes] = await Promise.all([
    supabase
      .from('profiles')
      .select('id,login,label,role,active,expires_at')
      .eq('id', userId)
      .maybeSingle(),
    supabase
      .from('app_settings')
      .select('app_enabled,notice')
      .eq('id', 1)
      .maybeSingle(),
  ])

  if (profileRes.error) throw profileRes.error

  const profile = profileRes.data
  // Un compte Supabase sans ligne « profiles » n'a jamais été autorisé par
  // l'administrateur : aucun accès.
  if (!profile) return { state: 'denied', reason: 'no-profile' }
  if (!profile.active) return { state: 'denied', reason: 'account-off', account: profile }
  if (profile.expires_at && Date.now() > Date.parse(profile.expires_at)) {
    return { state: 'denied', reason: 'expired', account: profile }
  }

  // L'interrupteur global ne coupe pas les administrateurs, sans quoi il
  // serait impossible de rallumer l'application depuis le téléphone.
  const settings = settingsRes.data
  if (settings && settings.app_enabled === false && profile.role !== 'admin') {
    return { state: 'denied', reason: 'app-off', account: profile, notice: settings.notice }
  }

  return { state: 'granted', account: profile, notice: settings?.notice || null }
}

export async function checkAccess() {
  if (!AUTH_ENABLED) return { state: 'open' }

  let session = null
  try {
    const { data } = await supabase.auth.getSession()
    session = data?.session || null
  } catch {
    return offlineDecision()
  }

  if (!session) {
    clearGuard()
    return { state: 'login' }
  }

  try {
    const verdict = await inspect(session.user.id)
    if (verdict.state === 'granted') {
      writeGuard(verdict.account)
      supabase.rpc('touch_last_seen').catch(() => {})
    } else {
      clearGuard()
    }
    return verdict
  } catch (err) {
    // On ne distingue pas une panne réseau d'une panne de service : dans les
    // deux cas on retombe sur la tolérance hors ligne.
    const fallback = offlineDecision()
    return { ...fallback, networkError: String(err?.message || err) }
  }
}

export async function signIn(login, password) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: emailFor(login),
    password,
  })
  if (error) return { ok: false, error }
  return { ok: true, userId: data.user.id }
}

export async function signOut() {
  clearGuard()
  try { await supabase.auth.signOut() } catch { /* déjà déconnecté */ }
}

// ═════════════════════════════════════════════════════════════════════════
//  Administration — toutes ces fonctions dépendent de la RLS pour leur
//  sécurité. Un invité qui les appellerait recevrait une erreur ou un
//  résultat vide : le serveur refuse, pas le navigateur.
// ═════════════════════════════════════════════════════════════════════════

export function slugFor(login) {
  return String(login || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '')
}

export async function listAccounts() {
  const { data, error } = await supabase
    .from('profiles')
    .select('id,login,label,role,active,expires_at,created_at,last_seen_at')
    .order('created_at', { ascending: true })
  if (error) throw error
  return data || []
}

export async function createAccount({ login, label, password, expiresAt }) {
  const slug = slugFor(login)
  if (!loginIsValid(slug)) {
    return { ok: false, message: "Identifiant invalide (lettres, chiffres, point, tiret)." }
  }
  if (!password || password.length < 8) {
    return { ok: false, message: 'Mot de passe : 8 caractères minimum.' }
  }

  const scratch = makeSignupClient()
  if (!scratch) return { ok: false, message: 'Supabase non configuré.' }

  const { data, error } = await scratch.auth.signUp({
    email: emailFor(slug),
    password,
  })
  if (error) return { ok: false, message: error.message }

  // Supabase masque les doublons : il renvoie un utilisateur factice dont la
  // liste « identities » est vide, pour empêcher l'énumération des comptes.
  if (!data.user?.id || data.user.identities?.length === 0) {
    return { ok: false, message: `L'identifiant « ${slug} » est déjà pris.` }
  }

  const { error: profileError } = await supabase.from('profiles').insert({
    id:         data.user.id,
    login:      slug,
    label:      label?.trim() || null,
    role:       'guest',
    active:     true,
    expires_at: expiresAt || null,
  })
  if (profileError) {
    return {
      ok: false,
      message: `Compte créé mais autorisation refusée : ${profileError.message}`,
    }
  }

  return { ok: true, login: slug }
}

export async function setAccountActive(id, active) {
  const { error } = await supabase.from('profiles').update({ active }).eq('id', id)
  if (error) throw error
}

export async function setAccountExpiry(id, expiresAt) {
  const { error } = await supabase
    .from('profiles')
    .update({ expires_at: expiresAt || null })
    .eq('id', id)
  if (error) throw error
}

// Retire l'autorisation. Le compte Supabase Auth subsiste (sa suppression
// exige la clé « service_role », qui n'a pas sa place dans un navigateur),
// mais sans ligne « profiles » il n'ouvre plus rien.
export async function revokeAccount(id) {
  const { error } = await supabase.from('profiles').delete().eq('id', id)
  if (error) throw error
}

export async function readSettings() {
  const { data, error } = await supabase
    .from('app_settings')
    .select('app_enabled,notice,updated_at')
    .eq('id', 1)
    .maybeSingle()
  if (error) throw error
  return data || { app_enabled: true, notice: null }
}

export async function writeSettings({ app_enabled, notice }) {
  const { error } = await supabase
    .from('app_settings')
    .update({ app_enabled, notice: notice?.trim() || null, updated_at: new Date().toISOString() })
    .eq('id', 1)
  if (error) throw error
}
