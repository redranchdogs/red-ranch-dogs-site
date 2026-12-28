import { doodleGenerationFaqs } from "./data/publicFaqs.js";
import "./breedEducation.css";

export default function BreedEducation({ coats, ...components }) {
  return coats ? <CoatTraitsPage {...components} /> : <DoodleGenerationsPage {...components} />;
}

const coatColorTraits = [
  {
    name: "Red Abstract",
    image: "/images/coat-traits/red-abstract-doodle.jpg",
    alt: "Red abstract doodle puppy with white markings",
    copy: "A red coat with small white accents."
  },
  {
    name: "Chocolate",
    image: "/images/coat-traits/chocolate-doodle.jpg",
    alt: "Chocolate doodle puppy",
    copy: "A brown coat with brown pigment."
  },
  {
    name: "Red Chocolate",
    image: "/images/coat-traits/red-chocolate-doodle.jpg",
    alt: "Red chocolate doodle puppy with copper red coat and chocolate pigment",
    copy: "Warm red coat with brown nose and eye-rim pigment."
  },
  {
    name: "Red Parti",
    image: "/images/coat-traits/parti-doodle.jpg",
    alt: "Red and white parti doodle puppy",
    copy: "Mostly white, with distinct red patches."
  },
  {
    name: "Tricolor",
    image: "/images/coat-traits/tricolor-bernedoodle.jpg",
    alt: "Tricolor Bernedoodle puppy",
    copy: "Dark coat, tan points, and white markings."
  },
  {
    name: "Tricolor Merle",
    image: "/images/coat-traits/tricolor-merle-bernedoodle.jpg",
    alt: "Tricolor merle Bernedoodle puppy",
    copy: "Mottled dark patches with tan and white markings."
  }
];

const coatTextureTraits = [
  {
    name: "Curly Coat",
    image: "/images/coat-traits/curly-coat-doodle.jpg",
    alt: "Curly coat doodle puppy",
    copy: "Tight, springy curls."
  },
  {
    name: "Wavy Coat",
    image: "/images/coat-traits/wavy-coat-doodle.jpg",
    alt: "Wavy coat doodle puppy",
    copy: "Loose waves with a soft, tousled look."
  },
  {
    name: "Straight Teddy Coat",
    image: "/images/coat-traits/straight-teddy-doodle.jpg",
    alt: "Straight teddy coat doodle puppy",
    copy: "A flatter coat with little visible curl."
  }
];

const coatMarkings = [
  { name: "Angel Kiss", image: "/images/coat-traits/angel-kiss-marking.jpg", alt: "Small white spot on a puppy's forehead", copy: "A small white forehead spot." },
  { name: "Blaze", image: "/images/coat-traits/blaze-marking.jpg", alt: "White stripe running down a puppy's face", copy: "A white stripe down the face." },
  { name: "Boots", image: "/images/coat-traits/boots-marking.jpg", alt: "White fur on a puppy's feet", copy: "White fur on the feet or lower legs." },
  { name: "Tuxedo", image: "/images/coat-traits/tuxedo-marking.jpg", alt: "White marking across a puppy's chest", copy: "A larger white chest marking." }
];

const doodleGenerationCards = [
  {
    label: "F1",
    title: "First generation",
    formula: "Retriever or companion breed + Poodle",
    copy: "An F1 doodle has one purebred non-Poodle parent and one Poodle parent. These puppies can have wonderful personalities, but coats may vary more from puppy to puppy.",
    signals: ["Most genetic variety", "More coat variation", "Often a classic doodle starting point"]
  },
  {
    label: "F1B",
    title: "Backcross generation",
    formula: "F1 doodle + Poodle",
    copy: "F1B pairings add more Poodle influence and are often chosen when a family is prioritizing lower shedding. They can also trend curlier depending on the parents.",
    signals: ["Often lower-shedding", "More Poodle influence", "Can be curlier"]
  },
  {
    label: "F1BB",
    title: "Second backcross",
    formula: "F1B doodle + Poodle",
    copy: "F1BB pairings add even more Poodle influence. They may be helpful for some coat goals, but generation alone still does not guarantee a perfect allergy or shedding outcome.",
    signals: ["Strong Poodle influence", "Often very low-shed focused", "May feel less retriever-like"]
  },
  {
    label: "Multigen",
    title: "Planned beyond early generations",
    formula: "Doodle + Doodle, selected over time",
    copy: "Multigen pairings let a breeder select from known traits over multiple generations, which can support more intentional coat, size, temperament, and health planning.",
    signals: ["Our primary Goldendoodle focus", "Selected traits over time", "More intentional program consistency"]
  }
];

