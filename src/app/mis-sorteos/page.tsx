"use client";

// st.sweepstouch.com/mis-sorteos — el cliente pone su número, recibe un OTP y ve todos sus
// sorteos (tiendas, tickets, si ganó). Mismo sistema de diseño que el Tablero del CEO
// (ceo-web/src/ui/design/theme.css): marco de teléfono en escritorio, barra superior, pestañas.
import { useEffect, useMemo, useRef, useState } from "react";
import Cookies from "js-cookie";
import { OtpService } from "@/services/otp.service";
import { loginParticipant } from "@/services/sweeptake.service";
import { getMySweeps, type MySweep, type MyTicket, type MySweepsResponse } from "@/services/mySweeps.service";
import s from "./page.module.css";

const otp = new OtpService();
const TOKEN = "sweepstakes_token";
const THEME = "ms_theme";
const IMG = "/mis-sorteos";

type Step = "boot" | "phone" | "code" | "app";
type Tab = "home" | "tickets" | "past";

const METHOD: Record<string, string> = {
  tablet: "En caja",
  qr: "Código QR",
  pinpad: "En caja",
  web: "En la web",
  referral: "Invitaste a un amigo",
  promotor: "Con promotor",
  cashier: "Con la cajera",
  welcome: "Bienvenida",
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
const fmtDay = (v: string | null) => (v ? new Date(v).toLocaleDateString("es-US", { day: "numeric", month: "short" }) : "");
const daysLeft = (end: string | null) => {
  if (!end) return null;
  const d = Math.ceil((new Date(end).getTime() - Date.now()) / 86400000);
  return d > 0 ? d : null;
};
const leftLabel = (end: string | null) => {
  const d = daysLeft(end);
  return d ? (d === 1 ? "Último día" : `Quedan ${d} días`) : "";
};
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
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

/* Miniatura del sorteo: su arte si lo tiene; si no (muchos no lo tienen), una de la casa
   según de qué va el premio. Primero manda el nombre del premio, después el del sorteo. */
const THEMES: [RegExp, string][] = [
  [/\btv\b|televis|pantalla/i, "tv"],
  [/\bcar\b|carro|\bauto\b|vehic/i, "car"],
  [/cash|gift ?card|dinero|efectivo|\$/i, "cash"],
  [/christmas|navid|xmas|holiday|a[ñn]o nuevo|new year|reyes/i, "holiday"],
  [/shopping|spree|grocer|compra|mercado|despensa/i, "cart"],
];
const themeOf = (x: MySweep) => {
  for (const text of [x.prizes.map((p) => p.name).join(" "), x.name]) {
    const hit = THEMES.find(([re]) => re.test(text));
    if (hit) return `${IMG}/${hit[1]}.webp`;
  }
  return `${IMG}/gift.webp`;
};
/** "Christmas Raffle | Ctown Supermarket 809" → "Christmas Raffle": la tienda ya sale aparte. */
const sweepName = (x: MySweep) => x.name.split("|")[0].trim();
const titleOf = (x: MySweep) => x.prizes[0]?.name || sweepName(x);
const storesOf = (x: MySweep) => x.stores.map((st) => st.name).join(" · ") || "Sweepstouch";

/* ---------- iconos (inline, sin emoji) ---------- */
const I = {
  gift: <><path d="M20 12v9H4v-9" /><path d="M2 7h20v5H2z" /><path d="M12 21V7" /><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z" /><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z" /></>,
  phone: <><rect x="6" y="2" width="12" height="20" rx="3" /><path d="M11 18h2" /></>,
  sms: <><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /><path d="M8.5 12h.01M12 12h.01M15.5 12h.01" /></>,
  back: <path d="m15 6-6 6 6 6" />,
  next: <path d="m9 6 6 6-6 6" />,
  arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
  logout: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5" /><path d="M21 12H9" /></>,
  trophy: <><path d="M8 21h8" /><path d="M12 17v4" /><path d="M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M17 5h3v2a3 3 0 0 1-3 3" /><path d="M7 5H4v2a3 3 0 0 0 3 3" /></>,
  store: <><path d="M4 9v11h16V9" /><path d="M2.5 9 4.5 4h15l2 5a3 3 0 0 1-5.7 0 3 3 0 0 1-5.6 0 3 3 0 0 1-5.7 0z" /><path d="M9.5 20v-6h5v6" /></>,
  ticket: <><path d="M3 9V6a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v3a3 3 0 0 0 0 6v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-3a3 3 0 0 0 0-6z" /><path d="M14 5v2M14 11v2M14 17v2" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  moon: <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  shield: <><path d="M12 3 4.5 6v6c0 4.6 3.2 7.8 7.5 9 4.3-1.2 7.5-4.4 7.5-9V6z" /><path d="m9 12 2 2 4-4" /></>,
};
function Icon({ name, size = 22 }: { name: keyof typeof I; size?: number }) {
  return (
    <svg className={s.ic} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {I[name]}
    </svg>
  );
}

function Thumb({ sweep, className }: { sweep: MySweep; className: string }) {
  const fallback = themeOf(sweep);
  return (
    <span className={className}>
      <img
        src={sweep.prizes[0]?.image || sweep.image || fallback}
        alt=""
        loading="lazy"
        onError={(e) => {
          if (!e.currentTarget.src.endsWith(fallback)) e.currentTarget.src = fallback;
        }}
      />
      {sweep.won && (
        <i className={s.wonBadge}>
          <Icon name="trophy" size={13} />
        </i>
      )}
    </span>
  );
}

function StatusChip({ sweep }: { sweep: MySweep }) {
  if (sweep.won) return <em className={`${s.chip} ${s.chipBrand}`}>Ganaste</em>;
  if (sweep.status !== "in progress") return <em className={s.chip}>Cerrado</em>;
  return <em className={`${s.chip} ${s.chipBrand}`}>{leftLabel(sweep.endDate) || "En curso"}</em>;
}

function SweepRow({ sweep, i, onOpen }: { sweep: MySweep; i: number; onOpen: (x: MySweep) => void }) {
  return (
    <button
      className={`${s.card} ${s.row} ${s.tappable} ${s.enter} ${sweep.won ? s.rowWon : ""}`}
      style={{ ["--i" as string]: i }}
      onClick={() => onOpen(sweep)}
    >
      <Thumb sweep={sweep} className={s.thumb} />
      <span className={s.rowText}>
        <strong className={s.ellipsis}>{sweep.won ? `¡Ganaste! ${titleOf(sweep)}` : titleOf(sweep)}</strong>
        <span className={s.ellipsis}>{storesOf(sweep)}</span>
        <span className={s.rowMeta}>
          <b>{plural(sweep.tickets.length, "ticket", "tickets")}</b>
          <StatusChip sweep={sweep} />
        </span>
      </span>
      <span className={s.chev}><Icon name="next" size={20} /></span>
    </button>
  );
}

function Stub({ ticket, n, sub, i }: { ticket: MyTicket; n: number; sub: string; i: number }) {
  return (
    <div className={`${s.stub} ${s.enter}`} style={{ ["--i" as string]: i }}>
      <div className={s.stubL}><span>N.º</span><b>{n}</b></div>
      <div className={s.stubR}>
        <div className={`${s.code} ${s.ellipsis}`}>{ticket.code}</div>
        <div className={`${s.meta} ${s.ellipsis}`}>{sub}</div>
      </div>
    </div>
  );
}

export default function MisSorteosPage() {
  const [step, setStep] = useState<Step>("boot");
  const [tab, setTab] = useState<Tab>("home");
  const [dark, setDark] = useState(false);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [data, setData] = useState<MySweepsResponse | null>(null);
  const [current, setCurrent] = useState<MySweep | null>(null);
  const [query, setQuery] = useState("");
  const codeRef = useRef<HTMLInputElement>(null);

  const digits = phone.replace(/\D/g, "");

  // Sesión guardada (7 días, mismo token que /win): entra directo.
  useEffect(() => {
    setDark(localStorage.getItem(THEME) === "dark");
    const t = Cookies.get(TOKEN);
    if (!t) return setStep("phone");
    getMySweeps(t)
      .then((r) => {
        setData(r);
        setStep("app");
      })
      .catch(() => {
        Cookies.remove(TOKEN);
        setStep("phone");
      });
  }, []);

  useEffect(() => {
    if (seconds <= 0) return;
    const id = setTimeout(() => setSeconds((v) => v - 1), 1000);
    return () => clearTimeout(id);
  }, [seconds]);

  useEffect(() => {
    if (step === "code") codeRef.current?.focus();
  }, [step]);

  // El botón "atrás" del teléfono cierra el detalle en vez de sacar al cliente de la página.
  useEffect(() => {
    const onPop = () => setCurrent(null);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const open = (x: MySweep) => {
    window.history.pushState({ ms: 1 }, "");
    setCurrent(x);
  };
  const close = () => window.history.back();

  const toggleTheme = () =>
    setDark((d) => {
      localStorage.setItem(THEME, d ? "light" : "dark");
      return !d;
    });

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
      setTab("home");
      setStep("app");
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
    setCurrent(null);
    setPhone("");
    setStep("phone");
  }

  const tickets = useMemo(
    () =>
      (data?.sweepstakes || [])
        .flatMap((sw) => sw.tickets.map((t) => ({ t, sw })))
        .sort((a, b) => new Date(b.t.issuedAt || 0).getTime() - new Date(a.t.issuedAt || 0).getTime()),
    [data]
  );

  const themeBtn = (
    <button className={s.roundBtn} onClick={toggleTheme} aria-label={dark ? "Tema claro" : "Tema oscuro"} title={dark ? "Tema claro" : "Tema oscuro"}>
      <span key={String(dark)} className={s.spin}><Icon name={dark ? "sun" : "moon"} size={20} /></span>
    </button>
  );
  const logo = (h: number) => (
    <img src={`${IMG}/${dark ? "logo-white" : "logo-pink"}.webp`} alt="Sweepstouch" style={{ height: h, width: "auto" }} />
  );

  let screen: React.ReactNode = null;

  if (step === "boot") {
    screen = (
      <div className={s.center}><div className={s.spinner} aria-label="Cargando" /></div>
    );
  } else if (step === "phone" || step === "code") {
    /* ---------- acceso (mismo armado que el login del CEO) ---------- */
    screen = (
      <div className={`${s.lg} ${s.scroll}`}>
        <div className={s.lgInner}>
          <div className={s.lgTop}>
            {logo(26)}
            {themeBtn}
          </div>

          {step === "phone" ? (
            <>
              <div className={s.lgCover}>
                <img src={`${IMG}/cover.webp`} alt="" />
              </div>
              <h1 className={s.lgTitle}>Mis sorteos</h1>
              <p className={s.lgSub}>Tus tickets y tus sorteos, en todas tus tiendas.</p>
              <form
                className={s.lgCard}
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  sendCode();
                }}
              >
                <div className={s.lgCardTitle}>Entra con tu número</div>
                <label className={s.lgLabel} htmlFor="ms-phone">Celular</label>
                <div className={s.lgField}>
                  <Icon name="phone" size={21} />
                  <b>+1</b>
                  <input
                    id="ms-phone"
                    inputMode="tel"
                    autoComplete="tel-national"
                    placeholder="(201) 555-0148"
                    value={fmtPhone(phone)}
                    disabled={busy}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
                <p className={s.lgHelp}>El mismo con el que te registraste en la tienda.</p>
                {error && <p className={s.error} role="alert">{error}</p>}
                <button className={s.lgGo} disabled={busy || digits.length !== 10}>
                  Enviarme el código
                  {busy ? <span className={s.btnSpinner} aria-label="Enviando" /> : <Icon name="arrow" size={21} />}
                </button>
              </form>
              <div className={s.lgFoot}>
                <Icon name="shield" size={16} />
                <span>Te llega un código por SMS. Pueden aplicar tarifas de mensajes y datos.</span>
              </div>
            </>
          ) : (
            <>
              <div className={s.lgHero}>
                <div className={s.lgHalo} />
                <div className={s.lgEmblem}><Icon name="sms" size={38} /></div>
              </div>
              <h1 className={s.lgTitle}>Revisa tus mensajes</h1>
              <p className={s.lgSub}>
                Código de 6 dígitos enviado al <b>+1 {fmtPhone(digits)}</b>
              </p>
              <div className={s.lgCard}>
                <label className={s.otp}>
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
                <button className={s.lgGo} disabled={busy || code.length !== 6} onClick={() => verify()}>
                  Ver mis sorteos
                  {busy ? <span className={s.btnSpinner} aria-label="Verificando" /> : <Icon name="arrow" size={21} />}
                </button>
                <p className={s.resend}>
                  {seconds > 0 ? (
                    <>Reenviar en 0:{String(seconds).padStart(2, "0")}</>
                  ) : (
                    <button className={s.btnText} onClick={sendCode} disabled={busy}>Reenviar código</button>
                  )}
                </p>
              </div>
              <button className={`${s.btnText} ${s.selfCenter}`} onClick={() => { setError(""); setStep("phone"); }}>
                Cambiar número
              </button>
            </>
          )}
        </div>
      </div>
    );
  } else if (data) {
    /* ---------- la app ---------- */
    const activeList = data.sweepstakes.filter((x) => x.status === "in progress");
    const past = data.sweepstakes.filter((x) => x.status !== "in progress");
    const wins = data.sweepstakes.filter((x) => x.won).length;
    const [feat, ...restActive] = activeList;
    const name = data.customer.firstName || "";
    const q = query.trim().toLowerCase();
    const shown = q
      ? tickets.filter(({ t, sw }) => `${t.code} ${sw.name} ${t.store?.name || ""}`.toLowerCase().includes(q))
      : tickets;

    const TABS: { id: Tab; label: string; icon: keyof typeof I }[] = [
      { id: "home", label: "Sorteos", icon: "gift" },
      { id: "tickets", label: "Tickets", icon: "ticket" },
      { id: "past", label: "Historial", icon: "clock" },
    ];

    screen = (
      <>
        <header className={s.appbar}>
          {logo(22)}
          <span className={s.grow} />
          {themeBtn}
          <button className={s.roundBtn} onClick={logout} aria-label="Cerrar sesión" title="Cerrar sesión">
            <Icon name="logout" size={20} />
          </button>
        </header>

        <main className={s.scroll} key={tab}>
          {tab === "home" && (
            <div className={s.screen}>
              <div className={s.enter}>
                <div className={s.labelS}>{data.customer.phoneMasked}</div>
                <h1 className={s.headline}>{name ? `Hola, ${name}` : "Mis sorteos"}</h1>
              </div>

              <section className={`${s.hero} ${s.enter}`} style={{ ["--i" as string]: 1 }}>
                <img className={s.heroMark} src={`${IMG}/mark-white.webp`} alt="" />
                <div className={s.heroLabel}>TUS TICKETS</div>
                <div className={s.heroNumber}>{data.totals.tickets.toLocaleString("es-US")}</div>
                <div className={s.heroSub}>en {plural(data.totals.sweepstakes, "sorteo", "sorteos")}</div>
                <div className={s.heroBoxes}>
                  <div><b>{data.totals.active}</b><span>Activos</span></div>
                  <div><b>{data.totals.stores}</b><span>{data.totals.stores === 1 ? "Tienda" : "Tiendas"}</span></div>
                  <div><b>{wins}</b><span>{wins === 1 ? "Ganado" : "Ganados"}</span></div>
                </div>
              </section>

              <div className={`${s.labelS} ${s.section}`}>Participando ahora</div>

              {!feat && (
                <div className={`${s.card} ${s.empty} ${s.enter}`} style={{ ["--i" as string]: 2 }}>
                  <img src={`${IMG}/gift.webp`} alt="" />
                  <strong>{data.sweepstakes.length ? "No tienes sorteos activos" : "Aún no tienes tickets"}</strong>
                  <span>Regístrate en el sorteo de tu tienda y tus tickets van a aparecer aquí.</span>
                </div>
              )}

              {feat && (
                <button className={`${s.card} ${s.feat} ${s.tappable} ${s.enter}`} style={{ ["--i" as string]: 2 }} onClick={() => open(feat)}>
                  <Thumb sweep={feat} className={s.featImg} />
                  <span className={s.featChip}><StatusChip sweep={feat} /></span>
                  <span className={s.featBody}>
                    <strong>{titleOf(feat)}</strong>
                    <span className={s.featStore}><Icon name="store" size={16} /><span className={s.ellipsis}>{storesOf(feat)}</span></span>
                    <span className={s.featFoot}>
                      <span><b>{feat.tickets.length}</b> {feat.tickets.length === 1 ? "ticket tuyo" : "tickets tuyos"}</span>
                      <span className={s.pillBtn}>Ver tickets<Icon name="next" size={16} /></span>
                    </span>
                  </span>
                </button>
              )}

              {restActive.map((x, i) => <SweepRow key={x.id} sweep={x} i={i + 3} onOpen={open} />)}

              <p className={s.foot}>Cada registro o compra en tu tienda te da tickets.</p>
            </div>
          )}

          {tab === "tickets" && (
            <div className={s.screen}>
              <h1 className={`${s.headline} ${s.enter}`}>Tickets</h1>
              <label className={`${s.search} ${s.enter}`}>
                <Icon name="search" size={20} />
                <input placeholder="Buscar por código, sorteo o tienda" value={query} onChange={(e) => setQuery(e.target.value)} />
              </label>
              <div className={`${s.labelS} ${s.section}`}>{plural(shown.length, "ticket", "tickets")}</div>
              {shown.length === 0 && (
                <div className={`${s.card} ${s.empty}`}>
                  <strong>{q ? "Nada con esa búsqueda" : "Aún no tienes tickets"}</strong>
                  <span>{q ? "Prueba con otro código o tienda." : "Regístrate en el sorteo de tu tienda."}</span>
                </div>
              )}
              {shown.map(({ t, sw }, i) => (
                <Stub
                  key={t.code}
                  ticket={t}
                  n={shown.length - i}
                  i={i}
                  sub={[fmtDay(t.issuedAt), titleOf(sw), t.store?.name].filter(Boolean).join(" · ")}
                />
              ))}
            </div>
          )}

          {tab === "past" && (
            <div className={s.screen}>
              <h1 className={`${s.headline} ${s.enter}`}>Historial</h1>
              {past.length === 0 && (
                <div className={`${s.card} ${s.empty} ${s.enter}`}>
                  <img src={`${IMG}/gift.webp`} alt="" />
                  <strong>Todavía no hay sorteos cerrados</strong>
                  <span>Cuando termine un sorteo en el que participas, lo vas a ver aquí.</span>
                </div>
              )}
              {past.map((x, i) => <SweepRow key={x.id} sweep={x} i={i + 1} onOpen={open} />)}
            </div>
          )}
        </main>

        <nav className={s.navbar}>
          {TABS.map((t) => (
            <button key={t.id} aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
              <span className={s.navPill}><Icon name={t.icon} /></span>
              {t.label}
            </button>
          ))}
        </nav>

        {current && (
          <div className={s.pageLayer}>
            <header className={s.appbar}>
              <button className={s.roundBtn} onClick={close} aria-label="Volver"><Icon name="back" /></button>
              <span className={`${s.appTitle} ${s.ellipsis}`}>{sweepName(current)}</span>
            </header>
            <div className={s.scroll}>
              <div className={s.screen}>
                <div className={`${s.banner} ${s.enter}`}>
                  <Thumb sweep={current} className={s.bannerImg} />
                  <span className={s.featChip}><StatusChip sweep={current} /></span>
                </div>

                <div className={s.enter} style={{ ["--i" as string]: 1 }}>
                  <h1 className={s.headline}>{titleOf(current)}</h1>
                  <p className={s.bodyM}>
                    {[
                      current.prizes.length ? sweepName(current) : "",
                      current.endDate
                        ? `${current.status === "in progress" ? "Cierra" : "Cerró"} el ${fmtDate(current.endDate)}`
                        : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>

                {current.won && (
                  <div className={`${s.wonCard} ${s.enter}`} style={{ ["--i" as string]: 2 }}>
                    <Icon name="trophy" size={24} />
                    <span>¡Ganaste este sorteo!</span>
                  </div>
                )}

                <div className={`${s.duo} ${s.enter}`} style={{ ["--i" as string]: 2 }}>
                  <div className={s.card}><b>{current.tickets.length}</b><span>{current.tickets.length === 1 ? "Ticket tuyo" : "Tickets tuyos"}</span></div>
                  <div className={s.card}><b>{current.winnersCount || 1}</b><span>{(current.winnersCount || 1) === 1 ? "Ganador" : "Ganadores"}</span></div>
                </div>

                {current.stores.length > 0 && (
                  <div className={`${s.card} ${s.enter}`} style={{ ["--i" as string]: 3 }}>
                    {current.stores.map((st) => (
                      <div key={st.id} className={s.storeTile}>
                        <span className={s.storeLogo}>{st.image ? <img src={st.image} alt="" /> : initials(st.name)}</span>
                        <span className={s.rowText}>
                          <strong className={s.ellipsis}>{st.name}</strong>
                          {st.address && <span className={s.ellipsis}>{st.address}</span>}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className={`${s.labelS} ${s.section}`}>Tus tickets</div>
                {current.tickets.map((t, i) => (
                  <Stub
                    key={t.code}
                    ticket={t}
                    n={current.tickets.length - i}
                    i={i + 4}
                    sub={[fmtDate(t.issuedAt, true), METHOD[t.method] || t.method, current.stores.length > 1 ? t.store?.name : ""]
                      .filter(Boolean)
                      .join(" · ")}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <div className={s.desk} data-theme={dark ? "dark" : "light"}>
      <div className={s.phone}>{screen}</div>
    </div>
  );
}
