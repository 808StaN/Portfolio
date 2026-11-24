import { useEffect, useEffectEvent, useRef, useState, type FocusEvent } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { moreProjects } from '../data/projects';
import { sectionColors } from '../constants/sectionColors';
import { getScrollViewport } from '../utils/scroll';
import { scrollToY, useLenis } from './LenisScroll';
import SectionBandsBackground from './SectionBandsBackground';
import ProjectTitleStretch from './ProjectTitleStretch';
import GravityLink from './ui/GravityLink';
import './MoreProjects.css';

export const moreProjectsMedia = '(min-width: 1280px) and (min-height: 600px) and (prefers-reduced-motion: no-preference)';

function ProjectCaption({ project, index, active = true }: { project: typeof moreProjects[number]; index: number; active?: boolean }) {
  return (
    <article className="more-projects-caption" data-more-project-index={index} data-active={active} inert={!active} aria-hidden={!active} aria-labelledby={`more-project-name-${project.id}`}>
      <div className="more-projects-card-heading"><h3 id={`more-project-name-${project.id}`}>{project.title}</h3><p>{project.category}</p></div>
      <p className="more-projects-description">{project.description}</p>
      <div className="more-projects-links">
        {project.links.map(link => (
          <GravityLink
            key={link.href}
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${project.title}: ${link.label} (opens in a new tab)`}
            text={link.label}
            variant="project"
            icon="arrow-up-right"
            sizing={{ paddingX: 17, paddingY: 10, fontSize: 12.5 }}
          />
        ))}
      </div>
    </article>
  );
}

export default function MoreProjects() {
  const sectionRef = useRef<HTMLElement>(null);
  const captionFocus = useRef<{ index: number; href?: string } | null>(null);
  const restoreCaptionFocus = useRef<{ index: number; href?: string } | null>(null);
  const [active, setActive] = useState(0);
  const [horizontal, setHorizontal] = useState(() => matchMedia(moreProjectsMedia).matches);
  const [loadImages, setLoadImages] = useState(false);
  const lenis = useLenis();

  const restoreFocus = useEffectEvent(() => {
    const target = restoreCaptionFocus.current;
    if (!target) return false;
    if (horizontal && active !== target.index) {
      visit(target.index, true);
      return true;
    }
    const links = Array.from(sectionRef.current?.querySelectorAll<HTMLAnchorElement>(`.more-projects-caption[data-more-project-index="${target.index}"] a`) ?? []);
    const link = links.find(link => link.getAttribute('href') === target.href) ?? links[0];
    link?.focus({ preventScroll: true });
    if (document.activeElement === link) restoreCaptionFocus.current = null;
    return Boolean(restoreCaptionFocus.current);
  });

  useEffect(() => {
    const section = sectionRef.current!;
    const track = section.querySelector<HTMLElement>('.more-projects-track')!;
    const cards = Array.from(track.querySelectorAll<HTMLElement>('.more-projects-card'));
    const viewport = getScrollViewport() ?? window;
    const media = matchMedia(moreProjectsMedia);
    let frame = 0;
    let focusFrame = 0;
    const focus = () => { focusFrame = restoreFocus() ? requestAnimationFrame(focus) : 0; };
    const update = () => {
      frame = 0;
      const step = cards[1].offsetLeft - cards[0].offsetLeft;
      const position = media.matches ? -(Number(gsap.getProperty(track, 'x')) || 0) / step : 0;
      const nextActive = Math.max(0, Math.min(cards.length - 1, Math.round(position)));
      cards.forEach((card, index) => {
        card.style.setProperty('--project-focus', !media.matches || index === nextActive ? '1' : '0');
      });
      const focusedCaption = document.activeElement?.closest<HTMLElement>('.more-projects-caption');
      if (focusedCaption && Boolean(section.querySelector('.more-projects-details')) !== media.matches && !restoreCaptionFocus.current) {
        restoreCaptionFocus.current = { index: Number(focusedCaption.dataset.moreProjectIndex), href: document.activeElement?.getAttribute('href') ?? undefined };
      } else if (focusedCaption && media.matches && Number(focusedCaption.dataset.moreProjectIndex) !== nextActive && !restoreCaptionFocus.current) {
        restoreCaptionFocus.current = { index: nextActive };
      }
      setHorizontal(media.matches);
      setActive(nextActive);
      if (restoreCaptionFocus.current && !focusFrame) focusFrame = requestAnimationFrame(focus);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    const afterRefresh = () => {
      // ScrollTrigger temporarily reparents pinned sections, which can blur their links.
      if (captionFocus.current && document.activeElement === document.body && !restoreCaptionFocus.current) restoreCaptionFocus.current = { ...captionFocus.current };
      schedule();
    };
    const changeLayout = () => {
      // Other media-query listeners can revert pins and blur the link before this one runs.
      if (captionFocus.current) restoreCaptionFocus.current = { ...captionFocus.current };
      schedule();
    };
    const clearFocus = (event: Event) => {
      if (!(event.target instanceof Element) || !event.target.closest('[data-more-projects] .more-projects-caption a')) {
        captionFocus.current = null;
        restoreCaptionFocus.current = null;
      }
    };
    // Warm every slide before the preceding project arrives, including clipped horizontal cards.
    const previousProject = Array.from(section.closest('.projects-list')?.querySelectorAll<HTMLElement>('[data-project-id]') ?? []).pop();
    const imagePreload = ScrollTrigger.create({
      scroller: viewport,
      trigger: previousProject ?? section,
      start: 'top bottom+=100%',
      once: true,
      onEnter: () => setLoadImages(true),
    });
    const observer = new ResizeObserver(schedule);
    observer.observe(track);
    viewport.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', changeLayout);
    document.addEventListener('pointerdown', clearFocus, true);
    document.addEventListener('focusin', clearFocus);
    ScrollTrigger.addEventListener('matchMedia', afterRefresh);
    ScrollTrigger.addEventListener('refresh', afterRefresh);
    media.addEventListener('change', changeLayout);
    update();
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(focusFrame);
      imagePreload.kill();
      observer.disconnect();
      viewport.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', changeLayout);
      document.removeEventListener('pointerdown', clearFocus, true);
      document.removeEventListener('focusin', clearFocus);
      ScrollTrigger.removeEventListener('matchMedia', afterRefresh);
      ScrollTrigger.removeEventListener('refresh', afterRefresh);
      media.removeEventListener('change', changeLayout);
      cards.forEach(card => card.style.removeProperty('--project-focus'));
    };
  }, []);

  const visit = (index: number, immediate = false) => {
    const section = sectionRef.current!;
    const track = section.querySelector<HTMLElement>('.more-projects-track')!;
    const cards = track.querySelectorAll<HTMLElement>('.more-projects-card');
    const trigger = ScrollTrigger.getById('section-target-about');
    if (!matchMedia(moreProjectsMedia).matches || trigger?.trigger !== section) return;
    const target = Math.max(0, Math.min(cards.length - 1, index));
    scrollToY(trigger.start + cards[target].offsetLeft - cards[0].offsetLeft, lenis, { immediate, duration: 0.65 });
  };

  const revealFocusedCard = (event: FocusEvent<HTMLElement>) => {
    const card = event.target.closest<HTMLElement>('[data-more-project-index]');
    if (card && event.target.matches(':focus-visible')) visit(Number(card.dataset.moreProjectIndex), true);
  };

  return (
    <section ref={sectionRef} id="more-projects" className="section-tilt-section more-projects-section" data-section-tilt data-section-group="projects" data-section-color={sectionColors.moreProjects} data-more-projects aria-label="More projects"
      onFocusCapture={event => {
        const caption = event.target.closest<HTMLElement>('.more-projects-caption');
        captionFocus.current = caption ? { index: Number(caption.dataset.moreProjectIndex), href: event.target.getAttribute('href') ?? undefined } : null;
      }}
      onBlurCapture={event => { if (event.relatedTarget) captionFocus.current = null; }}
    >
      <div className="section-tilt-panel more-projects-panel" style={{ background: sectionColors.moreProjects }}>
        <SectionBandsBackground palette="moreProjects" viewport />
        <div className="section-tilt-container more-projects-inner">
          <header className="section-inner more-projects-header">
            <ProjectTitleStretch title="More projects" projectId="more-projects" />
            <div className="more-projects-controls">
              <span className="more-projects-position" aria-label={`Project ${active + 1} of ${moreProjects.length}`}>{String(active + 1).padStart(2, '0')}<span aria-hidden="true"> / {String(moreProjects.length).padStart(2, '0')}</span></span>
              <button type="button" aria-label="Previous project" disabled={active === 0} onClick={() => visit(active - 1)}><span aria-hidden="true">&#8592;</span></button>
              <button type="button" aria-label="Next project" disabled={active === moreProjects.length - 1} onClick={() => visit(active + 1)}><span aria-hidden="true">&#8594;</span></button>
            </div>
          </header>
          <div className="section-inner more-projects-layout">
            {horizontal && (
              <div className="more-projects-details">
                {moreProjects.map((project, index) => <ProjectCaption key={project.id} project={project} index={index} active={index === active} />)}
              </div>
            )}
            <div className="more-projects-window" onFocusCapture={revealFocusedCard}>
              <ul className="more-projects-track">
                {moreProjects.map((project, index) => (
                  <li className="more-projects-card" key={project.id} data-more-project-index={index}>
                    <img className="more-projects-image" src={project.image} alt={`${project.title} preview`} width="1600" height="900" loading={loadImages ? 'eager' : 'lazy'} decoding="async" />
                    {!horizontal && <ProjectCaption project={project} index={index} />}
                  </li>
                ))}
                <li className="more-projects-github" data-more-project-index={moreProjects.length - 1}>
                  <svg className="more-projects-github-logo" width="48" height="48" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
                  </svg>
                  <h3>More on GitHub</h3>
                  <p>Explore my other projects and experiments.</p>
                  <GravityLink href="https://github.com/808StaN" target="_blank" rel="noopener noreferrer" text="View GitHub" aria-label="View GitHub (opens in a new tab)" variant="project" icon="arrow-up-right" sizing={{ paddingX: 17, paddingY: 10, fontSize: 12.5 }} />
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
