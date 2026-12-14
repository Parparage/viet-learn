/**
 * Écran affiché lorsque l'accès est refusé ou doit être renouvelé.
 *
 * Volontairement sobre et sans détail technique : l'utilisateur n'a pas à
 * savoir s'il s'agit d'une désactivation, d'une expiration ou d'une coupure
 * générale. Seul le texte éventuellement saisi par l'administrateur est
 * repris tel quel.
 */
const CONTENT = {
  'account-off': {
    emoji: '🔒',
    title: 'Accès suspendu',
    body: "Ce compte n'est plus actif. Contactez la personne qui vous a remis vos identifiants.",
  },
  expired: {
    emoji: '⏳',
    title: 'Accès expiré',
    body: "La période d'accès de ce compte est terminée.",
  },
  'app-off': {
    emoji: '🛠️',
    title: 'Application indisponible',
    body: "L'application est momentanément fermée. Réessayez plus tard.",
  },
  'no-profile': {
    emoji: '🔒',
    title: 'Accès non autorisé',
    body: "Ce compte n'est pas autorisé à utiliser l'application.",
  },
  'grace-over': {
    emoji: '📶',
    title: 'Reconnexion nécessaire',
    body: "L'application a fonctionné hors ligne pendant 14 jours. Connectez-vous à Internet puis reconnectez-vous pour continuer.",
  },
}

const FALLBACK = {
  emoji: '🔒',
  title: 'Accès indisponible',
  body: "L'accès n'a pas pu être accordé.",
}

export default function GateNotice({ reason, notice, onRetry, onLeave, busy }) {
  const c = CONTENT[reason] || FALLBACK

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col max-w-lg mx-auto">
      <header className="bg-red-600 text-white px-4 py-6 shadow-md">
        <h1 className="text-xl font-bold tracking-wide text-center">VietLearn</h1>
      </header>

      <div className="flex-1 px-6 py-12 flex flex-col items-center justify-center text-center">
        <p className="text-6xl">{c.emoji}</p>
        <h2 className="text-lg font-bold text-gray-800 mt-5">{c.title}</h2>
        <p className="text-sm text-gray-500 mt-2 leading-relaxed max-w-xs">{c.body}</p>

        {notice && (
          <p className="mt-5 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 leading-relaxed">
            {notice}
          </p>
        )}

        <div className="w-full max-w-xs mt-9 space-y-3">
          <button
            onClick={onRetry}
            disabled={busy}
            className="w-full py-3.5 rounded-xl bg-red-600 text-white font-bold disabled:bg-gray-300 active:scale-95 transition-transform"
          >
            {busy ? 'Vérification…' : 'Réessayer'}
          </button>
          <button
            onClick={onLeave}
            disabled={busy}
            className="w-full py-3.5 rounded-xl bg-gray-100 text-gray-700 font-semibold active:scale-95 transition-transform"
          >
            Changer de compte
          </button>
        </div>
      </div>
    </div>
  )
}
