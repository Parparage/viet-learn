import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabaseUrl = url
export const supabaseKey = key

export const supabase = (url && key) ? createClient(url, key) : null

// Client jetable, sans persistance de session, utilisé uniquement par l'écran
// d'administration pour créer un compte invité : sans cela, le signUp
// remplacerait la session de l'administrateur par celle du nouveau compte.
export function makeSignupClient() {
  if (!url || !key) return null
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: 'viet-signup-scratch',
    },
  })
}

// URL publique d'un fichier audio Assimil
export function assimilAudioUrl(lessonNum, filename) {
  if (!url) return null
  return `${url}/storage/v1/object/public/assimil/L${String(lessonNum).padStart(3,'0')}/${filename}`
}

export const supabaseReady = !!(url && key)
