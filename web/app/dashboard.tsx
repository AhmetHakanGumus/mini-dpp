"use client";

// Tarayıcıda çalışan kısım: giriş, CSV yükleme, karbon tablosu ve animasyonlar.
import { useEffect, useState, type FormEvent } from "react";
import {
  fetchBatchCarbon,
  fetchProducts,
  importCsv,
  login,
  UnauthorizedError,
  type BatchCarbon,
  type ImportResult,
  type ProductSummary,
  type SavedRowStatus,
  type Session,
} from "@/lib/api";
import Aurora from "@/components/reactbits/Aurora";
import CountUp from "@/components/reactbits/CountUp";
import ShinyText from "@/components/reactbits/ShinyText";
import SpotlightCard from "@/components/reactbits/SpotlightCard";

const statusLabels: Record<SavedRowStatus, string> = {
  Created: "Oluşturuldu",
  Updated: "Güncellendi",
  Unchanged: "Değişiklik yok",
};

const SESSION_KEY = "mini-dpp-session";

/** Oturum sekme kapanana kadar sessionStorage'da tutulur; süresi dolmuşsa yok sayılır. */
function loadSession(): Session | null {
  try {
    const session = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? "null") as Session | null;
    return session && session.expiresAt > Date.now() ? session : null;
  } catch {
    return null;
  }
}

