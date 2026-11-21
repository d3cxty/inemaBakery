"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "../../components/icons";
import { apiFetch } from "../../lib/api";
import { copy } from "../../lib/copy";

export default function LoginPage() {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const submit = async () => {
    if (!/^\d{4,6}$/.test(pin)) {
      setError("Enter a 4 to 6 digit PIN.");
      return;
    }
    try {
      await apiFetch("/auth/login", { method: "POST", body: JSON.stringify({ pin }) });
      router.replace("/");
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : "Login failed. Try again.");
      setPin("");
    }
  };
  return <main className="grid min-h-screen place-items-center bg-flour p-4">
    <section className="w-full max-w-sm text-center">
      <div className="mx-auto mb-6 grid size-16 place-items-center rounded-2xl bg-leaf text-wheat"><Icon name="ingredient" size={40} /></div>
      <h1 className="font-heading text-3xl font-semibold text-leaf">{copy.appName}</h1>
      <p className="mt-8 text-lg">Enter PIN</p>
      <div className="my-4 flex justify-center gap-3" aria-label="PIN entered">{[0, 1, 2, 3, 4, 5].map((index) => <span key={index} className={`size-4 rounded-full border-2 border-leaf ${pin[index] ? "bg-leaf" : "bg-transparent"}`} />)}</div>
      <p className="min-h-6 text-sm text-berry" role="alert">{error}</p>
      <div className="mx-auto mt-4 grid max-w-xs grid-cols-3 gap-2">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((digit) => <button key={digit} className="min-h-14 rounded-xl border border-mist bg-surface text-xl" onClick={() => setPin((current) => current.length < 6 ? `${current}${digit}` : current)}>{digit}</button>)}
        <button className="min-h-14 rounded-xl border border-mist bg-surface" aria-label="Clear PIN" onClick={() => setPin("")}>Clear</button>
        <button className="min-h-14 rounded-xl bg-leaf text-surface" onClick={submit}>Enter</button>
      </div>
    </section>
  </main>;
}
