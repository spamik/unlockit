const ARTICLES = [
  {
    title: "Proč datum narození není heslo",
    body:
      "Heslo jako zabezpečení funguje tehdy, nelze-li ho v rozumně krátké době uhodnout (přičemž za rozumně krátká " +
      "doba v kryptografii znamená mladší než vesmír). K tomu je potřeba, aby možných kombinací hesel bylo mnoho. " +
      "Rok má 365 dní, při nadstandardní délce lidského života 100 let je to 365.000 kombinací hesel, což je pro " +
      "soudobou IT techniku příliš málo. I při přidání rodného čísla se počet kombinací zvedne 10.000x, což je stále " +
      "málo.",
  },
  {
    title: "Ne každý je hacker se superpočítačem",
    body:
      "A o tom to právě je. Hádání hesla běží v prohlížeči, tedy přímo na vašem počítači. Pokud jste se k dokumentu " +
      "dostali, hacknul ho váš konzumní notebook z alzy. Datum narození nebo rodné číslo má navíc ještě tu vlastnost, " +
        "že pokud zhruba tušíme jak vypadá osoba, které dokument patří, dokážeme hodně zúžit množinu možných hesel. " +
        "Tedy patrně s trochou snahy to během chvíle rozluští i váš mobilní telefon. A ani není pravda, že jsem " +
        "zveřejněním téhle aplikace dal do ruky mocný nástroj zločincům. Fakticky vzato tuhle aplikaci napsal Claude " +
        "Code na jeden prompt za asi 5 minut. Odemknout tedy takovýto dokument dnes umí úplně každý, kdo zvládne do " +
        "AI agenta napsat prompt \"Odemkni mi prosím tenhle dokument, heslo je datum narození\"."
  },
  {
    title: "Proč?",
    body:
      "Posílání takto \"zabezpečených\" dokumentů se stalo běžnou praxí mnoha českých institucí, kterým to patrně " +
        "nařídil nějaký auditor nebo interní security oddělení. V praxi někdo musel investovat hodiny času do úpravy " +
        "systému, aby dokumenty zamykal. Běžný uživatel dokument potom prudí s heslem a přemýšlí, jak z něj heslo " +
        "odstranit (protože pokud dokument přikládá k daňovému přiznání, nesmí být zaheslovaný), takže s tím potom " +
        "prudí IT oddělení jak má heslo odstranit. Tímhle vylepšením tedy mnoho lidí ztratí mnoho hodin něčím, " +
        "co je prakticky úplně k hovnu. I kdyby si tuhle stránku tedy přečetl jeden jediný auditor a začal vymýšlet " +
        "bezpečnostní opatření, co dávají smysl, tak to za to stálo."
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
