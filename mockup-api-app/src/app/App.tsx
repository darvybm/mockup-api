import loaderUrl from "@/assets/brand/loader.svg";
import logoOnDarkUrl from "@/assets/brand/logo-dark-bg.svg";
import logoUrl from "@/assets/brand/logo.svg";

const METHODS = [
  { name: "GET", className: "text-method-get" },
  { name: "POST", className: "text-method-post" },
  { name: "PUT", className: "text-method-put" },
  { name: "PATCH", className: "text-method-patch" },
  { name: "DELETE", className: "text-method-delete" },
] as const;

/** Temporary page: checks that brand assets, fonts and theme tokens load in both color schemes. */
export function App() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-8 px-6 py-16">
      <header className="flex items-center justify-between">
        <img src={logoUrl} alt="MockupAPI" className="h-8 w-auto dark:hidden" />
        <img src={logoOnDarkUrl} alt="MockupAPI" className="hidden h-8 w-auto dark:block" />
        <img src={loaderUrl} alt="" className="size-10" />
      </header>

      <section className="rounded-xl border border-line bg-surface p-6 shadow-card">
        <h1 className="text-2xl font-semibold tracking-tight">Base del frontend lista</h1>
        <p className="mt-2 text-fg-muted">
          Marca, tipografía y colores cargados. Esta página se reemplaza en el siguiente bloque.
        </p>

        <ul className="mt-6 flex flex-wrap gap-2 font-mono text-xs font-medium">
          {METHODS.map((method) => (
            <li key={method.name} className={`rounded-sm bg-chip px-2 py-1 ${method.className}`}>
              {method.name}
            </li>
          ))}
        </ul>

        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-brand-fg transition-colors hover:bg-brand-hover"
          >
            Entrar a la consola
          </button>
          <code className="rounded-md bg-subtle px-3 py-2 text-sm text-fg-muted">
            GET /m/k3x9q2/books
          </code>
        </div>
      </section>
    </main>
  );
}
