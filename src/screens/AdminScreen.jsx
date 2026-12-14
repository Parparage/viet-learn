import { useState, useEffect, useCallback } from 'react'
import {
  listAccounts, createAccount, setAccountActive, setAccountExpiry,
  revokeAccount, readSettings, writeSettings, slugFor,
} from '../lib/accounts'

// Caractères sans ambiguïté visuelle : ni 0/O, ni 1/l/I.
const SAFE = 'abcdefghijkmnpqrstuvwxyz23456789'

function generatePassword() {
  const bytes = new Uint8Array(12)
  crypto.getRandomValues(bytes)
  const chars = Array.from(bytes, b => SAFE[b % SAFE.length])
  return `${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8).join('')}`
}

function inDays(days) {
  if (!days) return null
  const d = new Date()
  d.setDate(d.getDate() + Number(days))
  return d.toISOString()
}

const fmtDate = (iso) => iso
  ? new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })
  : null

const isExpired = (a) => !!a.expires_at && Date.parse(a.expires_at) < Date.now()

function Badge({ tone, children }) {
  const tones = {
    green: 'bg-green-100 text-green-700 border-green-200',
    gray:  'bg-gray-100 text-gray-600 border-gray-200',
    red:   'bg-red-100 text-red-700 border-red-200',
    amber: 'bg-amber-100 text-amber-700 border-amber-200',
    blue:  'bg-blue-100 text-blue-700 border-blue-200',
  }
  return (
    <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${tones[tone]}`}>
      {children}
    </span>
  )
}

// ─── Interrupteur général ───────────────────────────────────────────────
function GlobalSwitch({ settings, onSave, saving }) {
  const [enabled, setEnabled] = useState(settings.app_enabled)
  const [notice, setNotice]   = useState(settings.notice || '')

  useEffect(() => {
    setEnabled(settings.app_enabled)
    setNotice(settings.notice || '')
  }, [settings])

  const dirty = enabled !== settings.app_enabled || notice !== (settings.notice || '')

  return (
    <section className={`rounded-2xl border p-4 ${enabled ? 'bg-white border-gray-200' : 'bg-red-50 border-red-200'}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-bold text-gray-800">Interrupteur général</h2>
          <p className="text-xs text-gray-500 mt-1 leading-relaxed">
            Coupe l&apos;application pour tous les invités. Votre compte
            administrateur garde l&apos;accès.
          </p>
        </div>
        <button
          onClick={() => setEnabled(e => !e)}
          role="switch"
          aria-checked={enabled}
          aria-label="Application ouverte aux invités"
          className={`shrink-0 w-14 h-8 rounded-full transition-colors relative ${enabled ? 'bg-green-500' : 'bg-gray-300'}`}
        >
          <span className={`absolute top-1 w-6 h-6 bg-white rounded-full shadow transition-all ${enabled ? 'left-7' : 'left-1'}`} />
        </button>
      </div>

      <p className="mt-3 text-sm font-semibold">
        {enabled
          ? <span className="text-green-700">Application ouverte</span>
          : <span className="text-red-700">Application coupée pour les invités</span>}
      </p>

      <label className="block mt-3">
        <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide">
          Message affiché aux invités (facultatif)
        </span>
        <textarea
          value={notice}
          onChange={e => setNotice(e.target.value)}
          rows={2}
          placeholder="Ex. : accès rouvert après le mariage."
          className="mt-1.5 w-full px-3 py-2 rounded-xl border border-gray-300 text-sm outline-none focus:border-red-500"
        />
      </label>

      <button
        onClick={() => onSave({ app_enabled: enabled, notice })}
        disabled={!dirty || saving}
        className="mt-3 w-full py-3 rounded-xl bg-gray-800 text-white font-semibold text-sm disabled:bg-gray-200 disabled:text-gray-400 active:scale-95 transition-transform"
      >
        {saving ? 'Enregistrement…' : 'Enregistrer'}
      </button>
    </section>
  )
}

