// Placeholder articles — sem později doplníš texty o projektu.
const ARTICLES = [
  {
    title: "Proč datum narození není heslo",
    body:
      "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.",
  },
  {
    title: "Jak funguje hádání hesla",
    body:
      "Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.",
  },
  {
    title: "Co s tím mohou instituce dělat",
    body:
      "Sed ut perspiciatis unde omnis iste natus error sit voluptatem accusantium doloremque laudantium, totam rem aperiam, eaque ipsa quae ab illo inventore veritatis et quasi architecto beatae vitae dicta sunt explicabo.",
  },
];

export default function Articles() {
  return (
    <section className="articles" aria-label="Články">
      <h2 className="articles__heading">O projektu</h2>
      <div className="articles__grid">
        {ARTICLES.map((a) => (
          <article className="card article" key={a.title}>
            <h3 className="article__title">{a.title}</h3>
            <p className="article__body">{a.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
