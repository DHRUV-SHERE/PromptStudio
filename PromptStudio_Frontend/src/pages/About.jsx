import { Link } from "react-router-dom";
import { useAuth } from "../context/authContext";

const AUDIENCES = [
  {
    who: "Writers and marketers",
    what: "who want consistent copy from ChatGPT or Claude without rewriting the same instructions every time.",
  },
  {
    who: "Designers and illustrators",
    what: "who need image prompts in the vocabulary Midjourney, DALL·E or Stable Diffusion respond to.",
  },
  {
    who: "Developers",
    what: "who want code requests that spell out inputs, edge cases and tests up front.",
  },
  {
    who: "Teachers and students",
    what: "who use AI for lesson plans, explanations and practice material.",
  },
];

const INTERNALS = [
  {
    title: "Several AI providers, with automatic fallback",
    body: "Prompts are written by models running on Groq, Google Gemini and OpenAI. If one provider is slow or unavailable, the request moves to the next one, so you get a result instead of an error.",
  },
  {
    title: "Tailored to the tool you choose",
    body: "Each target tool has its own guidance. Image models get descriptive phrases and parameters such as aspect ratio. Chat models get a role, a clear task, constraints and an output format. Refining a prompt keeps those conventions.",
  },
  {
    title: "Your library is private",
    body: "Prompts you generate are stored against your account and only shown to you when you are signed in. You can favorite, search and delete them at any time.",
  },
];

const About = () => {
  const { isAuthenticated } = useAuth();

  return (
    <div className="container py-14 sm:py-20">
      <article className="max-w-2xl">
        <header>
          <h1 className="text-3xl sm:text-4xl">About PromptStudio</h1>
          <p className="mt-5 text-lg text-muted-foreground">
            PromptStudio turns a rough idea into a clear, structured prompt for the AI tool you use. You describe what
            you want in a sentence, choose a few options, and get a prompt you can paste straight in.
          </p>
        </header>

        <section className="mt-14" aria-labelledby="why-title">
          <h2 id="why-title" className="text-xl sm:text-2xl">
            Why it exists
          </h2>
          <div className="mt-4 space-y-4 text-base text-foreground/90">
            <p>
              Most disappointing AI output comes from a vague request. The model has to guess the audience, the tone,
              the format and the length, and it usually guesses differently from you.
            </p>
            <p>
              Good prompts tend to follow the same pattern: who the model should act as, what it should produce, for
              whom, and in what shape. PromptStudio asks for those details through simple options, then writes the
              prompt for you, so you spend your time on the idea rather than on wording instructions.
            </p>
          </div>
        </section>

        <section className="mt-14" aria-labelledby="who-title">
          <h2 id="who-title" className="text-xl sm:text-2xl">
            Who it's for
          </h2>
          <ul className="mt-4 space-y-3">
            {AUDIENCES.map((a) => (
              <li key={a.who} className="border-l-2 border-border pl-4">
                <span className="font-medium text-foreground">{a.who}</span>{" "}
                <span className="text-muted-foreground">{a.what}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-14" aria-labelledby="how-title">
          <h2 id="how-title" className="text-xl sm:text-2xl">
            How it works under the hood
          </h2>
          <dl className="mt-6 divide-y divide-border border-y border-border">
            {INTERNALS.map((item) => (
              <div key={item.title} className="py-5">
                <dt className="font-medium text-foreground">{item.title}</dt>
                <dd className="mt-1.5 text-muted-foreground">{item.body}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mt-14" aria-labelledby="scope-title">
          <h2 id="scope-title" className="text-xl sm:text-2xl">
            What it doesn't do
          </h2>
          <p className="mt-4 text-base text-foreground/90">
            PromptStudio writes prompts; it does not run them in other tools for you. You copy the result into
            ChatGPT, Claude, Gemini, Midjourney or wherever you work, so you keep full control of your accounts and
            output.
          </p>
        </section>

        <section className="mt-14 panel p-6" aria-labelledby="next-title">
          <h2 id="next-title" className="text-lg">
            {isAuthenticated ? "Ready for your next prompt?" : "Try it on your own idea"}
          </h2>
          <p className="mt-1.5 text-muted-foreground">
            Questions or feedback?{" "}
            <Link to="/contact" className="link">
              Send us a message
            </Link>
            .
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link to={isAuthenticated ? "/generator" : "/signup"} className="btn btn-primary">
              {isAuthenticated ? "Start writing a prompt" : "Create free account"}
            </Link>
            {!isAuthenticated && (
              <Link to="/login" className="btn btn-secondary">
                Log in
              </Link>
            )}
          </div>
        </section>
      </article>
    </div>
  );
};

export default About;