// ─── Création d'un compte ───────────────────────────────────────────────
function NewAccount({ onCreated }) {
  const [open, setOpen]         = useState(false)
  const [login, setLogin]       = useState('')
  const [label, setLabel]       = useState('')
  const [password, setPassword] = useState(generatePassword)
  const [days, setDays]         = useState('')
  const [busy, setBusy]         = useState(false)
  const [error, setError]       = useState(null)
  const [done, setDone]         = useState(null)

  const reset = () => {
    setLogin(''); setLabel(''); setPassword(generatePassword()); setDays('')
    setError(null)
  }

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setError(null)
    const res = await createAccount({ login, label, password, expiresAt: inDays(days) })
    setBusy(false)
    if (!res.ok) { setError(res.message); return }
    setDone({ login: slugFor(login), password })
    reset()
    onCreated()
  }

  if (done) {
    return (
      <section className="rounded-2xl border border-green-200 bg-green-50 p-4">
        <h2 className="font-bold text-green-800">Compte créé</h2>
        <p className="text-xs text-green-700 mt-1 leading-relaxed">
          Notez ces identifiants maintenant : le mot de passe ne pourra plus
          être affiché ensuite.
        </p>
        <div className="mt-3 bg-white rounded-xl border border-green-200 p-3 font-mono text-sm">
          <p><span className="text-gray-400">identifiant </span>{done.login}</p>
          <p className="mt-1"><span className="text-gray-400">mot de passe </span>{done.password}</p>
        </div>
        <div className="flex gap-2 mt-3">
          <button
            onClick={() => navigator.clipboard?.writeText(
              `VietLearn\nIdentifiant : ${done.login}\nMot de passe : ${done.password}`
            )}
            className="flex-1 py-2.5 rounded-xl bg-white border border-green-300 text-green-800 font-semibold text-sm active:scale-95 transition-transform"
          >
            Copier
          </button>
          <button
            onClick={() => { setDone(null); setOpen(true) }}
            className="flex-1 py-2.5 rounded-xl bg-green-600 text-white font-semibold text-sm active:scale-95 transition-transform"
          >
            Nouveau compte
          </button>
        </div>
        <button
          onClick={() => { setDone(null); setOpen(false) }}
          className="mt-2 w-full py-2 text-sm text-green-700 font-medium"
        >
          Terminé
        </button>
      </section>
    )
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="w-full py-3.5 rounded-2xl bg-red-600 text-white font-bold active:scale-95 transition-transform"
      >
        + Créer un compte
      </button>
    )
  }

  return (
    <form onSubmit={submit} className="rounded-2xl border border-gray-200 bg-white p-4">
      <h2 className="font-bold text-gray-800">Nouveau compte</h2>

      <label className="block mt-3">
        <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide">Identifiant</span>
        <input
          value={login}
          onChange={e => setLogin(e.target.value)}
          autoCapitalize="none" autoCorrect="off" spellCheck="false"
          placeholder="compteA"
          className="mt-1.5 w-full px-3 py-2.5 rounded-xl border border-gray-300 text-sm outline-none focus:border-red-500"
        />
      </label>

      <label className="block mt-3">
        <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide">Note (facultatif)</span>
        <input
          value={label}
          onChange={e => setLabel(e.target.value)}
          placeholder="Ex. : cousin de la mariée"
          className="mt-1.5 w-full px-3 py-2.5 rounded-xl border border-gray-300 text-sm outline-none focus:border-red-500"
        />
      </label>

      <label className="block mt-3">
        <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide">Mot de passe</span>
        <div className="flex gap-2 mt-1.5">
          <input
            value={password}
            onChange={e => setPassword(e.target.value)}
            autoCapitalize="none" autoCorrect="off" spellCheck="false"
            className="flex-1 px-3 py-2.5 rounded-xl border border-gray-300 font-mono text-sm outline-none focus:border-red-500"
          />
          <button
            type="button"
            onClick={() => setPassword(generatePassword())}
            aria-label="Regénérer le mot de passe"
            className="px-3 rounded-xl bg-gray-100 text-gray-600 active:scale-95 transition-transform"
          >
            🎲
          </button>
        </div>
      </label>

      <label className="block mt-3">
        <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide">Durée d&apos;accès</span>
        <select
          value={days}
          onChange={e => setDays(e.target.value)}
          className="mt-1.5 w-full px-3 py-2.5 rounded-xl border border-gray-300 text-sm bg-white outline-none focus:border-red-500"
        >
          <option value="">Illimitée</option>
          <option value="30">30 jours</option>
          <option value="60">60 jours</option>
          <option value="90">90 jours</option>
          <option value="180">6 mois</option>
          <option value="365">1 an</option>
        </select>
      </label>

      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
          {error}
        </p>
      )}

      <div className="flex gap-2 mt-4">
        <button
          type="button"
          onClick={() => { reset(); setOpen(false) }}
          className="flex-1 py-3 rounded-xl bg-gray-100 text-gray-700 font-semibold text-sm active:scale-95 transition-transform"
        >
          Annuler
        </button>
        <button
          type="submit"
          disabled={busy || login.trim().length < 2}
          className="flex-1 py-3 rounded-xl bg-red-600 text-white font-bold text-sm disabled:bg-gray-200 disabled:text-gray-400 active:scale-95 transition-transform"
        >
          {busy ? 'Création…' : 'Créer'}
        </button>
      </div>
    </form>
  )
}

