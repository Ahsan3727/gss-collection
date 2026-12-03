import Link from 'next/link';

export default function AnnouncementBar({ text, href }: { text?: string; href?: string }) {
  const label = text || 'Free standard delivery in Pakistan on orders over Rs. 15,000';
  return (
    <div className="bg-ink text-white text-xs tracking-wider uppercase py-2 px-3 text-center border-b border-neutral-800">
      {href ? (
        <Link href={href} className="m-0 font-medium leading-snug hover:underline inline-block">
          {label}
        </Link>
      ) : (
        <p className="m-0 font-medium leading-snug">{label}</p>
      )}
    </div>
  );
}