const doodleGenerationQuestions = [
  "What are the parent dogs' coat traits and shedding genetics?",
  "What size range has this pairing produced or been planned for?",
  "Which temperament, health, structure, and family traits are being preserved?",
  "How consistent have related litters or program lines been over time?"
];

const doodleGenerationAnswerCards = [
  {
    title: "What families usually ask",
    copy: "Families often ask whether F1B is automatically the best doodle generation. The better question is what the specific parent dogs and pairing are likely to produce."
  },
  {
    title: "What the label can tell you",
    copy: "F1, F1B, F1BB, and multigen labels describe ancestry. They do not guarantee adult size, shedding level, allergy response, coat texture, or temperament."
  },
  {
    title: "What matters at Red Ranch",
    copy: "Our Goldendoodle program primarily leans multigen so we can keep selecting for desirable coat traits, health traits, size, temperament, and family consistency over time."
  }
];

function CoatTraitCard({ trait, kind = "color" }) {
  return (
    <article className={`coat-guide-card coat-guide-card--${kind}`}>
      <img src={trait.image} alt={trait.alt} loading="lazy" />
      <div>
        <h3>{trait.name}</h3>
        <p>{trait.copy}</p>
      </div>
    </article>
  );
}

function DoodleGenerationsPage({ Link, PageHero, SectionHeader, CTASection }) {
  return (
    <>
      <PageHero
        title="Doodle Generations Explained"
        copy="F1, F1B, F1BB, and multigen labels can be helpful, but they are only one part of choosing the right puppy. The pairing, parent dogs, coat genetics, temperament, health, and long-term program choices matter too."
      />
      <section className="content-section doodle-generation-answer-section">
        <article className="doodle-generation-answer-panel">
          <div className="doodle-generation-answer-copy">
            <h2>Generation labels help, but they are not the whole decision.</h2>
            <p>For Red Ranch Dogs, F1, F1B, F1BB, and multigen labels are a starting point. The more useful family-fit question is how the exact pairing is planned: parent dogs, coat genetics, health traits, size, temperament, and what the program has selected for over time.</p>
          </div>
          <div className="doodle-generation-answer-grid">
            {doodleGenerationAnswerCards.map(({ title, copy }) => (
              <article key={title}>
                <h3>{title}</h3>
                <p>{copy}</p>
              </article>
            ))}
          </div>
        </article>
      </section>
      <section className="content-section doodle-generation-hero">
        <article className="doodle-generation-principle">
          <h2>Generation is a starting clue, not a guarantee.</h2>
          <p>Families sometimes hear that one generation is always better than another. In real life, a good breeder looks deeper. A generation label tells you the type of pairing, but it does not promise a specific coat, allergy result, temperament, or adult size.</p>
          <p>Red Ranch Dogs primarily works with multigenerational Goldendoodles because multigen planning lets us keep back dogs with desirable coat traits, desirable health traits, steady family temperaments, and size ranges that fit our program.</p>
          <div className="doodle-generation-actions">
            <Link href="/puppies/goldendoodle-puppies" className="button primary">Goldendoodle Puppies</Link>
            <Link href="/puppies/coat-traits" className="button secondary">Coat Traits</Link>
          </div>
        </article>
        <article className="doodle-generation-map" aria-label="Doodle generation planning path">
          {doodleGenerationCards.map((generation, index) => (
            <div className={`generation-map-step ${generation.label === "Multigen" ? "featured" : ""}`} key={generation.label}>
              <span className="generation-map-number">{index + 1}</span>
              <div>
                <strong>{generation.label}</strong>
                <p>{generation.title}</p>
              </div>
            </div>
          ))}
        </article>
      </section>
      <section className="content-section doodle-generation-grid-section">
        <SectionHeader
          title="What the generation labels mean"
          copy="These definitions are intentionally simple. The label matters, but parent selection and trait testing are what make the label useful."
        />
        <div className="doodle-generation-grid">
          {doodleGenerationCards.map((generation) => (
            <article className={`doodle-generation-card ${generation.label === "Multigen" ? "featured" : ""}`} key={generation.label}>
              <div className="generation-card-topline">
                <span>{generation.label}</span>
                <p>{generation.title}</p>
              </div>
              <h3>{generation.formula}</h3>
              <p>{generation.copy}</p>
              <ul>
                {generation.signals.map((signal) => <li key={signal}>{signal}</li>)}
              </ul>
            </article>
          ))}
        </div>
      </section>
      <section className="content-section doodle-generation-ranch-section">
        <article className="doodle-generation-ranch-card">
          <div className="doodle-generation-ranch-copy">
            <h2>Red Ranch selection happens over time.</h2>
            <p>Multigen breeding gives us room to make more intentional decisions instead of chasing a label. We can evaluate the dogs in front of us, keep back the traits we want to preserve, and continue refining for family life.</p>
            <p>That does not mean every multigen puppy is identical. It means the pairing is planned with more information: parent dogs, coat genetics, health traits, structure, size, temperament, and what previous generations have shown us.</p>
          </div>
          <div className="doodle-generation-question-panel">
            <h3>Better questions than &ldquo;what generation?&rdquo;</h3>
            <ul className="check-list">
              {doodleGenerationQuestions.map((question) => <li key={question}>{question}</li>)}
            </ul>
          </div>
        </article>
      </section>
      <section className="content-section doodle-generation-faq">
        <div className="section-heading">
          <h2>What this means when choosing a puppy</h2>
        </div>
        <div className="doodle-generation-faq-grid">
          {doodleGenerationFaqs.map(({ question, answer }) => (
            <article key={question}>
              <h3>{question}</h3>
              <p>{answer}</p>
            </article>
          ))}
        </div>
      </section>
      <CTASection
        title="Want help choosing the right fit?"
        copy="Tell us what matters most: size, coat, temperament, timing, and family rhythm. We will help point you toward the right Red Ranch path."
        primaryHref="/apply"
        primaryLabel="Apply for a Puppy"
        secondaryHref="/puppies/current-litters"
        secondaryLabel="View Current Litters"
      />
    </>
  );
}