// ─── Une ligne de compte ────────────────────────────────────────────────
function AccountRow({ account, onRefresh, selfId }) {
  const [busy, setBusy]       = useState(false)
  const [confirm, setConfirm] = useState(false)
  const expired = isExpired(account)
  // Un administrateur qui se desactiverait lui-meme perdrait l'acces a cet
  // ecran, et donc tout moyen de se rallumer. Les comptes administrateurs
  // n'ont donc aucun bouton ici : ils se gerent depuis Supabase.
  const locked = account.id === selfId || account.role === 'admin'

  const act = async (fn) => {
    setBusy(true)
    try { await fn(); onRefresh() }
    catch (e) { alert(`Échec : ${e.message}`) }
    finally { setBusy(false) }
  }

  return (
    <div className={`rounded-2xl border p-3.5 ${account.active && !expired ? 'bg-white border-gray-200' : 'bg-gray-50 border-gray-200'}`}>
      <div className="flex items-center gap-2 flex-wrap">
        <span className="font-bold text-gray-800 font-mono">{account.login}</span>
        {account.role === 'admin' && <Badge tone="blue">admin</Badge>}
        {expired
          ? <Badge tone="amber">expiré</Badge>
          : account.active
            ? <Badge tone="green">actif</Badge>
            : <Badge tone="red">coupé</Badge>}
      </div>

      {account.label && <p className="text-sm text-gray-500 mt-1">{account.label}</p>}

      <p className="text-[11px] text-gray-400 mt-1.5">
        {account.expires_at
          ? `Expire le ${fmtDate(account.expires_at)}`
          : 'Accès illimité'}
        {account.last_seen_at && ` · vu le ${fmtDate(account.last_seen_at)}`}
      </p>

      {!locked && (
        <div className="flex gap-2 mt-3">
          <button
            onClick={() => act(() => setAccountActive(account.id, !account.active))}
            disabled={busy}
            className={`flex-1 py-2.5 rounded-xl font-semibold text-sm active:scale-95 transition-transform disabled:opacity-50 ${
              account.active
                ? 'bg-red-50 text-red-700 border border-red-200'
                : 'bg-green-600 text-white'
            }`}
          >
            {account.active ? 'Désactiver' : 'Réactiver'}
          </button>
          {account.expires_at && (
            <button
              onClick={() => act(() => setAccountExpiry(account.id, inDays(30)))}
              disabled={busy}
              className="px-3 py-2.5 rounded-xl bg-gray-100 text-gray-700 font-semibold text-sm active:scale-95 transition-transform disabled:opacity-50"
              title="Prolonger de 30 jours"
            >
              +30 j
            </button>
          )}
          <button
            onClick={() => setConfirm(true)}
            disabled={busy}
            className="px-3 py-2.5 rounded-xl bg-gray-100 text-gray-500 active:scale-95 transition-transform disabled:opacity-50"
            aria-label="Révoquer le compte"
          >
            🗑
          </button>
        </div>
      )}

      {confirm && (
        <div className="mt-3 rounded-xl bg-red-50 border border-red-200 p-3">
          <p className="text-sm text-red-800 leading-relaxed">
            Révoquer « {account.login} » ? L&apos;accès est retiré
            définitivement et l&apos;identifiant reste réservé.
          </p>
          <div className="flex gap-2 mt-3">
            <button
              onClick={() => setConfirm(false)}
              className="flex-1 py-2.5 rounded-xl bg-white border border-gray-300 text-gray-700 font-semibold text-sm"
            >
              Annuler
            </button>
            <button
              onClick={() => { setConfirm(false); act(() => revokeAccount(account.id)) }}
              className="flex-1 py-2.5 rounded-xl bg-red-600 text-white font-bold text-sm"
            >
              Révoquer
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Écran ──────────────────────────────────────────────────────────────
export default function AdminScreen({ onBack, selfId }) {
  const [accounts, setAccounts] = useState([])
  const [settings, setSettings] = useState({ app_enabled: true, notice: null })
  const [loading, setLoading]   = useState(true)
  const [saving, setSaving]     = useState(false)
  const [error, setError]       = useState(null)

  const refresh = useCallback(async () => {
    try {
      const [list, conf] = await Promise.all([listAccounts(), readSettings()])
      setAccounts(list)
      setSettings(conf)
      setError(null)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { refresh() }, [refresh])

  const saveSettings = async (next) => {
    setSaving(true)
    try { await writeSettings(next); await refresh() }
    catch (e) { alert(`Échec : ${e.message}`) }
    finally { setSaving(false) }
  }

  const guests = accounts.filter(a => a.role !== 'admin')
  const actifs = guests.filter(a => a.active && !isExpired(a)).length

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col max-w-lg mx-auto">
      <header className="bg-gray-800 text-white px-4 py-4 shadow-md sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            aria-label="Retour"
            className="text-2xl leading-none px-1 active:scale-90 transition-transform"
          >
            ←
          </button>
          <div>
            <h1 className="text-lg font-bold">Administration</h1>
            <p className="text-gray-300 text-xs">
              {loading ? 'Chargement…' : `${actifs} compte(s) actif(s) sur ${guests.length}`}
            </p>
          </div>
        </div>
      </header>

      <div className="flex-1 px-4 py-5 space-y-4">
        {error && (
          <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
            {error}
          </p>
        )}

        <GlobalSwitch settings={settings} onSave={saveSettings} saving={saving} />

        <NewAccount onCreated={refresh} />

        <div className="space-y-3">
          <h2 className="text-xs font-bold text-gray-500 uppercase tracking-wide px-1">
            Comptes
          </h2>
          {loading && <p className="text-sm text-gray-400 px-1">Chargement…</p>}
          {!loading && accounts.length === 0 && (
            <p className="text-sm text-gray-400 px-1">Aucun compte pour le moment.</p>
          )}
          {accounts.map(a => (
            <AccountRow key={a.id} account={a} onRefresh={refresh} selfId={selfId} />
          ))}
        </div>

        <p className="text-[11px] text-gray-400 leading-relaxed px-1 pt-2">
          Une désactivation prend effet dès que le téléphone de l&apos;invité
          retrouve le réseau, et au plus tard au bout de 14 jours hors ligne.
        </p>
      </div>
    </div>
  )
}
