import { useState, useEffect, useCallback, useRef } from 'react'
import {
  AUTH_ENABLED, checkAccess, signIn, signOut, readGuard, graceLeft,
} from '../lib/accounts'

// États possibles :
//   checking  → vérification en cours
//   open      → portail désactivé (VITE_AUTH_ENABLED absent) : accès libre
//   login     → identifiants demandés
//   granted   → accès accordé
//   denied    → compte désactivé, expiré, non autorisé, ou application coupée
//   stale     → tolérance hors ligne épuisée, reconnexion exigée
export function useAuthGate() {
  const [gate, setGate] = useState(
    AUTH_ENABLED ? { state: 'checking' } : { state: 'open' }
  )
  const [busy, setBusy]   = useState(false)
  const [error, setError] = useState(null)
  const running = useRef(false)

  const revalidate = useCallback(async () => {
    if (!AUTH_ENABLED || running.current) return
    running.current = true
    try {
      setGate(await checkAccess())
    } finally {
      running.current = false
    }
  }, [])

  // Vérification au lancement.
  useEffect(() => { revalidate() }, [revalidate])

  // Le kill switch doit prendre effet au plus tôt : on revérifie dès que le
  // réseau revient et chaque fois que l'application repasse au premier plan.
  useEffect(() => {
    if (!AUTH_ENABLED) return
    const onVisible = () => { if (!document.hidden) revalidate() }
    window.addEventListener('online', revalidate)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('online', revalidate)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [revalidate])

  const submit = useCallback(async (login, password) => {
    setBusy(true)
    setError(null)
    try {
      const res = await signIn(login, password)
      if (!res.ok) {
        // Message volontairement identique pour un identifiant inconnu et un
        // mot de passe faux : ne pas révéler quels comptes existent.
        const msg = /network|fetch|Failed/i.test(res.error?.message || '')
          ? "Serveur injoignable. Vérifiez votre connexion."
          : 'Identifiant ou mot de passe incorrect.'
        setError(msg)
        return false
      }
      const verdict = await checkAccess()
      setGate(verdict)
      if (verdict.state !== 'granted') {
        // Compte réel mais non autorisé : on ne laisse pas une session ouverte.
        await signOut()
      }
      return verdict.state === 'granted'
    } catch (err) {
      setError("Serveur injoignable. Vérifiez votre connexion.")
      return false
    } finally {
      setBusy(false)
    }
  }, [])

  const leave = useCallback(async () => {
    setBusy(true)
    await signOut()
    setGate({ state: 'login' })
    setBusy(false)
  }, [])

  const guard = readGuard()

  return {
    gate,
    busy,
    error,
    submit,
    leave,
    revalidate,
    account:   gate.account || guard || null,
    isAdmin:   (gate.account?.role || guard?.role) === 'admin',
    offline:   !!gate.offline,
    graceLeft: gate.offline ? graceLeft(guard) : null,
  }
}
