import { Check } from "lucide-react";
import { guideArticles, articlePath, articleForPath, guidePath } from "./data/puppyGuide.js";
import "./puppyGuide.css";

const topics = [
  { title: "Choosing Your Puppy", copy: "Breeds, sizes, coats and the questions worth asking.", href: articlePath(guideArticles[0]) },
  { title: "Bringing Puppy Home", copy: "What to prepare before your puppy arrives.", href: articlePath(guideArticles[2]) },
  { title: "Care & Training", copy: "Routines for your first days together.", href: `${articlePath(guideArticles[2])}#care-and-training` }
];
const resources = [
  { label: "Coat traits & colors", href: "/puppies/coat-traits" },
  { label: "Doodle generations", href: "/puppies/doodle-generations" },
  { label: "Frequently asked questions", href: "/process/faq" },
  { label: "Guardian Family Program", href: "/guardian-program" }
];

function GuideCard({ article, Link }) {
  return (
    <Link href={articlePath(article)} className="guide-card" aria-label={article.title}>
      <div className="guide-card-image"><img src={article.image} alt="" loading="lazy" width="640" height="480" /></div>
      <div className="guide-card-copy">
        <h3>{article.title}</h3>
        <p>{article.subtitle}</p>
        <span className="guide-read-time">{article.readTime}</span>
      </div>
    </Link>
  );
}

export default function PuppyGuide({ path, Link }) {
  const article = articleForPath(path);
  return article ? <PuppyGuideArticle article={article} Link={Link} /> : <PuppyGuideHome Link={Link} />;
}

function PuppyGuideHome({ Link }) {
  return (
    <div className="puppy-guide">
      <section className="guide-hero">
        <div className="guide-hero-copy">
          <h1>A good start.<br /><span>A life together.</span></h1>
          <p className="guide-intro">Practical answers for choosing your puppy, preparing your home and settling in together.</p>
          <a className="button primary" href="#start-reading">Explore the guides</a>
        </div>
        <div className="guide-hero-photo">
          <img src="/images/home/red-ranch-dogs-goldendoodle-home-card.jpg" alt="A Goldendoodle puppy from Red Ranch Dogs" width="720" height="800" />
        </div>
      </section>
      <section className="guide-topics" aria-label="Explore puppy guide topics">
        {topics.map(({ title, copy, href }) => (
          <Link href={href} className="guide-topic" key={title}>
            <h2>{title}</h2>
            <p>{copy}</p>
          </Link>
        ))}
      </section>
      <section className="guide-reading" id="start-reading">
        <div className="guide-section-heading"><h2>Puppy guides</h2></div>
        <div className="guide-card-grid">
          {guideArticles.map((article) => <GuideCard key={article.slug} article={article} Link={Link} />)}
        </div>
      </section>
      <section className="guide-more">
        <h2>More resources</h2>
        <div className="guide-more-links">
          {resources.map((link) => <Link key={link.href} href={link.href}>{link.label}</Link>)}
        </div>
      </section>
      <GuideCTA Link={Link} />
    </div>
  );
}

function GuideCTA({ Link }) {
  return (
    <section className="guide-cta" aria-label="Find a puppy">
      <Link href="/puppies/available" className="button primary">Meet Available Puppies</Link>
      <Link href="/puppies/upcoming-litters" className="inline-link">Upcoming Litters</Link>
      <Link href="/contact" className="inline-link">Contact Us</Link>
    </section>
  );
}

function GuideParagraph({ paragraph, Link }) {
  if (typeof paragraph === "string") return <p>{paragraph}</p>;
  return <p>{paragraph.map((part) => {
    if (typeof part === "string") return part;
    if (part.strong) return <strong key={part.strong}>{part.strong}</strong>;
    return <Link key={part.href} href={part.href}>{part.label}</Link>;
  })}</p>;
}

function PuppyGuideArticle({ article, Link }) {
  return (
    <div className="puppy-guide guide-article-page">
      <header className="guide-article-header">
        <nav className="guide-breadcrumb" aria-label="Breadcrumb">
          <Link href="/">Home</Link><span>/</span><Link href={guidePath}>Puppy Guide</Link><span>/</span><span aria-current="page">{article.category}</span>
        </nav>
        <h1>{article.title}</h1>
        <p className="guide-subtitle">{article.subtitle}</p>
        <div className="guide-byline">By Red Ranch Dogs <span>·</span> {article.readTime}</div>
        <p className="guide-intro">{article.intro}</p>
      </header>
      <div className="guide-article-layout">
        <aside className="guide-contents">
          <nav aria-label="Article contents">
            {article.sections.map((section) => <a href={`#${section.id}`} key={section.id}>{section.title}</a>)}
          </nav>
        </aside>
        <article className="guide-article-body">
          <img className="guide-article-photo" src={article.image} alt={article.imageAlt} width="900" height="600" />
          {article.sections.map((section) => (
            <section id={section.id} key={section.id}>
              <h2>{section.title}</h2>
              {section.paragraphs?.map((paragraph, index) => <GuideParagraph key={index} paragraph={paragraph} Link={Link} />)}
              {section.items && (
                <ul className={section.checklist ? "guide-checklist" : "guide-bullet-list"}>
                  {section.items.map((item) => <li key={item}>{section.checklist && <Check aria-hidden="true" size={18} />}<span>{item}</span></li>)}
                </ul>
              )}
              {section.links && (
                <div className="guide-related-links">
                  {section.links.map((link) => <Link key={link.href} href={link.href}>{link.label}</Link>)}
                </div>
              )}
            </section>
          ))}
          {article.takeaway && <div className="guide-takeaway"><p>{article.takeaway}</p></div>}
          <section className="guide-sources">
            <h2>Sources & further reading</h2>
            <ul>
              {article.sources.map((source) => (
                <li key={source.href}>
                  <a href={source.href} target="_blank" rel="noreferrer">{source.label}<span className="sr-only"> (opens in a new tab)</span></a>
                </li>
              ))}
            </ul>
            {article.showHealthNote !== false && <p>General education, not individualized veterinary advice. Ask your veterinarian about your puppy’s health, nutrition and care. Current puppy details and written agreements govern individual estimates and program terms.</p>}
          </section>
        </article>
      </div>
      <section className="guide-reading">
        <div className="guide-section-heading"><h2>Keep reading</h2><Link href={guidePath}>All puppy guides</Link></div>
        <div className="guide-card-grid guide-card-grid-two">
          {guideArticles.filter((item) => item.slug !== article.slug).map((item) => <GuideCard key={item.slug} article={item} Link={Link} />)}
        </div>
      </section>
      <GuideCTA Link={Link} />
    </div>
  );
}
