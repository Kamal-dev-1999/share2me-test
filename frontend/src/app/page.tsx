"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { signIn, useSession } from "next-auth/react";
import {
  FileText,
  ImageIcon,
  Zap,
  ShieldCheck,
  LockKeyhole,
  Monitor,
  Smartphone,
  Check,
  Copy,
  Inbox,
  MapPin,
  Wrench,
  Plus,
  LoaderCircle,
  Share2,
} from "lucide-react";
import HeroOrbitArt from "@/components/HeroOrbitArt";
import ParticleHeroTitle from "@/components/ParticleHeroTitle";
import { getBackendUrl } from "@/lib/backendUrl";
import styles from "./landing.module.css";

const questions = [
  [
    "Do I need to create an account?",
    "Not for direct P2P sharing. Open Share2Me on both devices and connect with a share code. An account is needed if you want your own permanent receive portal.",
  ],
  [
    "Where do my files go?",
    "In P2P mode, files travel directly between connected devices with end-to-end encryption. They are not stored in the cloud. Receive portals use cloud storage so people can submit files without both devices staying connected.",
  ],
  [
    "Is there a file size limit?",
    "Direct P2P transfers have no app-imposed file size limit. Transfer performance depends on your devices and connection. Portal uploads have separate limits based on the receiver’s plan.",
  ],
  [
    "Do both devices need to stay online?",
    "Yes, for a direct P2P transfer. Keep both browser tabs open until the transfer finishes. Use a receive portal when you need to collect files asynchronously.",
  ],
];

function Brand() {
  return (
    <Link href="/" className={styles.brand} aria-label="Share2Me home">
      <Image src="/logo.png" alt="" width={38} height={38} priority />
      <span>
        Share2Me<span className={styles.brandDot}>.</span>
      </span>
    </Link>
  );
}

