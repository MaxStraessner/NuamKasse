import { FormEvent, useState } from "react";
import { Eye, EyeOff, KeyRound, LogIn, UserRound, Wallet } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "../app/AuthContext";

export function LoginPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const user = await auth.login({ username: username.trim(), password });
      const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || "/";
      navigate(user.must_change_password ? "/change-password" : from, { replace: true });
    } catch (err) {
      setError(err instanceof TypeError ? "Keine Verbindung zur Kasse. Bitte prüfe das Internet und versuche es erneut." : err instanceof Error ? err.message : "Anmeldung fehlgeschlagen.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="auth-screen">
      <form className="auth-panel" onSubmit={(event) => void handleSubmit(event)}>
        <Wallet className="login-wallet" aria-hidden="true" />
        <h1>Nuam Kasse</h1>
        <p className="auth-copy">Jede Person meldet sich mit ihrem eigenen Namen an.</p>

        <label className="form-field">
          <span><UserRound aria-hidden="true" /> Benutzername</span>
          <input
            name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="next"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            required
          />
        </label>

        <div className="form-field">
          <label htmlFor="login-password"><KeyRound aria-hidden="true" /> Passwort</label>
          <div className="password-row">
            <input
              id="login-password" name="password" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="go" autoComplete="current-password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
            <button aria-label={showPassword ? "Passwort ausblenden" : "Passwort anzeigen"} type="button" onClick={() => setShowPassword((value) => !value)}>
              {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
            </button>
          </div>
        </div>

        {error ? <p className="form-error" role="alert">{error}</p> : null}

        <button className="primary-action" type="submit" disabled={isSubmitting}>
          <LogIn aria-hidden="true" /> {isSubmitting ? "Anmeldung läuft …" : "Anmelden"}
        </button>
        <details className="login-help" open={error ? true : undefined}>
          <summary>Hilfe beim Anmelden</summary>
          <p>Nutze den Benutzernamen deines Kontos. Mit dem Auge kannst du das Passwort prüfen. Achte auf Leerzeichen und große Buchstaben im Passwort.</p>
          <p>Passwort vergessen? Wer die Konten verwaltet, kann unter Einstellungen → Konten und Passwörter deinen Namen prüfen und ein Startpasswort setzen.</p>
        </details>
      </form>
    </main>
  );
}