function CoatTraitsPage({ Link, PageHero }) {
  return (
    <>
      <PageHero
        className="coat-guide-hero"
        title="Coat traits, at a glance"
        copy="See the colors, textures, and white markings families ask us about most."
      />
      <div className="coat-guide">
        <p className="coat-guide-image-note">These are illustrative images, not photos of Red Ranch puppies or currently available puppies.</p>
        <section className="coat-guide-section" aria-labelledby="coat-texture-title">
          <div className="coat-guide-heading">
            <h2 id="coat-texture-title">Coat texture</h2>
            <p>Look at the shape of the hair. Texture alone does not tell you how much a dog will shed.</p>
          </div>
          <div className="coat-guide-textures">
            {coatTextureTraits.map((trait) => <CoatTraitCard trait={trait} kind="texture" key={trait.name} />)}
          </div>
          <details className="coat-guide-genetics">
            <summary>What about low-shedding genetics?</summary>
            <p>Shedding is separate from curl. A “TT” shedding result can point toward lighter shedding, but furnishings and other genes matter too. No coat is guaranteed non-shedding or hypoallergenic.</p>
          </details>
        </section>
        <section className="coat-guide-section" aria-labelledby="coat-color-title">
          <div className="coat-guide-heading">
            <h2 id="coat-color-title">Color & pattern</h2>
            <p>Color names describe a look; a photo alone cannot confirm a dog’s genetics.</p>
          </div>
          <div className="coat-guide-colors">
            {coatColorTraits.map((trait) => <CoatTraitCard trait={trait} key={trait.name} />)}
          </div>
        </section>
        <section className="coat-guide-section" aria-labelledby="coat-marking-title">
          <div className="coat-guide-heading">
            <h2 id="coat-marking-title">White markings</h2>
            <p>These names tell you where the white appears.</p>
          </div>
          <div className="coat-guide-markings">
            {coatMarkings.map((trait) => <CoatTraitCard trait={trait} kind="marking" key={trait.name} />)}
          </div>
        </section>
        <div className="coat-guide-next">
          <div>
            <h2>Have a coat preference?</h2>
            <p>Use these examples when telling us what you hope to find. Every puppy’s coat is individual.</p>
            <p className="coat-guide-related">Curious about F1, F1B, or multigen? <Link href="/puppies/doodle-generations" className="inline-link">Read the generations guide</Link>.</p>
          </div>
          <Link href="/puppies/available" className="button primary">Find Your Puppy</Link>
        </div>
      </div>
    </>
  );
}
