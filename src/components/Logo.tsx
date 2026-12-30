import Link from "next/link";

interface LogoProps {
  href?: string;
}

export function Logo({ href = "/dashboard" }: LogoProps) {
  const content = (
    <>
      <span className="brand-mark" aria-hidden="true">
        <svg
          width="19"
          height="19"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6" />
          <path d="M8 13h8" />
          <path d="M8 17h5" />
        </svg>
      </span>
      <span>Draftly</span>
    </>
  );

  if (!href) {
    return <span className="brand-link">{content}</span>;
  }

  return (
    <Link href={href} className="brand-link">
      {content}
    </Link>
  );
}

