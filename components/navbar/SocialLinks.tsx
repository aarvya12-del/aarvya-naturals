import { InstagramIcon, FacebookIcon } from "@/components/icons/SocialIcons";
import { SOCIAL_LINKS } from "@/config/social";

export default function SocialLinks({
  variant = "dark",
  size = "md",
}: {
  variant?: "dark" | "light";
  size?: "sm" | "md";
}) {
  const links = [
    { href: SOCIAL_LINKS.instagram, Icon: InstagramIcon, label: "Instagram" },
    { href: SOCIAL_LINKS.facebook, Icon: FacebookIcon, label: "Facebook" },
  ].filter((link) => link.href);

  if (links.length === 0) return null;

  const dimension = size === "sm" ? "h-7 w-7" : "h-9 w-9";
  const iconSize = size === "sm" ? 13 : 16;
  const gap = size === "sm" ? "gap-2" : "gap-3";

  const iconClass =
    variant === "light"
      ? `flex ${dimension} shrink-0 items-center justify-center rounded-full border border-white/30 text-[#FFD54F] transition hover:border-[#FFD54F] hover:bg-white/10`
      : `flex ${dimension} shrink-0 items-center justify-center rounded-full border border-gray-200 text-gray-600 transition hover:border-[#0B3C8C] hover:text-[#0B3C8C]`;

  return (
    <div className={`flex items-center ${gap}`}>
      {links.map(({ href, Icon, label }) => (
        <a
          key={label}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={label}
          className={iconClass}
        >
          <Icon size={iconSize} className="text-current" />
        </a>
      ))}
    </div>
  );
}
