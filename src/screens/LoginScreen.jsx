import { useState } from 'react'

/**
 * Écran de connexion au portail.
 *
 * Aucun mot de passe n'est vérifié ici : les identifiants partent vers
 * Supabase Auth, qui seul détient les empreintes. Le message d'erreur est
 * identique pour un identifiant inconnu et un mot de passe faux, afin de ne
 * pas révéler quels comptes existent.
 */
export default function LoginScreen({ onSubmit, busy, error, notice }) {
  const [login, setLogin]       = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow]         = useState(false)

  const ready = login.trim().length >= 2 && password.length >= 1

  const handleSubmit = (e) => {
    e.preventDefault()
    if (ready && !busy) onSubmit(login, password)
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col max-w-lg mx-auto">
      <header className="bg-red-600 text-white px-4 py-6 shadow-md">
        <h1 className="text-xl font-bold tracking-wide text-center">VietLearn</h1>
        <p className="text-red-100 text-xs text-center mt-1">
          Apprentissage du vietnamien
        </p>
      </header>

      <form onSubmit={handleSubmit} className="flex-1 px-5 py-8">
        <p className="text-5xl text-center">🔐</p>
        <h2 className="text-lg font-bold text-gray-800 text-center mt-4">
          Accès réservé
        </h2>
        <p className="text-sm text-gray-500 text-center mt-1.5 leading-relaxed">
          Saisissez l&apos;identifiant et le mot de passe qui vous ont été remis.
        </p>

        {notice && (
          <p className="mt-5 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 leading-relaxed">
            {notice}
          </p>
        )}

        <label className="block mt-7">
          <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">
            Identifiant
          </span>
          <input
            type="text"
            value={login}
            onChange={e => setLogin(e.target.value)}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck="false"
            autoComplete="username"
            placeholder="compteA"
            className="mt-1.5 w-full px-4 py-3.5 rounded-xl border border-gray-300 bg-white text-gray-800 focus:border-red-500 focus:ring-2 focus:ring-red-100 outline-none"
          />
        </label>

        <label className="block mt-4">
          <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">
            Mot de passe
          </span>
          <div className="relative mt-1.5">
            <input
              type={show ? 'text' : 'password'}
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck="false"
              autoComplete="current-password"
              className="w-full px-4 py-3.5 pr-12 rounded-xl border border-gray-300 bg-white text-gray-800 focus:border-red-500 focus:ring-2 focus:ring-red-100 outline-none"
            />
            <button
              type="button"
              onClick={() => setShow(s => !s)}
              aria-label={show ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
              className="absolute right-2 top-1/2 -translate-y-1/2 px-2 py-2 text-lg"
            >
              {show ? '🙈' : '👁️'}
            </button>
          </div>
        </label>

        {error && (
          <p role="alert" className="mt-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={!ready || busy}
          className="mt-7 w-full py-4 rounded-xl bg-red-600 text-white font-bold disabled:bg-gray-300 disabled:text-gray-500 active:scale-95 transition-transform"
        >
          {busy ? 'Vérification…' : 'Se connecter'}
        </button>

        <p className="mt-6 text-xs text-gray-400 text-center leading-relaxed">
          Une fois connecté, l&apos;application fonctionne hors ligne pendant
          14 jours.
        </p>
      </form>
    </div>
  )
}
