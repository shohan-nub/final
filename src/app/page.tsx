import { cacheLife, cacheTag } from "next/cache";
import { getPublicContent } from "@/lib/backend/catalog";
import Link from "next/link";
import { pageMetadata, siteName } from "./site-metadata";
import { JsonLd, faqEntity, siteEntities } from "./entity-structured-data";
import { homeQuestions } from "./home-faq-data";
import SeoGeoShowcase from "./components/SeoGeoShowcase";
import ProjectShowcase from "./components/ProjectShowcase";
import { WorkflowCards } from "./components/WorkflowCard";
import { WorkflowMotion } from "./components/WorkflowMotion";
import FinalContact from "./components/FinalContact";
import HomeFaq from "./components/HomeFaq";
import HomeFooter from "./components/HomeFooter";
import { MagneticButton } from "./components/motion-brew/magnetic-button";
import { FlipWords } from "./components/motion-brew/flip-words";
import { BackspaceText } from "./components/motion-brew/backspace-text";
import HeroVoicePrompt from "./components/HeroVoicePrompt";
import { HeroBookingButton, HomeSiteNav } from "./components/HomeHeroControls";
import { ConsultationPhrases, OverviewVideo, ProjectShowreel, AiBackgroundVideo, ServiceDevelopmentBackgroundVideo } from "./components/HomeMedia";
import MapMotion from "./components/MapMotion";
import MapParticles from "./components/MapParticles";
import AnimatedText from "./components/AnimatedText";
import HomepageMotion from "./components/HomepageMotion";
import VisualAssetsProvider from "./components/VisualAssets";
import consultationStyles from "./components/ConsultationVisual.module.css";
import serviceStyles from "./components/ServiceOverview.module.css";

const mapRoutes = [
  { name: "New York", x: 294, y: 153, path: "M 751 211 Q 520 14 294 153" },
  { name: "London", x: 500, y: 115, path: "M 751 211 Q 626 42 500 115" },
  { name: "Dubai", x: 654, y: 203, path: "M 751 211 Q 701 157 654 203" },
  { name: "Singapore", x: 788, y: 289, path: "M 751 211 Q 801 237 788 289" },
  { name: "Tokyo", x: 888, y: 171, path: "M 751 211 Q 825 107 888 171" },
  { name: "Sydney", x: 920, y: 409, path: "M 751 211 Q 819 380 920 409" },
] as const;

function GlobalMap() {
  return <div className="hero-map" data-hero-enter="map" role="img" aria-label="An illustrated world map showing connections from Bangladesh to cities around the world">
    {/* Natural Earth 1:110m land polygons, public domain; equirectangular projection.
        MapParticles samples this same cached geometry so the interactive dots keep
        the existing continent silhouettes and spacing. */}
    <MapParticles />
    <svg id="hero-world-map" viewBox="0 0 1000 500" aria-hidden="true">
      <defs>
        <filter id="route-glow" x="-20%" y="-35%" width="140%" height="170%" colorInterpolationFilters="sRGB">
          <feGaussianBlur stdDeviation="3.2" result="route-blur" />
          <feMerge><feMergeNode in="route-blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <filter id="node-glow" x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="5" /></filter>
        {/* Soft halo behind each city dot: a static gradient fill, no filter or blur. */}
        <radialGradient id="map-halo">
          <stop offset="0" stopColor="currentColor" stopOpacity=".42" />
          <stop offset=".45" stopColor="currentColor" stopOpacity=".16" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g className="map-routes">{mapRoutes.map((route, index) => {
        const delay = `${index * .62}s`;
        return <g key={route.name}>
        <path d={route.path} className="map-route" pathLength="1" style={{ animationDelay: delay }} />
        {/* A round-capped zero-length dash travelling the route: a 5px dot that moves
            by repainting only, where animateMotion changed a transform every frame
            and re-layerized the whole page. Same path, duration and constant speed. */}
        <path d={route.path} className="map-particle" pathLength="1" style={{ animationDuration: `${4.5 + index * .55}s`, animationDelay: `${index * .62 + .45}s` }} />
        <circle className="map-halo" cx={route.x} cy={route.y} r="15" fill="url(#map-halo)" style={{ animationDelay: `${index * .62 + .45}s` }} />
        <circle className="map-node-glow" cx={route.x} cy={route.y} r="6" filter="url(#node-glow)" style={{ animationDelay: `${index * .62 + .45}s` }} />
        <circle className="map-node" cx={route.x} cy={route.y} r="3.5" style={{ animationDelay: `${index * .62 + .45}s` }} />
      </g>; })}</g>
      <circle className="map-halo map-halo-origin" cx="751" cy="211" r="26" fill="url(#map-halo)" />
      <circle className="map-origin-halo" cx="751" cy="211" r="13" />
      <circle className="map-origin" cx="751" cy="211" r="5" />
    </svg>
    <MapMotion />
  </div>;
}

