import { socialProfiles, whatsappUrl, type SocialKey } from "@/lib/site-config";

// Outline icons in the footer's existing 1.5px-stroke style (shapes after Lucide, ISC licence).
const icons: Record<SocialKey | "whatsapp", React.ReactNode> = {
  facebook: <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />,
  x: <path d="M4 4h4.5L20 20h-4.5zM20 4l-6.8 7.4M4 20l6.8-7.4" />,
  linkedin: <><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6z" /><path d="M2 9h4v12H2z" /><circle cx="4" cy="4" r="2" /></>,
  github: <><path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.4 5.4 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65S8.93 17.38 9 18v4" /><path d="M9 18c-4.51 2-5-2-7-2" /></>,
  instagram: <><rect x="2" y="2" width="20" height="20" rx="5" /><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37zM17.5 6.5h.01" /></>,
  youtube: <><path d="M2.5 17a24 24 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.6 49.6 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24 24 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.6 49.6 0 0 1-16.2 0A2 2 0 0 1 2.5 17" /><path d="m10 15 5-3-5-3z" /></>,
  whatsapp: <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22zM9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0zm0 0a5 5 0 0 0 5 5m0 0h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1" />,
};

/** Footer "Follow us" icons, driven by src/lib/site-config.ts. Renders nothing while every URL is empty. */
export default function SocialLinks({ className, linkClassName }: { className?: string; linkClassName?: string }) {
  const links = [
    ...socialProfiles.map(profile => ({ key: profile.key as SocialKey | "whatsapp", label: profile.label, url: profile.url })),
    ...(whatsappUrl ? [{ key: "whatsapp" as const, label: "WhatsApp", url: whatsappUrl }] : []),
  ];
  if (!links.length) return null;
  return (
    <div className={className}>
      <h2>Follow us</h2>
      <ul>
        {links.map(link => <li key={link.key}>
          <a className={linkClassName} href={link.url} target="_blank" rel="me noopener" aria-label={`SparkLab on ${link.label}`}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[link.key]}</svg>
          </a>
        </li>)}
      </ul>
    </div>
  );
}