export default function Home() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const heroCopyRef = useRef<HTMLDivElement>(null);
  const ctaVisualRef = useRef<HTMLDivElement>(null);
  const [heroOffscreen, setHeroOffscreen] = useState(false);
  const [ctaOffscreen, setCtaOffscreen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  // Bidirectional scroll choreography: items pop, slide, and sharpen from blur on entry,
  // and soften back slightly when scrolled past the viewport edge.
  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof window === "undefined") return;
    const targets = Array.from(root.querySelectorAll<HTMLElement>("[data-reveal]"));
    if (targets.length === 0) return;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches || typeof IntersectionObserver === "undefined") {
      for (const el of targets) el.dataset.revealState = "visible";
      return;
    }

    const viewportH = window.innerHeight || 800;
    for (const el of targets) {
      const rect = el.getBoundingClientRect();
      if (el.dataset.reveal === "hero") {
        el.dataset.revealState = rect.bottom <= 72 ? "above" : "visible";
      } else if (rect.top >= viewportH * 0.94) {
        el.dataset.revealState = "below";
      } else if (rect.bottom <= 68) {
        el.dataset.revealState = "above";
      } else {
        el.dataset.revealState = "visible";
      }
    }

    root.classList.add(styles.scrollMotionReady);

    const observer = new IntersectionObserver(
      (entries) => {
        const vh = window.innerHeight || 800;
        for (const entry of entries) {
          const el = entry.target as HTMLElement;
          if (entry.isIntersecting) {
            el.dataset.revealState = "visible";
          } else if (entry.boundingClientRect.bottom <= 72) {
            el.dataset.revealState = "above";
          } else if (el.dataset.reveal !== "hero" && entry.boundingClientRect.top >= vh * 0.85) {
            el.dataset.revealState = "below";
          }
        }
      },
      { rootMargin: "-44px 0px -6% 0px", threshold: [0, 0.02] },
    );

    for (const el of targets) observer.observe(el);
    return () => {
      observer.disconnect();
      root.classList.remove(styles.scrollMotionReady);
    };
  }, []);

  // Switch top nav to transparent glass once the user starts scrolling.
  useEffect(() => {
    const onScroll = () => {
      const next = window.scrollY > 8;
      setIsScrolled((prev) => (prev === next ? prev : next));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Pause decorative floating CSS keyframes while scrolled well outside the viewport
  // so mobile/laptop GPUs stay completely idle when reading other sections.
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.target === heroRef.current) {
            setHeroOffscreen(!entry.isIntersecting);
          } else if (entry.target === ctaVisualRef.current) {
            setCtaOffscreen(!entry.isIntersecting);
          }
        }
      },
      { rootMargin: "200px 0px" },
    );
    if (heroRef.current) observer.observe(heroRef.current);
    if (ctaVisualRef.current) observer.observe(ctaVisualRef.current);
    return () => observer.disconnect();
  }, []);

  async function openPortal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = code.trim().toUpperCase();
    setError("");
    if (!value) {
      setError("Enter a share code to connect to a device or portal.");
      return;
    }
    if (/^\d{6}$/.test(value)) {
      router.push(`/p2p?mode=receive&code=${value}`);
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(
        `${getBackendUrl()}/g2p/requests/vendor/${encodeURIComponent(value)}`,
        { signal: AbortSignal.timeout(10000) },
      );
      if (response.ok) router.push(`/g2p/${encodeURIComponent(value)}`);
      else if (response.status === 404)
        setError(
          "That portal wasn’t found. Check the share code and try again.",
        );
      else
        setError(
          "We couldn’t verify this portal right now. Please try again shortly.",
        );
    } catch {
      setError("Unable to connect. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div id="home-root" ref={rootRef} className={styles.page}>
      <a href="#main-content" className={styles.skipLink}>
        Skip to content
      </a>
      <header
        className={`${styles.header} ${isScrolled ? styles.headerScrolled : ""}`}
      >
        <Brand />
        <nav className={styles.navigation} aria-label="Explore Share2Me">
          <a href="#how-it-works">How it works</a>
          <Link href="/tools">Tools</Link>
          <Link href="/pricing">Pricing</Link>
        </nav>
        <div className={styles.account}>
          {session ? (
            <Link href="/g2p" className={styles.smallButton}>
              My dashboard
            </Link>
          ) : (
            <>
              <button
                disabled={status === "loading"}
                onClick={() => signIn("google", { callbackUrl: "/g2p" })}
                className={styles.login}
              >
                Log in
              </button>
              <Link href="/p2p" className={styles.smallButton}>
                Start sharing
              </Link>
            </>
          )}
        </div>
      </header>

      <main id="main-content">
        <section ref={heroRef} className={styles.hero} aria-labelledby="hero-title">
          <div ref={heroCopyRef} className={styles.heroCopy} data-reveal="hero">
            <span className={styles.eyebrow}>
              <span className={styles.miniIcon}>
                <Zap size={14} fill="currentColor" />
              </span>{" "}
              LESS FRICTION. MORE CONNECTION.
            </span>
            <ParticleHeroTitle offscreen={heroOffscreen} />
            <p className={styles.heroDescription}>
              From your screen to theirs. Send files, photos, and text directly
              between devices. Private by design. Effortless by nature.
            </p>
            <div className={styles.heroActions}>
              <Link className={styles.primaryButton} href="/p2p?mode=send">
                <Zap size={18} /> Send a file
              </Link>
            </div>
            <div
              id="receive"
              className={styles.receiveBar}
              role="region"
              aria-labelledby="receive-title"
            >
              <div className={styles.receiveIntro}>
                <span className={styles.receiveIcon}>
                  <Inbox size={19} />
                </span>
                <div>
                  <h2 id="receive-title">Got a share code?</h2>
                  <p>Your next file is one connection away.</p>
                </div>
              </div>
              <form className={styles.codeForm} onSubmit={openPortal}>
                <label htmlFor="share-code" className={styles.srOnly}>
                  Share code
                </label>
                <input
                  id="share-code"
                  value={code}
                  onChange={(event) => {
                    setCode(event.target.value);
                    setError("");
                  }}
                  placeholder="Enter your share code"
                  maxLength={8}
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={!!error}
                  aria-describedby={error ? "code-error" : undefined}
                />
                <button type="submit" disabled={busy}>
                  {busy ? (
                    <>
                      <LoaderCircle size={17} className={styles.spinner} />{" "}
                      Connecting
                    </>
                  ) : (
                    "Connect"
                  )}
                </button>
              </form>
              {error && (
                <p id="code-error" role="alert" className={styles.formError}>
                  {error}
                </p>
              )}
            </div>
            <p className={styles.microcopy}>
              <Check size={15} /> No sign-up <span /> No installation <span />{" "}
              Free P2P sharing
            </p>
          </div>
          <HeroOrbitArt
            heroRef={heroRef}
            copyRef={heroCopyRef}
            offscreen={heroOffscreen}
          />
        </section>

        <div className={styles.trustStrip}>
          <span data-reveal="pop" style={{ "--reveal-delay": "0ms" } as CSSProperties}>
            <ShieldCheck /> End-to-end encrypted P2P
          </span>
          <span data-reveal="pop" style={{ "--reveal-delay": "70ms" } as CSSProperties}>
            <Copy /> Original quality, always
          </span>
          <span data-reveal="pop" style={{ "--reveal-delay": "140ms" } as CSSProperties}>
            <Monitor /> Works in your browser
          </span>
          <span data-reveal="pop" style={{ "--reveal-delay": "210ms" } as CSSProperties}>
            <Zap /> No P2P file size cap
          </span>
        </div>

        <section id="how-it-works" className={styles.howSection}>
          <div className={styles.sectionHeading} data-reveal="up">
            <div>
              <p className={styles.eyebrow}>A SHORTER WAY FROM A TO B</p>
              <h2>
                Three steps.
                <br />
                And it’s theirs.
              </h2>
            </div>
            <p>
              No email attachments. No tangled cables.
              <br />
              Just two devices and a browser.
            </p>
          </div>
          <div className={styles.steps}>
            <article className={styles.step} data-reveal="pop" style={{ "--reveal-delay": "0ms" } as CSSProperties}>
              <div className={`${styles.stepVisual} ${styles.pickVisual}`}>
                <div className={styles.demoFile}>
                  <span>
                    <FileImageIcon />
                  </span>
                  <div>
                    <strong>Something worth sharing</strong>
                    <small>Photos, documents, videos & more</small>
                  </div>
                  <Check size={17} />
                </div>
                <div className={styles.demoFileBack} />
              </div>
              <span className={styles.stepLabel}>PICK IT</span>
              <h3>A file. A photo. A thought.</h3>
              <p>
                Choose what to send, or paste a little text. Your original files
                stay just as they are.
              </p>
            </article>
            <article className={styles.step} data-reveal="pop" style={{ "--reveal-delay": "110ms" } as CSSProperties}>
              <div className={`${styles.stepVisual} ${styles.codeVisual}`}>
                <span className={styles.demoLabel}>
                  YOUR SHARE CODE · EXAMPLE
                </span>
                <div className={styles.demoCode}>4 8 2 9 1 6</div>
                <span className={styles.demoHint}>
                  <LockKeyhole size={12} /> A simple code to connect
                </span>
              </div>
              <span className={styles.stepLabel}>CONNECT</span>
              <h3>Six digits. Two devices.</h3>
              <p>
                Share your code with the receiver. They enter it on their device
                to join the transfer.
              </p>
            </article>
            <article className={styles.step} data-reveal="pop" style={{ "--reveal-delay": "220ms" } as CSSProperties}>
              <div className={`${styles.stepVisual} ${styles.deviceVisual}`}>
                <div className={styles.device}>
                  <Monitor size={38} />
                  <small>You</small>
                </div>
                <div className={styles.connection}>
                  <span />
                  <span />
                  <ShieldCheck size={23} />
                  <span />
                  <span />
                </div>
                <div className={styles.device}>
                  <Smartphone size={35} />
                  <small>Them</small>
                </div>
              </div>
              <span className={styles.stepLabel}>SHARE</span>
              <h3>Straight to the other side.</h3>
              <p>
                Files travel between your devices, encrypted. Keep both tabs
                open until you’re done.
              </p>
            </article>
          </div>
        </section>

        <section className={styles.moreSection} aria-labelledby="more-title">
          <div className={styles.sectionHeading} data-reveal="up">
            <div>
              <p className={styles.eyebrow}>THERE’S MORE IN YOUR TOOLKIT</p>
              <h2 id="more-title">
                Make room for
                <br />a smoother day.
              </h2>
            </div>
            <p>
              For the one-off send.
              <br />
              And everything that comes after.
            </p>
          </div>
          <div className={styles.featureGrid}>
            <article className={styles.portalCard} data-reveal="left">
              <span className={styles.featureIcon}>
                <Inbox size={26} />
              </span>
              <div>
                <span className={styles.stepLabel}>
                  YOUR OWN RECEIVE PORTAL
                </span>
                <h3>
                  One link.
                  <br />
                  An open door.
                </h3>
                <p>
                  Collect assignments, client documents, or print orders in one
                  place. Give people your share code and let the files come to
                  you.
                </p>
                <Link className={styles.primaryButton} href="/g2p">
                  Create your portal
                </Link>
              </div>
              <div className={styles.portalPreview} aria-hidden="true">
                <div className={styles.previewTop}>
                  <span className={styles.previewAvatar}>
                    <Inbox size={21} />
                  </span>
                  <div>
                    <strong>Your personal inbox</strong>
                    <small>Portal preview</small>
                  </div>
                  <LockKeyhole size={17} />
                </div>
                {[
                  "Design files.zip",
                  "Final assignment.pdf",
                  "Ready to print.docx",
                ].map((file, i) => (
                  <div
                    className={styles.previewRow}
                    key={file}
                    data-reveal="up"
                    style={{ "--reveal-delay": `${140 + i * 80}ms` } as CSSProperties}
                  >
                    <FileText
                      size={21}
                      style={{ color: ["#8354c6", "#dd737c", "#5287c9"][i] }}
                    />
                    <span>{file}</span>
                    <Check size={15} />
                  </div>
                ))}
              </div>
            </article>
            <div className={styles.sideFeatures}>
              <article
                className={styles.toolsCard}
                data-reveal="right"
                style={{ "--reveal-delay": "80ms" } as CSSProperties}
              >
                <span className={styles.featureIcon}>
                  <Wrench size={24} />
                </span>
                <h3>
                  Good files.
                  <br />
                  Finishing touches.
                </h3>
                <p>
                  Sign a PDF, edit a document, or remove an image background.
                  Find your next shortcut.
                </p>
                <Link href="/tools" className={styles.textLink}>
                  Explore the tools
                </Link>
              </article>
              <article
                className={styles.shopCard}
                data-reveal="right"
                style={{ "--reveal-delay": "180ms" } as CSSProperties}
              >
                <MapPin size={29} />
                <div>
                  <h3>From screen to paper.</h3>
                  <p>
                    Find a print shop near you and send your files straight to
                    its portal.
                  </p>
                  <Link href="/g2p/nearby" className={styles.textLink}>
                    Find nearby shops
                  </Link>
                </div>
              </article>
            </div>
          </div>
        </section>

        <section className={styles.faqSection} aria-labelledby="faq-title">
          <div data-reveal="left">
            <p className={styles.eyebrow}>A FEW THINGS TO KNOW</p>
            <h2 id="faq-title">Glad you asked.</h2>
            <p>
              Small answers before
              <br />
              your next big send.
            </p>
          </div>
          <div className={styles.questions}>
            {questions.map(([question, answer], idx) => (
              <details
                key={question}
                data-reveal="up"
                style={{ "--reveal-delay": `${idx * 75}ms` } as CSSProperties}
              >
                <summary>
                  {question}
                  <Plus size={20} />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section
          className={styles.finalCta}
          aria-labelledby="final-cta-title"
          data-reveal="pop"
        >
          <div
            className={styles.ctaCopy}
            data-reveal="left"
            style={{ "--reveal-delay": "70ms" } as CSSProperties}
          >
            <span className={styles.eyebrow}>LESS WAITING. MORE SHARING.</span>
            <h2 id="final-cta-title">Send something good.</h2>
            <p>Your next connection is just a code away.</p>
            <Link href="/p2p?mode=send" className={styles.primaryButton}>
              <Zap size={18} /> Let&apos;s share
            </Link>
            <span className={styles.ctaPrivacy}>
              <ShieldCheck size={15} /> Private by design. Ready in seconds.
            </span>
          </div>
          <div
            ref={ctaVisualRef}
            className={`${styles.ctaVisual} ${ctaOffscreen ? styles.pausedAnimation : ""}`}
            data-reveal="right"
            style={{ "--reveal-delay": "150ms" } as CSSProperties}
            aria-hidden="true"
          >
            <div className={styles.ctaOrb} />
            <div className={styles.ctaOrbit} />
            <div className={styles.ctaCenter}>
              <Share2 size={31} strokeWidth={1.7} />
            </div>
            <div className={`${styles.ctaFileCard} ${styles.ctaFileCardPdf}`}>
              <FileText size={22} />
              <span>project.pdf</span>
              <strong>2.4 MB</strong>
            </div>
            <div className={`${styles.ctaFileCard} ${styles.ctaFileCardPhoto}`}>
              <ImageIcon size={22} />
              <span>photo.png</span>
              <Check size={16} />
            </div>
            <div className={styles.ctaBadge}>
              <LockKeyhole size={13} /> End-to-end encrypted
            </div>
          </div>
        </section>
      </main>
      <footer className={styles.footer} data-reveal="up">
        <Brand />
        <p>A little less friction between people.</p>
        <nav aria-label="Footer">
          <Link href="/about">About</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </nav>
        <span>© {new Date().getFullYear()} Share2Me</span>
      </footer>
    </div>
  );
}

function FileImageIcon() {
  return <ImageIcon size={23} />;
}
