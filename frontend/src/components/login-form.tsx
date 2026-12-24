"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  apiGet,
  apiSend,
  formatApiError,
  type SessionResponse,
} from "@/lib/api";

const NO_ACCOUNTS_MESSAGE =
  "No login account exists yet. Create one with house-build-monitor user create USERNAME.";

export function LoginForm() {
  const router = useRouter();
  const [username, setUsername] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [sessionLoadError, setSessionLoadError] = React.useState<string | null>(
    null,
  );
  const [sessionInfo, setSessionInfo] = React.useState<SessionResponse | null>(
    null,
  );
  const [pending, setPending] = React.useState(false);
  const [shakeKey, setShakeKey] = React.useState(0);

  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const session = await apiGet<SessionResponse>("/auth/session");
        if (!cancelled) {
          setSessionInfo(session);
          setSessionLoadError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setSessionLoadError(formatApiError(err));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const showNoAccountsHint =
    sessionInfo !== null && sessionInfo.required && !sessionInfo.has_users;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);
    setPending(true);
    try {
      await apiSend<SessionResponse>("POST", "/auth/login", {
        username,
        password,
      });
      router.push("/");
      router.refresh();
    } catch (err) {
      setSubmitError(formatApiError(err));
      setShakeKey((current) => current + 1);
    } finally {
      setPending(false);
    }
  }

  return (
    <Card
      key={shakeKey}
      className={
        shakeKey > 0 ? "login-shake w-full max-w-sm" : "w-full max-w-sm"
      }
    >
      <CardHeader>
        <CardTitle>Sign in</CardTitle>
        <CardDescription>
          Use the account created with the CLI. The session lasts one hour.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit}>
          <FieldGroup>
            {sessionLoadError !== null ? (
              <Alert variant="destructive">
                <AlertTitle>Could not load session</AlertTitle>
                <AlertDescription>{sessionLoadError}</AlertDescription>
              </Alert>
            ) : null}
            {showNoAccountsHint ? (
              <Alert>
                <AlertTitle>No account yet</AlertTitle>
                <AlertDescription>{NO_ACCOUNTS_MESSAGE}</AlertDescription>
              </Alert>
            ) : null}
            {submitError !== null ? (
              <Alert variant="destructive">
                <AlertTitle>Could not sign in</AlertTitle>
                <AlertDescription>{submitError}</AlertDescription>
              </Alert>
            ) : null}
            <Field>
              <FieldLabel htmlFor="login-username">Username</FieldLabel>
              <Input
                id="login-username"
                name="username"
                autoComplete="username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                disabled={pending}
                required
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="login-password">Password</FieldLabel>
              <Input
                id="login-password"
                name="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                disabled={pending}
                required
              />
            </Field>
            <Button type="submit" className="w-full" disabled={pending}>
              {pending ? "Signing in…" : "Sign in"}
            </Button>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