// Runs before the page content is parsed:
// 1. The workflow track gets the height of its stacked (animated) layout from the
//    first paint, so stacking later does not change the page height above any
//    deep-linked or restored scroll position. Released if the stack fails, or if
//    the page script never mounts it.
// 2. Opening the page at a #section jumps there directly instead of smooth-scrolling
//    through the pinned workflow cards (whose snapping would catch the scroll).
//    Smooth scrolling returns with the first interaction, so in-page links keep it.
const stackReserve = "@media(prefers-reduced-motion:no-preference){.workflow-track:not([data-stack-ready]):not([data-stack-failed]){height:235svh;overflow:clip}}" +
  "@media(prefers-reduced-motion:no-preference) and ((width < 700px) or (height < 540px)){.workflow-track:not([data-stack-ready]):not([data-stack-failed]){height:220svh}}";
const homeBootstrap = `(()=>{const add=c=>{const s=document.createElement("style");s.textContent=c;document.head.append(s);return s};
const r=add(${JSON.stringify(stackReserve)});addEventListener("load",()=>setTimeout(()=>{if(!document.querySelector(".workflow-track[data-stack-mounted]"))r.remove()},4000));
if(!location.hash)return;const s=add("html{scroll-behavior:auto!important}"),t=["pointerdown","keydown","wheel","touchstart"],d=()=>{s.remove();t.forEach(e=>removeEventListener(e,d,true))};t.forEach(e=>addEventListener(e,d,{capture:true,passive:true}))})()`;

const heroMarqueePhrases =["DIGITAL INNOVATION", "CREATIVE TECHNOLOGY", "INTELLIGENT AUTOMATION", "BUILT FOR WHAT'S NEXT", "IDEAS INTO REALITY", "DESIGN MEETS TECHNOLOGY"];

const title = "SparkLab | Web Development & AI Automation Studio";
const description = "SparkLab is a creative technology studio building websites, web applications, mobile apps, custom software, and AI-powered business automation.";

export const metadata = pageMetadata("/", title, description, { absoluteTitle: true });

