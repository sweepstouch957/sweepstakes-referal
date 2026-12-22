"use client";

// st.sweepstouch.com/mis-sorteos — el cliente pone su número, recibe un OTP y ve todos
// sus sorteos (tiendas, tickets, si ganó). Diseño: claude.ai/artifact/6ET5T8T9PFG9kawHg2ZGRR
import { useEffect, useRef, useState } from "react";
import Cookies from "js-cookie";
import { OtpService } from "@/services/otp.service";
import { loginParticipant } from "@/services/sweeptake.service";
import { getMySweeps, type MySweep, type MySweepsResponse } from "@/services/mySweeps.service";
import s from "./page.module.css";

const otp = new OtpService();
const TOKEN = "sweepstakes_token";

type Step = "phone" | "code" | "list" | "detail";

const METHOD: Record<string, string> = {
  tablet: "en caja (tablet)",
  qr: "código QR",
  pinpad: "en caja",
  web: "en la web",
  referral: "invitaste a un amigo",
  promotor: "con promotor",
  cashier: "con la cajera",
  welcome: "bienvenida",
};

const fmtPhone = (v: string) => {
  const d = v.replace(/\D/g, "").slice(0, 10);
  if (d.length < 4) return d;
  if (d.length < 7) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
};
const fmtDate = (v: string | null, time = false) =>
  v
    ? new Date(v).toLocaleString("es-US", {
        day: "numeric",
        month: "short",
        ...(time ? { hour: "numeric", minute: "2-digit" } : { year: "numeric" }),
      })
    : "";
const daysLeft = (end: string | null) => {
  if (!end) return null;
  const d = Math.ceil((new Date(end).getTime() - Date.now()) / 86400000);
  return d > 0 ? d : null;
};
const errMsg = (e: unknown, fallback: string) => {
  const any = e as { response?: { data?: { error?: string; message?: string } }; error?: string; message?: string };
  return any?.response?.data?.error || any?.response?.data?.message || any?.error || fallback;
};
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("") || "ST";

/* ---------- iconos (inline, sin emoji) ---------- */
const I = {
  gift: (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12v9H4v-9" /><path d="M2 7h20v5H2z" /><path d="M12 21V7" /><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z" /><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z" /></svg>
  ),
  phone: (
    <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="3" /><path d="M11 18h2" /></svg>
  ),
  back: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg>,
  next: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>,
  logout: (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5" /><path d="M21 12H9" /></svg>
  ),
  trophy: (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 21h8" /><path d="M12 17v4" /><path d="M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M17 5h3v2a3 3 0 0 1-3 3" /><path d="M7 5H4v2a3 3 0 0 0 3 3" /></svg>
  ),
  bag: (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h18l-1.5 11a2 2 0 0 1-2 1.7H6.5a2 2 0 0 1-2-1.7z" /><path d="M8 9V6a4 4 0 0 1 8 0v3" /></svg>
  ),
};

function PrizeArt({ sweep, size }: { sweep: MySweep; size: "sm" | "lg" }) {
  const img = sweep.prizes[0]?.image || sweep.image;
  return (
    <div className={size === "lg" ? s.artLg : s.artSm}>
      {img ? <img src={img} alt="" /> : <span className={s.icon}>{I.gift}</span>}
    </div>
  );
}

