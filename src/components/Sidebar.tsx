import { SOURCE_URL, BEER_URL } from "../config";

export default function Sidebar() {
  return (
    <aside className="sidebar" aria-label="Odkazy">
      <div className="card sidebar__card">
        <h3 className="sidebar__heading">Projekt</h3>
        <a className="sidebar__link" href={SOURCE_URL} target="_blank" rel="noreferrer">
          <span aria-hidden="true">&lt;/&gt;</span> Zdrojový kód
        </a>
        {BEER_URL ? (
          <a className="sidebar__link" href={BEER_URL} target="_blank" rel="noreferrer">
            <span aria-hidden="true">🍺</span> Kup mi pivo
          </a>
        ) : (
          <span className="sidebar__link sidebar__link--muted" title="Odkaz doplním později">
            <span aria-hidden="true">🍺</span> Kup mi pivo (brzy)
          </span>
        )}
      </div>

      <div className="card sidebar__card sidebar__note">
        <h3 className="sidebar__heading">Soukromí</h3>
        <p>
          Dokument ani uhodnuté heslo nikdy neopustí váš prohlížeč. Žádný server,
          žádné ukládání, žádné nahrávání.
        </p>
      </div>
    </aside>
  );
}