export function Dashboard({
  initialProducts,
  initialError,
}: {
  initialProducts: ProductSummary[]; // sunucuda (SSR) çekilen ürünler
  initialError: string | null;
}) {
  // sessionStorage sunucuda yok; oturum sayfa tarayıcıda açıldıktan sonra okunur.
  const [session, setSession] = useState<Session | null>(null);
  const [products, setProducts] = useState<ProductSummary[]>(initialProducts);
  const [error, setError] = useState<string | null>(initialError);
  const isAuthorized = session?.role === "yetkili";

  function saveSession(next: Session | null) {
    if (next) sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
    else sessionStorage.removeItem(SESSION_KEY);
    setSession(next);
  }

  /** API 401 dönerse token geçersizdir: oturumu kapatıp mesaj gösteririz. */
  function handleError(e: unknown) {
    if (e instanceof UnauthorizedError) saveSession(null);
    setError((e as Error).message);
  }

  useEffect(() => {
    setSession(loadSession());
  }, []);

  const batchTotal = products.reduce((sum, p) => sum + p.batchCount, 0);

  return (
    <>
      <div className="aurora-bg" aria-hidden="true">
        <Aurora colorStops={["#0f766e", "#34d399", "#0e7490"]} amplitude={0.9} blend={0.6} speed={0.6} />
      </div>

      <main>
        <header className="hero">
          <div>
            <p className="eyebrow">Dijital Ürün Pasaportu · JSON-LD · QR</p>
            <h1>
              <ShinyText text="Mini DPP" color="#d1fae5" shineColor="#ffffff" speed={3} delay={1.5} />
            </h1>
            <p className="lead">
              Denim ürünlerinin pasaportu: tüketici QR ile temel bilgileri görür, yetkili kullanıcı karbon verisine
              erişir ve CSV ile veri yükler.
            </p>
          </div>
          <LoginPanel session={session} onLogin={saveSession} onLogout={() => saveSession(null)} />
        </header>

        <div className="stats">
          <Stat label="Kayıtlı ürün" value={products.length} />
          <Stat label="Toplam batch" value={batchTotal} />
          <Stat label="Görünüm" text={isAuthorized ? "Yetkili" : "Tüketici"} />
        </div>

        {error && (
          <p className="alert" role="alert">
            {error}
            <button type="button" className="link-button" onClick={() => setError(null)}>
              Kapat
            </button>
          </p>
        )}

        {isAuthorized ? (
          <ImportSection
            session={session}
            onImported={async () => setProducts(await fetchProducts())}
            onError={handleError}
          />
        ) : (
          <section className="panel muted-panel">
            <h2>CSV içe aktar</h2>
            <p className="muted">
              Veri yüklemek ve karbon değerlerini görmek için <strong>yetkili</strong> rolüyle giriş yap.
            </p>
          </section>
        )}

        <section>
          <h2 className="section-title">Ürünler</h2>
          {products.length === 0 ? (
            <p className="muted">Henüz ürün yok.</p>
          ) : (
            <ul className="products">
              {products.map((product) => (
                <ProductCard
                  key={product.gtin}
                  product={product}
                  session={isAuthorized ? session : null}
                  onError={handleError}
                />
              ))}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}

function Stat({ label, value, text }: { label: string; value?: number; text?: string }) {
  return (
    <SpotlightCard className="stat" spotlightColor="#34d399" intensity={0.25}>
      <span className="stat-value">{value !== undefined ? <CountUp to={value} duration={1.2} /> : text}</span>
      <span className="stat-label">{label}</span>
    </SpotlightCard>
  );
}

function LoginPanel({
  session,
  onLogin,
  onLogout,
}: {
  session: Session | null;
  onLogin: (session: Session) => void;
  onLogout: () => void;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (session) {
    return (
      <div className="login-card">
        <p className="muted">Giriş yapıldı</p>
        <p className="who">
          {session.username} <span className={`badge badge-${session.role}`}>{session.role}</span>
        </p>
        <button type="button" className="secondary" onClick={onLogout}>
          Çıkış yap
        </button>
      </div>
    );
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onLogin(await login(username, password));
      setPassword("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="login-card" onSubmit={handleSubmit}>
      <p className="muted">Giriş</p>
      <input
        aria-label="Kullanıcı adı"
        placeholder="Kullanıcı adı"
        autoComplete="username"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
      />
      <input
        aria-label="Şifre"
        placeholder="Şifre"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <button type="submit" disabled={!username || !password || busy}>
        {busy ? "Giriş yapılıyor…" : "Giriş yap"}
      </button>
      {error && <p className="form-error">{error}</p>}
    </form>
  );
}

function ImportSection({
  session,
  onImported,
  onError,
}: {
  session: Session;
  onImported: () => Promise<void>;
  onError: (e: unknown) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!file) return;

    setBusy(true);
    setResult(null);
    try {
      setResult(await importCsv(file, session));
      await onImported();
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel">
      <h2>CSV içe aktar</h2>
      <form className="upload" onSubmit={handleSubmit}>
        <input
          type="file"
          accept=".csv,text/csv"
          aria-label="CSV dosyası"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
        <button type="submit" disabled={!file || busy}>
          {busy ? "Yükleniyor…" : "Yükle"}
        </button>
      </form>
      {result && <ImportReport result={result} />}
    </section>
  );
}

function ImportReport({ result }: { result: ImportResult }) {
  return (
    <div aria-live="polite">
      <p>
        Toplam {result.totalRows} satır: <strong>{result.saved.length} kaydedildi</strong>,{" "}
        <strong className={result.rejected.length > 0 ? "danger" : undefined}>
          {result.rejected.length} hatalı
        </strong>
        .
      </p>

      {result.rejected.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Satır</th>
              <th>GTIN</th>
              <th>Hata nedeni</th>
            </tr>
          </thead>
          <tbody>
            {result.rejected.map((row) => (
              <tr key={row.row}>
                <td>{row.row}</td>
                <td>{row.gtin ?? "—"}</td>
                <td>
                  {row.errors.map((error) => (
                    <div key={error.field + error.message}>{error.message}</div>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {result.saved.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Satır</th>
              <th>GTIN</th>
              <th>Model</th>
              <th>Batch</th>
              <th>Durum</th>
            </tr>
          </thead>
          <tbody>
            {result.saved.map((row) => (
              <tr key={row.row}>
                <td>{row.row}</td>
                <td>{row.gtin}</td>
                <td>{row.modelName}</td>
                <td>{row.batchNo}</td>
                <td>{statusLabels[row.status]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function ProductCard({
  product,
  session,
  onError,
}: {
  product: ProductSummary;
  session: Session | null; // yalnızca yetkili oturumda dolu gelir
  onError: (e: unknown) => void;
}) {
  const [carbon, setCarbon] = useState<BatchCarbon[] | null>(null);
  const [loading, setLoading] = useState(false);

  // Çıkış yapılınca açık karbon tablosu kapansın.
  useEffect(() => {
    if (!session) setCarbon(null);
  }, [session]);

  async function toggleCarbon() {
    if (carbon) {
      setCarbon(null);
      return;
    }
    if (!session) return;
    setLoading(true);
    try {
      setCarbon(await fetchBatchCarbon(product.gtin, session));
    } catch (e) {
      onError(e);
    } finally {
      setLoading(false);
    }
  }

  return (
    <li>
      <SpotlightCard className="product" spotlightColor="#34d399" intensity={0.2}>
        <div className="product-head">
          <img src={product.qrUrl} alt={`${product.modelName} QR kodu`} width={88} height={88} />
          <div>
            <strong className="product-name">{product.modelName}</strong>
            <div className="muted mono">{product.gtin}</div>
            <div className="muted">{product.batchCount} batch</div>
          </div>
        </div>

        <div className="links">
          <a href={product.passportUrl}>Pasaport</a>
          <a href={product.jsonLdUrl}>JSON-LD</a>
          <a href={product.qrUrl} download={`${product.gtin}.png`}>
            QR indir
          </a>
          {session && (
            <button type="button" className="link-button" onClick={toggleCarbon} disabled={loading}>
              {loading ? "Yükleniyor…" : carbon ? "Karbonu gizle" : "Karbon verisi"}
            </button>
          )}
        </div>

        {carbon && (
          <table className="carbon">
            <thead>
              <tr>
                <th>Batch</th>
                <th>Üretim yeri</th>
                <th>kg CO₂e</th>
              </tr>
            </thead>
            <tbody>
              {carbon.map((batch) => (
                <tr key={batch.batchNo}>
                  <td>{batch.batchNo}</td>
                  <td>{batch.productionPlace}</td>
                  <td>{batch.carbonKgCo2e}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </SpotlightCard>
    </li>
  );
}
