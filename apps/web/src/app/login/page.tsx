"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "../../components/icons";
import { apiFetch } from "../../lib/api";
import { copy } from "../../lib/copy";
import { buildLoginPayload, normalizeLoginPhone } from "../../lib/auth";

export default function LoginPage() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    const normalizedPhone = normalizeLoginPhone(phone);
    if (!/^078\d{7}$/.test(normalizedPhone)) {
      setError(copy.login.invalidPhone);
      return;
    }
    if (!/^\d{4,6}$/.test(pin)) {
      setError(copy.login.invalidPin);
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch("/auth/login", { method: "POST", body: JSON.stringify(buildLoginPayload(phone, pin)) });
      router.replace("/");
    } catch (loginError) {
      const message = loginError instanceof Error ? loginError.message : copy.login.loginFailed;
      if (message.includes("Too many")) setError(copy.login.rateLimited);
      else if (message.includes("Wrong phone") || message.includes("phone or PIN")) setError(copy.login.wrongPhoneOrPin);
      else setError(copy.login.loginFailed);
      setPin("");
    } finally {
      setSubmitting(false);
    }
  };

  return <main className="grid min-h-screen place-items-center bg-flour p-4">
    <section className="w-full max-w-sm rounded-xl border border-mist bg-surface p-6">
      <div className="mx-auto grid size-16 place-items-center rounded-2xl bg-leaf text-wheat"><Icon name="ingredient" size={40} /></div>
      <h1 className="mt-4 text-center font-heading text-3xl font-semibold text-leaf">{copy.appName}</h1>
      <form className="mt-6 grid gap-4" onSubmit={submit}>
        <label className="grid gap-2 text-sm font-medium" htmlFor="phone">
          {copy.login.phoneLabel}
          <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required maxLength={13}
            className="min-h-12 rounded-xl border border-mist bg-surface px-4 text-base text-ink"
            placeholder={copy.login.phonePlaceholder} value={phone}
            onChange={(event) => { setPhone(event.target.value); setError(""); }} />
        </label>
        <label className="grid gap-2 text-sm font-medium" htmlFor="pin">
          {copy.login.pinLabel}
          <input id="pin" name="pin" type="password" inputMode="numeric" autoComplete="off" required maxLength={6}
            className="min-h-12 rounded-xl border border-mist bg-surface px-4 text-center text-xl text-ink"
            value={pin} onChange={(event) => { setPin(event.target.value.replace(/\D/g, "").slice(0, 6)); setError(""); }} />
        </label>
        <p className="min-h-6 text-sm text-berry" role="alert">{error}</p>
        <button type="submit" className="min-h-12 rounded-xl bg-leaf px-5 text-surface" disabled={submitting}>
          {submitting ? copy.login.signingIn : copy.login.enter}
        </button>
      </form>
    </section>
  </main>;
}