export default async function Home() {
  "use cache";
  // Static homepage content changes with a deployment; public database metadata
  // uses its own on-demand tags. Signed media URLs stay outside this cache.
  cacheLife({ stale: 300, revalidate: 30, expire: 300 });
  cacheTag("mysql-public-content");
  const content = await getPublicContent();

  return (
    <>
    <script dangerouslySetInnerHTML={{ __html: homeBootstrap }} />
    <JsonLd data={siteEntities} />
    <JsonLd data={faqEntity(homeQuestions)} />
    <HomepageMotion><VisualAssetsProvider initialProjects={content.projects} initialVisuals={content.visuals}><main data-public-site>
      <section className="hero" id="discover" aria-label={`${siteName} digital studio`}>
        <HomeSiteNav />
        <div className="hero-content">
          <h1 data-hero-enter="headline"><span className="hero-line">Ideas Without <span className="hero-accent">Borders.</span></span></h1>
          <p className="hero-description" data-hero-enter="supporting">SparkLab is a creative technology and AI automation studio building websites, apps and AI automation for clients worldwide.</p>
          <div className="hero-actions" data-hero-enter="actions">
            <HeroBookingButton />
            <MagneticButton href="/approach" variant="outline" size="sm" strength={0.18} labelStrength={0.08} className="hero-action hero-action-secondary">Explore Our Approach</MagneticButton>
          </div>
        </div>
        <GlobalMap />
        <HeroVoicePrompt />
      </section>
      <section className={"service-overview section-pad " + serviceStyles.section} data-home-reveal aria-labelledby="service-overview-heading">
        <header className="service-overview-heading">
          <AnimatedText as="h2" id="service-overview-heading" label="We build AI-powered automation, websites, web applications, mobile apps, and custom software that help businesses grow.">We build AI-powered automation,<br className={serviceStyles.lineBreak} /> websites, web applications,<br className={serviceStyles.lineBreak} /> mobile apps, and custom software<br className={serviceStyles.lineBreak} /> that help businesses grow.</AnimatedText>
          <FlipWords before="Built for" words={["Automation", "Websites", "Applications", "Digital Products"]} after="" interval={4000} wordClassName="text-[#FF781E]" className="service-flip" />
        </header>
        <div className="service-overview-grid" data-home-reveal-group>
          <article className="service-overview-card service-overview-dark" data-home-reveal>
            <AiBackgroundVideo />
            <span className="service-overview-number">01</span>
            <div><h3>AI &amp; Intelligent Automation</h3><p>We build AI agents and automated workflows, assistants, and integrations that route inquiries and sync records across tools.</p></div>
          </article>
          <article className="service-overview-card service-overview-orange" data-home-reveal>
            <ServiceDevelopmentBackgroundVideo />
            <span className="service-overview-number">02</span>
            <div><h3>Web, Software &amp; Mobile Development</h3><p>We design and develop websites, custom web applications for business operations, iOS and Android apps, and software tailored to your business.</p></div>
          </article>
          <div className="service-overview-card service-overview-visual" data-home-reveal role="group" aria-label="Service overview video">
            <OverviewVideo />
          </div>
        </div>
      </section>
      <div className="text-marquee hero-video-marquee">
        <span className="sr-only">{heroMarqueePhrases.join(", ")}</span>
        <div className="text-marquee-track" aria-hidden="true">{[0, 1].map((copy) => <div className="text-marquee-sequence" key={copy}>{heroMarqueePhrases.map((phrase) => <span className="marquee-phrase" key={phrase}>{phrase}<i>✳</i></span>)}</div>)}</div>
      </div>
      <section className="consultation-section section-pad" data-home-reveal aria-labelledby="consultation-heading">
        <div className={`consultation-panel ${consultationStyles.panel}`}>
        <div className="consultation-copy">
          <AnimatedText as="h2" id="consultation-heading" label="What Would You Like to Build or Automate?">What Would You Like to Build or Automate?</AnimatedText>
          <p>Bring a product idea or a task your team repeats. <Link href="/contact#project-inquiry" prefetch={false} style={{ textDecoration: "underline" }}>Send a project brief</Link> or book a free consultation to discuss what to build first.</p>
          <BackspaceText before="" words={["Building digital experiences", "Automating business workflows", "Creating intelligent solutions", "Turning ideas into reality"]} pause={2200} wordClassName="text-[var(--theme-deep)]" className="consultation-backspace" />
          <a className="consultation-cta" href="#contact">Book a free consultation <span aria-hidden="true">→</span></a>
        </div>
        <ConsultationPhrases />
        </div>
      </section>
      <WorkflowMotion>
        <h2 className="sr-only">Our Digital Product Development Process</h2>
        <div className="project-statement" aria-hidden="true">
          <span className="project-statement-track">
            <span className="project-statement-phrase">BE VISIBLE. BE DISCOVERED. <em>BE UNSTOPPABLE.</em></span>
            <span className="project-statement-phrase" aria-hidden="true">BE VISIBLE. BE DISCOVERED. <em>BE UNSTOPPABLE.</em></span>
          </span>
        </div>
        <div className="capability-stack">
          <WorkflowCards />
        </div>
        <article className="workflow-showreel capability-card-charcoal" aria-label="SparkLab creative showreel">
          <div className="capability-surface"><ProjectShowreel /></div>
        </article>
      </WorkflowMotion>

      <SeoGeoShowcase />

      <ProjectShowcase />
      <FinalContact />
      <HomeFaq />
    </main></VisualAssetsProvider></HomepageMotion>
    <HomeFooter />
    </>
  );
}
