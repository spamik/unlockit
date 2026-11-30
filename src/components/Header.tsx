export default function Header() {
  return (
    <header className="header">
      <div className="header__brand">
        <span className="header__logo" aria-hidden="true">🔓</span>
        <span className="header__title">Odemkni&nbsp;to</span>
      </div>
      <p className="header__tagline">
        Datum narození nebo rodné číslo jako heslo k PDF je k ničemu. Tady je důkaz.
      </p>
    </header>
  );
}
