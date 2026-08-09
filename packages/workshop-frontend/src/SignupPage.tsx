import { useState, useEffect, FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { RpcStub } from "capnweb";
import { PublicApi } from "@gadgets/workshop-shared/api";
import { normalizeAccountId } from "@gadgets/workshop-shared/account-id";
import { Hexagon } from "@phosphor-icons/react";
import { Input, Button, Banner, Loader } from "@cloudflare/kumo";
import { hashPassword } from "./passwordHash";
import { useServerConfig, useServerConfigError, useSiteName } from "./ServerConfigContext";
import { useDocumentTitle } from "./useDocumentTitle";
import OAuthButtons from "./components/auth/OAuthButtons";
import SiteLogo from "./components/SiteLogo";
import { useConnectionLost } from "./RpcContext";

interface SignupPageProps {
  rpcStub: RpcStub<PublicApi>;
}

export default function SignupPage({ rpcStub }: SignupPageProps) {
  const serverConfig = useServerConfig();
  const serverConfigError = useServerConfigError();
  const siteName = useSiteName();
  const connectionLost = useConnectionLost();
  useDocumentTitle("Create account");

  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [username, setUsername] = useState("");
  const [step, setStep] = useState<"email" | "verify" | "legacy">("email");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = window.setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  if (!serverConfig) {
    if (serverConfigError && !connectionLost) {
      return (
        <div
          role="alert"
          className="min-h-screen flex flex-col items-center justify-center gap-4 bg-kumo-base px-4"
        >
          <p className="text-sm text-kumo-danger text-center">
            Couldn&apos;t load deployment settings.
          </p>
          <Button variant="secondary" onClick={() => window.location.reload()}>Reload</Button>
        </div>
      );
    }
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-kumo-base px-4">
        <Loader size="lg" />
        <p className="text-sm text-kumo-subtle text-center">
          {connectionLost ? "Can't reach the server. Retrying…" : "Loading…"}
        </p>
      </div>
    );
  }

  const authVendors = serverConfig.authVendors ?? [];
  const signupsEnabled = serverConfig.signupsEnabled;
  const emailSignupEnabled = serverConfig.emailSignupEnabled;
  const signupEmailDomains = serverConfig.signupEmailDomains ?? [];
  const passwordAuthEnabled = serverConfig.passwordAuthEnabled && signupsEnabled;
  // Legacy username form only when password auth is on AND email-code signup is not configured.
  const legacySignupEnabled = passwordAuthEnabled && !emailSignupEnabled;
  const emailFlowEnabled = passwordAuthEnabled && emailSignupEnabled;

  const domainHint =
    signupEmailDomains.length > 0
      ? `Sign-up is limited to ${signupEmailDomains.map((d) => "@" + d).join(", ")} addresses.`
      : null;

  const emailError =
    email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeAccountId(email))
      ? "Enter a valid email address"
      : undefined;

  const passwordError =
    password && password.length < 8
      ? "Must be at least 8 characters"
      : undefined;

  const confirmError =
    confirmPassword && confirmPassword !== password
      ? "Passwords do not match"
      : undefined;

  const usernameError =
    username && !/^[a-z0-9_-]+$/i.test(username)
      ? "Letters, numbers, underscores, and hyphens only"
      : undefined;

  const sendCode = async () => {
    if (!email || emailError || loading) return;
    setLoading(true);
    setError(null);
    try {
      await rpcStub.startEmailSignup(normalizeAccountId(email));
      setStep("verify");
      setResendIn(60);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send verification code");
    } finally {
      setLoading(false);
    }
  };

  const completeEmail = async (e: FormEvent) => {
    e.preventDefault();
    if (!code || !password || passwordError || confirmError || loading) return;
    setLoading(true);
    setError(null);
    try {
      const normalized = normalizeAccountId(email);
      const passwordHash = await hashPassword(normalized, password);
      const token = await rpcStub.completeEmailSignup(
        normalized,
        code.trim(),
        normalized.split("@")[0],
        passwordHash,
      );
      if (token) {
        localStorage.setItem("authToken", token);
        window.location.href = "/";
      } else {
        setError("An account with this email already exists. Sign in instead.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Account creation failed");
    } finally {
      setLoading(false);
    }
  };

  const completeLegacy = async (e: FormEvent) => {
    e.preventDefault();
    if (!username || !password || usernameError || passwordError || confirmError || loading) return;
    setLoading(true);
    setError(null);
    try {
      const normalized = normalizeAccountId(username);
      const passwordHash = await hashPassword(normalized, password);
      const token = await rpcStub.createAccount(normalized, normalized, passwordHash);
      if (token) {
        localStorage.setItem("authToken", token);
        window.location.href = "/";
      } else {
        setError("Username already exists");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Account creation failed");
    } finally {
      setLoading(false);
    }
  };

  // Pick the initial flow once config is known (avoid flashing the wrong form).
  const activeLegacy = legacySignupEnabled && (step === "legacy" || !emailFlowEnabled);
  const activeEmail =
    emailFlowEnabled && (step === "email" || step === "verify");

  return (
    <div className="min-h-screen flex items-center justify-center bg-kumo-base px-4 relative overflow-hidden">
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage:
            "radial-gradient(circle, var(--color-kumo-line) 1px, transparent 1px)",
          backgroundSize: "24px 24px",
          maskImage:
            "linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,0) 70%)",
          WebkitMaskImage:
            "linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,0) 70%)",
        }}
      />

      <div className="w-full max-w-sm relative">
        <div className="flex flex-col items-center mb-8">
          <SiteLogo size={40} className="mb-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-kumo-brand mb-3">
              <Hexagon size={20} className="text-white" weight="bold" />
            </div>
          </SiteLogo>
          <h1 className="text-xl font-semibold text-kumo-default">
            {siteName}
          </h1>
          <p className="text-sm text-kumo-subtle mt-1">Create your account</p>
        </div>

        {!signupsEnabled && (
          <Banner
            variant="default"
            title="Signups are closed"
            className="mb-4"
          >
            New account registration is currently disabled on this deployment.
          </Banner>
        )}

        {signupsEnabled && domainHint && (
          <Banner variant="default" title="Company email required" className="mb-4">
            {domainHint}
          </Banner>
        )}

        {activeEmail && step === "email" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendCode();
            }}
            className="space-y-4"
          >
            <Input
              label="Work email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoFocus
              autoComplete="email"
              disabled={loading}
              placeholder={
                signupEmailDomains[0]
                  ? `you@${signupEmailDomains[0]}`
                  : "you@company.com"
              }
              error={emailError}
            />
            {error && <Banner variant="error" title={error} />}
            <Button
              type="submit"
              variant="primary"
              disabled={!email || !!emailError || loading}
              loading={loading}
              className="w-full justify-center"
            >
              Send verification code
            </Button>
          </form>
        )}

        {activeEmail && step === "verify" && (
          <form onSubmit={completeEmail} className="space-y-4">
            <p className="text-sm text-kumo-subtle">
              We sent a 6-digit code to <span className="text-kumo-default">{normalizeAccountId(email)}</span>.
            </p>
            <Input
              label="Verification code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoFocus
              autoComplete="one-time-code"
              inputMode="numeric"
              disabled={loading}
              placeholder="123456"
            />
            <Input
              type="password"
              label="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              disabled={loading}
              placeholder="••••••••"
              error={passwordError}
            />
            <Input
              type="password"
              label="Confirm Password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              disabled={loading}
              placeholder="••••••••"
              error={confirmError}
            />
            {error && <Banner variant="error" title={error} />}
            <Button
              type="submit"
              variant="primary"
              disabled={
                !code || !password || !confirmPassword || !!passwordError || !!confirmError || loading
              }
              loading={loading}
              className="w-full justify-center"
            >
              Create account
            </Button>
            <div className="flex items-center justify-between text-sm">
              <button
                type="button"
                className="text-kumo-brand hover:underline"
                onClick={() => {
                  setStep("email");
                  setError(null);
                  setCode("");
                }}
              >
                Change email
              </button>
              <button
                type="button"
                className="text-kumo-brand hover:underline disabled:text-kumo-subtle disabled:no-underline"
                disabled={resendIn > 0 || loading}
                onClick={() => void sendCode()}
              >
                {resendIn > 0 ? `Resend in ${resendIn}s` : "Resend code"}
              </button>
            </div>
          </form>
        )}

        {activeLegacy && (
          <form onSubmit={completeLegacy} className="space-y-4">
            <Input
              label="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoFocus
              autoComplete="username"
              disabled={loading}
              placeholder="your-username"
              error={usernameError}
            />
            <Input
              type="password"
              label="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              disabled={loading}
              placeholder="••••••••"
              error={passwordError}
            />
            <Input
              type="password"
              label="Confirm Password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              disabled={loading}
              placeholder="••••••••"
              error={confirmError}
            />
            {error && <Banner variant="error" title={error} />}
            <Button
              type="submit"
              variant="primary"
              disabled={
                !username ||
                !password ||
                !confirmPassword ||
                !!usernameError ||
                !!passwordError ||
                !!confirmError ||
                loading
              }
              loading={loading}
              className="w-full justify-center"
            >
              Create account
            </Button>
          </form>
        )}

        {authVendors.length > 0 && (
          <div className={passwordAuthEnabled ? "mt-6" : ""}>
            {passwordAuthEnabled && (
              <div className="flex items-center gap-3 mb-4">
                <div className="h-px flex-1 bg-kumo-line" />
                <span className="text-xs text-kumo-subtle">or</span>
                <div className="h-px flex-1 bg-kumo-line" />
              </div>
            )}
            <OAuthButtons rpcStub={rpcStub} vendors={authVendors} />
          </div>
        )}

        {passwordAuthEnabled && (
          <p className="text-center text-sm text-kumo-subtle mt-6">
            Already have an account?{" "}
            <Link to="/" className="text-kumo-brand hover:underline font-medium">
              Sign in
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}
