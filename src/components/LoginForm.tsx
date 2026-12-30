"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, Loader2 } from "lucide-react";
import { Logo } from "@/components/Logo";

const DEMO_ACCOUNTS = [
  {
    name: "Abhishek",
    role: "Owner demo account",
    email: "abhishek@draftly.demo",
    password: "Draftly@123",
  },
  {
    name: "Reviewer",
    role: "Collaborator demo account",
    email: "reviewer@draftly.demo",
    password: "Draftly@123",
  },
];

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "Unable to sign in. Please check your credentials.");
        setLoading(false);
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Network error while signing in. Please try again.");
      setLoading(false);
    }
  }

  function fillDemo(demoEmail: string, demoPassword: string) {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError(null);
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-label="Sign in to Draftly">
        <div className="auth-header">
          <Logo href="" />
          <h1 className="auth-title">Welcome back</h1>
          <p className="auth-subtitle">
            Sign in to create, edit, and share documents in your workspace.
          </p>
        </div>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          {error ? (
            <div className="alert alert-error" role="alert">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{error}</span>
            </div>
          ) : null}

          <div className="field">
            <label htmlFor="login-email" className="field-label">
              Email address
            </label>
            <input
              id="login-email"
              type="email"
              className="input"
              placeholder="abhishek@draftly.demo"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="login-password" className="field-label">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              className="input"
              placeholder="Enter your password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? (
              <>
                <Loader2 size={16} className="spin" />
                Signing in...
              </>
            ) : (
              <>
                Sign in
                <ArrowRight size={16} />
              </>
            )}
          </button>
        </form>

        <div className="demo-box">
          <p className="demo-box-title">Quick demo accounts</p>
          <div className="demo-accounts">
            {DEMO_ACCOUNTS.map((account) => (
              <button
                key={account.email}
                type="button"
                className="demo-chip"
                onClick={() => fillDemo(account.email, account.password)}
              >
                <span className="demo-chip-name">{account.name}</span>
                <span className="demo-chip-role">{account.role}</span>
              </button>
            ))}
          </div>
          <p className="demo-password-hint">
            Seeded password for both demo accounts: <code>Draftly@123</code>
          </p>
        </div>
      </section>
    </main>
  );
}