export default function MisSorteosPage() {
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [data, setData] = useState<MySweepsResponse | null>(null);
  const [current, setCurrent] = useState<MySweep | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  const digits = phone.replace(/\D/g, "");

  // Sesión guardada (7 días, mismo token que /win): entra directo.
  useEffect(() => {
    const t = Cookies.get(TOKEN);
    if (!t) return;
    setBusy(true);
    getMySweeps(t)
      .then((r) => {
        setData(r);
        setStep("list");
      })
      .catch(() => Cookies.remove(TOKEN))
      .finally(() => setBusy(false));
  }, []);

  useEffect(() => {
    if (seconds <= 0) return;
    const id = setTimeout(() => setSeconds((v) => v - 1), 1000);
    return () => clearTimeout(id);
  }, [seconds]);

  useEffect(() => {
    if (step === "code") codeRef.current?.focus();
    window.scrollTo({ top: 0 });
  }, [step]);

  async function sendCode() {
    if (digits.length !== 10) return setError("Escribe tu número de 10 dígitos.");
    setBusy(true);
    setError("");
    try {
      const r = await otp.sendOtp({ phone: digits, channel: "sms" });
      setSeconds(r.data?.secondsLeft || 60);
      setCode("");
      setStep("code");
    } catch (e) {
      setError(errMsg(e, "No pudimos enviar el código. Intenta de nuevo."));
    } finally {
      setBusy(false);
    }
  }

  async function verify(value = code) {
    if (value.length !== 6 || busy) return;
    setBusy(true);
    setError("");
    try {
      const r = await loginParticipant({ phone: digits, otp: value });
      Cookies.set(TOKEN, r.token, { expires: 7 });
      setData(await getMySweeps(r.token));
      setStep("list");
    } catch (e) {
      const m = errMsg(e, "Código incorrecto o vencido.");
      setError(
        /no encontrado/i.test(m)
          ? "Este número todavía no participa en ningún sorteo. Regístrate en tu tienda y vuelve."
          : m
      );
      setCode("");
    } finally {
      setBusy(false);
    }
  }

  function logout() {
    Cookies.remove(TOKEN);
    setData(null);
    setPhone("");
    setStep("phone");
  }

  /* ---------- 1 · número ---------- */
  if (step === "phone") {
    return (
      <main className={s.app}>
        <section className={s.hero}>
          <div className={s.brand}>sweeps<b>TOUCH</b></div>
          <div className={s.floatTicket}>
            <span className={s.floatIcon}>{I.gift}</span>
            <div>
              <small>TU TICKET</small>
              <strong>ST-4F9K2</strong>
            </div>
          </div>
        </section>
        <section className={s.body}>
          <h1 className={s.h1}>Mis sorteos</h1>
          <p className={s.lead}>Tus tickets y los sorteos donde participas, en todas tus tiendas.</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendCode();
            }}
          >
            <label className={s.label} htmlFor="phone">Tu número de celular</label>
            <div className={s.phoneField}>
              <span>+1</span>
              <input
                id="phone"
                inputMode="tel"
                autoComplete="tel-national"
                placeholder="(201) 555-0148"
                value={fmtPhone(phone)}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <p className={s.help}>Usa el número con el que te registraste en la tienda.</p>
            {error && <p className={s.error} role="alert">{error}</p>}
            <button className={s.cta} disabled={busy || digits.length !== 10}>
              {busy ? "Enviando…" : "Enviarme el código"}
            </button>
          </form>
          <p className={s.fine}>Te enviamos un código por SMS. Pueden aplicar tarifas de mensajes y datos.</p>
        </section>
      </main>
    );
  }

  /* ---------- 2 · código ---------- */
  if (step === "code") {
    return (
      <main className={`${s.app} ${s.pad}`}>
        <button className={s.backLink} onClick={() => setStep("phone")}>
          <span className={s.icon}>{I.back}</span>Atrás
        </button>
        <div className={s.emblem}><span className={s.icon}>{I.phone}</span></div>
        <h1 className={s.h1}>Revisa tus mensajes</h1>
        <p className={s.lead}>
          Enviamos un código de 6 dígitos al <b>+1 {fmtPhone(digits)}</b>
        </p>
        <label className={s.otp} onClick={() => codeRef.current?.focus()}>
          <input
            ref={codeRef}
            className={s.otpInput}
            inputMode="numeric"
            autoComplete="one-time-code"
            aria-label="Código de 6 dígitos"
            maxLength={6}
            value={code}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, "").slice(0, 6);
              setCode(v);
              if (v.length === 6) verify(v);
            }}
          />
          {Array.from({ length: 6 }).map((_, i) => (
            <span key={i} className={`${s.box} ${code[i] ? s.boxFull : ""} ${i === code.length ? s.boxNow : ""}`}>
              {code[i] || ""}
            </span>
          ))}
        </label>
        {error && <p className={s.error} role="alert">{error}</p>}
        <p className={s.resend}>
          {seconds > 0 ? (
            <>Reenviar en 0:{String(seconds).padStart(2, "0")}</>
          ) : (
            <button onClick={sendCode} disabled={busy}>Reenviar código</button>
          )}
        </p>
        <button className={s.cta} disabled={busy || code.length !== 6} onClick={() => verify()}>
          {busy ? "Verificando…" : "Ver mis sorteos"}
        </button>
        <button className={s.ghost} onClick={() => setStep("phone")}>Cambiar número</button>
      </main>
    );
  }

  if (!data) {
    return (
      <main className={`${s.app} ${s.center}`}>
        <div className={s.spinner} aria-label="Cargando" />
      </main>
    );
  }

  /* ---------- 4 · detalle ---------- */
  if (step === "detail" && current) {
    const left = daysLeft(current.endDate);
    const active = current.status === "in progress";
    const store = current.stores[0];
    return (
      <main className={s.app}>
        <section className={s.detailHero}>
          <button className={s.backWhite} onClick={() => setStep("list")}>
            <span className={s.icon}>{I.back}</span>Mis sorteos
          </button>
          <div className={s.detailTop}>
            <div>
              <span className={s.chipWhite}>
                {current.won ? "¡Ganaste!" : active ? (left ? `En curso · quedan ${left} días` : "En curso") : "Cerrado"}
              </span>
              <h1>{current.prizes[0]?.name || current.name}</h1>
              <p>{current.name}{current.endDate ? ` · cierra ${fmtDate(current.endDate)}` : ""}</p>
            </div>
            <PrizeArt sweep={current} size="lg" />
          </div>
        </section>
        {store && (
          <div className={s.storeCard}>
            <div className={s.storeLogo}>{store.image ? <img src={store.image} alt="" /> : initials(store.name)}</div>
            <div>
              <small>{current.stores.length > 1 ? `TIENDAS (${current.stores.length})` : "TIENDA"}</small>
              <strong>{current.stores.map((x) => x.name).join(" · ")}</strong>
              {store.address && current.stores.length === 1 && <span>{store.address}</span>}
            </div>
          </div>
        )}
        <div className={s.duo}>
          <div className={s.statInk}><b>{current.tickets.length}</b><span>tus tickets</span></div>
          <div className={s.statSoft}>
            <b>{current.winnersCount || 1} {current.winnersCount > 1 ? "ganadores" : "ganador"}</b>
            <span>se elige al azar</span>
          </div>
        </div>
        <div className={s.sectionRow}><span>TUS TICKETS</span><em>más reciente primero</em></div>
        <div className={s.stubs}>
          {current.tickets.map((t, i) => (
            <div key={t.code} className={s.stub} style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
              <div className={s.stubL}><span>N.º</span><b>{current.tickets.length - i}</b></div>
              <div className={s.stubR}>
                <div className={s.code}>{t.code}</div>
                <div className={s.meta}>
                  {[fmtDate(t.issuedAt, true), METHOD[t.method] || t.method, current.stores.length > 1 ? t.store?.name : ""]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
              </div>
            </div>
          ))}
        </div>
        <p className={s.fine}>Cada compra o registro en la tienda te da tickets. Si ganas, te avisamos por SMS.</p>
      </main>
    );
  }

  /* ---------- 3 · lista ---------- */
  const activeList = data.sweepstakes.filter((x) => x.status === "in progress");
  const past = data.sweepstakes.filter((x) => x.status !== "in progress");
  const [hero, ...restActive] = activeList;
  const open = (x: MySweep) => {
    setCurrent(x);
    setStep("detail");
  };
  const name = data.customer.firstName || "";

  return (
    <main className={`${s.app} ${s.pad}`}>
      <header className={s.head}>
        <div className={s.avatar}>{initials(name || "S T")}</div>
        <div className={s.headText}>
          <small>{name ? "Hola de nuevo" : data.customer.phoneMasked}</small>
          <h1>{name || "Mis sorteos"}</h1>
        </div>
        <button className={s.iconBtn} aria-label="Cerrar sesión" onClick={logout}>
          <span className={s.icon}>{I.logout}</span>
        </button>
      </header>

      <div className={s.stats}>
        <div className={s.statInk}><b>{data.totals.tickets}</b><span>tickets</span></div>
        <div className={s.statCard}><b className={s.pink}>{data.totals.active}</b><span>sorteos activos</span></div>
        <div className={s.statCard}><b>{data.totals.stores}</b><span>tiendas</span></div>
      </div>

      {data.sweepstakes.length === 0 && (
        <div className={s.empty}>
          <span className={s.emblem}><span className={s.icon}>{I.gift}</span></span>
          <h2>Aún no tienes tickets</h2>
          <p>Regístrate en el sorteo de tu tienda y tus tickets van a aparecer aquí.</p>
        </div>
      )}

      {hero && (
        <>
          <div className={s.section}>PARTICIPANDO AHORA</div>
          <button className={s.heroCard} onClick={() => open(hero)}>
            <i className={s.shine} aria-hidden="true" />
            <div className={s.heroRow}>
              <span className={s.chipGlass}>
                <span className={s.icon}>{I.bag}</span>
                {hero.stores.map((x) => x.name).join(" · ") || "Sweepstouch"}
              </span>
              {daysLeft(hero.endDate) && <span className={s.chipWhite}>Quedan {daysLeft(hero.endDate)} días</span>}
            </div>
            <div className={s.heroMain}>
              <div>
                <small>{hero.prizes.length ? "Gran premio" : "Sorteo"}</small>
                <strong>{hero.prizes[0]?.name || hero.name}</strong>
              </div>
              <PrizeArt sweep={hero} size="lg" />
            </div>
            <div className={s.heroFoot}>
              <div>
                <small>TUS TICKETS</small>
                <p><b>{hero.tickets.length}</b> en este sorteo</p>
              </div>
              <span className={s.inkBtn}>Ver tickets<span className={s.icon}>{I.next}</span></span>
            </div>
          </button>
        </>
      )}

      {restActive.map((x) => (
        <button key={x.id} className={s.row} onClick={() => open(x)}>
          <PrizeArt sweep={x} size="sm" />
          <div className={s.rowText}>
            <strong>{x.prizes[0]?.name || x.name}</strong>
            <span>{x.stores.map((st) => st.name).join(" · ")}</span>
            <div className={s.chips}>
              <em className={s.chipPink}>{x.tickets.length} {x.tickets.length === 1 ? "ticket" : "tickets"}</em>
              {x.endDate && <em className={s.chipGrey}>Cierra {fmtDate(x.endDate)}</em>}
            </div>
          </div>
          <span className={`${s.icon} ${s.chev}`}>{I.next}</span>
        </button>
      ))}

      {past.length > 0 && <div className={s.section}>SORTEOS PASADOS</div>}
      {past.map((x) =>
        x.won ? (
          <button key={x.id} className={s.wonRow} onClick={() => open(x)}>
            <span className={s.wonIcon}><span className={s.icon}>{I.trophy}</span></span>
            <div className={s.rowText}>
              <strong>¡Ganaste! {x.prizes[0]?.name || x.name}</strong>
              <span>{x.stores[0]?.name} · {x.tickets.length} {x.tickets.length === 1 ? "ticket" : "tickets"}</span>
            </div>
          </button>
        ) : (
          <button key={x.id} className={s.row} onClick={() => open(x)}>
            <span className={s.pastIcon}><span className={s.icon}>{I.gift}</span></span>
            <div className={s.rowText}>
              <strong>{x.prizes[0]?.name || x.name}</strong>
              <span className={s.muted}>
                {x.stores[0]?.name} · {x.tickets.length} {x.tickets.length === 1 ? "ticket" : "tickets"}
                {x.endDate ? ` · cerró ${fmtDate(x.endDate)}` : ""}
              </span>
            </div>
            <em className={s.chipGrey}>Cerrado</em>
          </button>
        )
      )}

      <p className={s.fine}>Cada compra o registro en la tienda te da tickets.<br />Si ganas, te avisamos por SMS.</p>
    </main>
  );
}
