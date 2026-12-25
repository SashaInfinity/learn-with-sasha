import { LogoMark } from './ui/Logo';
import { ArrowRightIcon } from './IconComponents';

interface FooterLinkItem {
  label: string;
  href?: string;
  onClick?: () => void;
}

export interface SiteFooterProps {
  onExplorePlatform?: () => void;
}

const EXPLORE_LINKS: FooterLinkItem[] = [
  { label: 'Home', href: 'https://sashainfinity.com/' },
  { label: 'About Us', href: 'https://sashainfinity.com/about' },
  { label: 'All Courses', href: 'https://sashainfinity.com/courses' },
  { label: 'Categories', href: 'https://sashainfinity.com/categories' },
  { label: 'Internship Opportunities', href: 'https://sashainfinity.com/internships' },
  { label: 'Contact Us', href: 'https://sashainfinity.com/contact' },
];

const COURSE_LINKS: FooterLinkItem[] = [
  {
    label: 'Full Stack Development',
    href: 'https://sashainfinity.com/courses/full-stack-development-with-ai-tamil',
  },
  {
    label: 'React JS Mastery',
    href: 'https://sashainfinity.com/courses/react-js-mastery-tamil',
  },
  {
    label: 'Data Analytics',
    href: 'https://sashainfinity.com/courses/data-analytics-ms-excel',
  },
  {
    label: 'AI-Powered Learning',
    href: 'https://sashainfinity.com/courses/full-stack-development-with-ai-beginner-tamil',
  },
  {
    label: 'Interactive 3D / AR Learning',
    href: 'https://sashainfinity.com/meiporul-ar',
  },
  { label: 'Course Bundles', href: 'https://sashainfinity.com/bundles' },
  { label: 'Paid Courses', href: 'https://sashainfinity.com/courses' },
  { label: 'Membership', href: 'https://sashainfinity.com/membership' },
];

const SUPPORT_LINKS: FooterLinkItem[] = [
  { label: 'Student Login', href: 'https://sashainfinity.com/login' },
  {
    label: 'Instructor Login',
    href: 'https://sashainfinity.com/register?role=instructor',
  },
  { label: 'Refund and Returns Policy', href: 'https://sashainfinity.com/refund-policy' },
  { label: 'Terms and Conditions', href: 'https://sashainfinity.com/terms' },
  { label: 'Privacy Policy', href: 'https://sashainfinity.com/privacy' },
  { label: 'Shipping and Delivery Policy', href: 'https://sashainfinity.com/shipping' },
];

const MAPS_URL =
  'https://www.google.com/maps/search/?api=1&query=1477%2F5%2F630-E%2C%20near%20Sona%20College%20of%20Technology%2C%20Kamarajar%20Nagar%2C%20Subramania%20Nagar%2C%20Suramangalam%2C%20Salem%2C%20Tamil%20Nadu%20636004';

const LINK_CLASS =
  'inline-block text-[13.5px] leading-[1.55] text-[#4A382B] transition-colors duration-200 hover:text-[#FF6900] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6900] rounded-sm';

export default function SiteFooter({ onExplorePlatform }: SiteFooterProps) {
  return (
    <footer className="relative z-10 border-t border-[#D9D9D9] bg-[#FFFFFF] text-[#3D2E22]">
      <span
        aria-hidden="true"
        className="absolute -top-1.5 left-1/2 -translate-x-1/2 h-2.5 w-2.5 rotate-45 bg-[#FF6900] ring-4 ring-[#FFFFFF]"
      />

      <div className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 pt-12 pb-10 sm:pt-14 sm:pb-12">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-8">
          {/* Section 1 & Section 6: Brand Identity, Introduction & Verified Social Media */}
          <div className="lg:col-span-4 flex flex-col items-start">
            <a
              href="https://sashainfinity.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2.5 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6900] rounded-lg"
            >
              <LogoMark size={30} />
              <div className="flex flex-col">
                <span className="text-[18px] font-extrabold tracking-[-0.02em] text-[#2A1F17] group-hover:text-[#FF6900] transition-colors">
                  SashaInfinity
                </span>
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#FF6900]">
                  Democratize Education
                </span>
              </div>
            </a>

            <p className="mt-4 max-w-[360px] text-[13.5px] leading-[1.65] text-[#4A382B]">
              SashaInfinity combines innovative technology, interactive learning,
              practical skill development, and personalized education to help learners
              understand concepts, build skills, and prepare for their future.
            </p>

            {onExplorePlatform ? (
              <button
                type="button"
                onClick={onExplorePlatform}
                className="group mt-5 inline-flex items-center gap-2 rounded-full border border-[#FFB15E] bg-[#FFF8F0] px-4 py-2 text-[13px] font-bold text-[#FF6900] transition-all duration-200 hover:bg-[#FF6900] hover:border-[#FF6900] hover:text-[#FFFFFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6900] focus-visible:ring-offset-2"
              >
                <span>Explore Our Learning Platform</span>
                <ArrowRightIcon
                  width={14}
                  height={14}
                  className="transition-transform duration-200 group-hover:translate-x-0.5"
                />
              </button>
            ) : (
              <a
                href="https://sashainfinity.com/courses"
                target="_blank"
                rel="noopener noreferrer"
                className="group mt-5 inline-flex items-center gap-2 rounded-full border border-[#FFB15E] bg-[#FFF8F0] px-4 py-2 text-[13px] font-bold text-[#FF6900] transition-all duration-200 hover:bg-[#FF6900] hover:border-[#FF6900] hover:text-[#FFFFFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6900] focus-visible:ring-offset-2"
              >
                <span>Explore Our Learning Platform</span>
                <ArrowRightIcon
                  width={14}
                  height={14}
                  className="transition-transform duration-200 group-hover:translate-x-0.5"
                />
              </a>
            )}

            {/* Section 6: Verified Official Social Media */}
            <div className="mt-6 flex items-center gap-3">
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#5C4738]">
                Connect
              </span>
              <a
                href="https://www.linkedin.com/company/sashainfinity/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="SashaInfinity on LinkedIn"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#D9D9D9] bg-[#FFF8F0] text-[#4A382B] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#FF6900] hover:bg-[#FF6900] hover:text-[#FFFFFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6900]"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77Z" />
                </svg>
              </a>
              <a
                href="https://www.instagram.com/sashainfinityedu?igsh=cmVycTFseHRjYmw2"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="SashaInfinity on Instagram"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#D9D9D9] bg-[#FFF8F0] text-[#4A382B] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#FF6900] hover:bg-[#FF6900] hover:text-[#FFFFFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6900]"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                  <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                  <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                </svg>
              </a>
            </div>
          </div>

          {/* Sections 2–5: Navigation, Courses, Support & Contact */}
          <div className="lg:col-span-8 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {/* Section 2: Explore & Navigation */}
            <nav aria-label="Footer navigation">
              <h3 className="text-[12px] font-extrabold uppercase tracking-[0.12em] text-[#FF6900]">
                Explore
              </h3>
              <ul className="mt-4 space-y-2.5">
                {EXPLORE_LINKS.map((item) => (
                  <li key={item.label}>
                    <a
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={LINK_CLASS}
                    >
                      {item.label}
                    </a>
                  </li>
                ))}
                {onExplorePlatform && (
                  <li>
                    <button
                      type="button"
                      onClick={onExplorePlatform}
                      className={`${LINK_CLASS} text-left`}
                    >
                      Learning Platform
                    </button>
                  </li>
                )}
              </ul>
            </nav>

            {/* Section 3: Learning & Courses */}
            <nav aria-label="Learning and courses">
              <h3 className="text-[12px] font-extrabold uppercase tracking-[0.12em] text-[#FF6900]">
                Learning &amp; Courses
              </h3>
              <ul className="mt-4 space-y-2.5">
                {COURSE_LINKS.map((item) => (
                  <li key={item.label}>
                    <a
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={LINK_CLASS}
                    >
                      {item.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            {/* Section 4: Student Resources & Support */}
            <nav aria-label="Student resources and support">
              <h3 className="text-[12px] font-extrabold uppercase tracking-[0.12em] text-[#FF6900]">
                Resources &amp; Support
              </h3>
              <ul className="mt-4 space-y-2.5">
                {SUPPORT_LINKS.map((item) => (
                  <li key={item.label}>
                    <a
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={LINK_CLASS}
                    >
                      {item.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            {/* Section 5: Contact Information */}
            <div>
              <h3 className="text-[12px] font-extrabold uppercase tracking-[0.12em] text-[#FF6900]">
                Contact
              </h3>
              <ul className="mt-4 space-y-3 text-[13px] leading-[1.55] text-[#4A382B]">
                <li>
                  <a
                    href={MAPS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-start gap-2 transition-colors duration-200 hover:text-[#FF6900] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6900] rounded-sm"
                  >
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="mt-0.5 shrink-0 text-[#FF6900]"
                      aria-hidden="true"
                    >
                      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                      <circle cx="12" cy="10" r="3" />
                    </svg>
                    <span>
                      1477/5/630-E, near Sona College of Technology, Kamarajar Nagar,
                      Subramania Nagar, Suramangalam, Salem, Tamil Nadu 636004.
                    </span>
                  </a>
                </li>
                <li>
                  <a
                    href="tel:+918438740893"
                    className="inline-flex items-center gap-2 font-medium transition-colors duration-200 hover:text-[#FF6900] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6900] rounded-sm"
                  >
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="shrink-0 text-[#FF6900]"
                      aria-hidden="true"
                    >
                      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                    </svg>
                    <span>+91 8438740893</span>
                  </a>
                </li>
                <li>
                  <a
                    href="mailto:support@sashainfinity.com"
                    className="inline-flex items-center gap-2 font-medium break-all transition-colors duration-200 hover:text-[#FF6900] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6900] rounded-sm"
                  >
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="shrink-0 text-[#FF6900]"
                      aria-hidden="true"
                    >
                      <rect width="20" height="16" x="2" y="4" rx="2" />
                      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                    </svg>
                    <span>support@sashainfinity.com</span>
                  </a>
                </li>
                <li className="flex items-start gap-2 pt-0.5 text-[#5C4738]">
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="mt-0.5 shrink-0 text-[#FF6900]"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                  <div>
                    <div className="font-semibold text-[#3D2E22]">Monday – Saturday</div>
                    <div>9:00 AM – 7:00 PM</div>
                  </div>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* Footer Bottom Bar */}
      <div className="border-t border-[#EAEAEA] bg-[#FFF8F0]/60">
        <div className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 py-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between text-[12.5px] text-[#5C4738]">
          <p>© 2026 SashaInfinity. All rights reserved.</p>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <a
              href="https://sashainfinity.com/privacy"
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors duration-200 hover:text-[#FF6900]"
            >
              Privacy Policy
            </a>
            <a
              href="https://sashainfinity.com/terms"
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors duration-200 hover:text-[#FF6900]"
            >
              Terms &amp; Conditions
            </a>
            <a
              href="https://sashainfinity.com/refund-policy"
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors duration-200 hover:text-[#FF6900]"
            >
              Refund Policy
            </a>
          </div>

          <p className="font-medium text-[#E86500]">Built to make learning meaningful.</p>
        </div>
      </div>
    </footer>
  );
}
