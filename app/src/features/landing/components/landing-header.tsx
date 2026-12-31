import React, { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Download, Github, Menu, X } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { AnimatedThemeToggler } from "@/components/ui/animated-theme-toggler";
import { LanguageSwitcher } from "@/components/ui/language-switcher";
import { useI18n } from "@/lib/i18n/i18n-context";
import { GITHUB_REPO_URL } from "../landing-data";

const NAV_LINKS = [
  { href: "#architecture", label: "Architecture" },
  { href: "#analytics", label: "Analytics" },
  { href: "#capabilities", label: "Capabilities" },
  { href: "#security", label: "Security" },
  { href: "#download", label: "Download" },
];

export const LandingHeader: React.FC = () => {
  const { t } = useI18n();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg)]/85 backdrop-blur-xl overflow-x-clip">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        <a
          href="#"
          className="flex items-center gap-2 hover:opacity-90 transition-opacity shrink-0"
        >
          <BrandLogo iconClassName="w-7 h-7" textClassName="text-base" />
          <span className="hidden sm:inline-flex items-center rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-mono font-semibold text-[var(--accent-text)]">
            v1.0.0
          </span>
        </a>

        <nav
          aria-label={t("Primary landing navigation")}
          className="hidden lg:flex items-center gap-6 text-[13px] font-medium text-[var(--text-muted)]"
        >
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="hover:text-[var(--text)] transition-colors whitespace-nowrap"
            >
              {t(link.label)}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <LanguageSwitcher />
          <AnimatedThemeToggler />

          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t("View XakuFinance source on GitHub")}
            className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)] transition-colors"
          >
            <Github className="w-4 h-4" />
          </a>

          <a
            href="#download"
            className="hidden sm:inline-flex h-8.5 items-center gap-1.5 rounded-full bg-[#F0B90B] px-4 text-xs font-semibold text-[#0B0E11] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-[#F5C52B] active:scale-[0.97] whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>{t("Download")}</span>
          </a>

          {/* Mobile / Tablet Menu Trigger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label={t("Open navigation menu")}
            aria-expanded={mobileMenuOpen}
            className="lg:hidden inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-raised)] cursor-pointer"
          >
            <Menu className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Accessible Mobile Navigation Drawer */}
      <Dialog.Root open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] lg:hidden" />
          <Dialog.Content className="fixed right-0 top-0 bottom-0 z-50 w-[min(300px,86vw)] border-l border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl lg:hidden flex flex-col justify-between focus:outline-none">
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BrandLogo iconOnly iconClassName="w-6 h-6" />
                  <Dialog.Title className="font-display text-sm font-bold text-[var(--text)]">
                    XakuFinance
                  </Dialog.Title>
                </div>
                <Dialog.Close asChild>
                  <button
                    type="button"
                    aria-label={t("Close navigation menu")}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-md)] text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </Dialog.Close>
              </div>
              <Dialog.Description className="sr-only">
                {t("Navigate landing page sections or download XakuFinance.")}
              </Dialog.Description>

              <nav aria-label={t("Mobile sections")} className="flex flex-col gap-1">
                {NAV_LINKS.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-[var(--radius-md)] px-3 py-2.5 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] hover:text-[var(--text)] transition-colors"
                  >
                    {t(link.label)}
                  </a>
                ))}
              </nav>
            </div>

            <div className="space-y-2.5 pt-4 border-t border-[var(--border)]">
              <div className="flex items-center justify-between gap-2 pb-1">
                <span className="text-xs font-medium text-[var(--text-muted)]">
                  {t("Language")}
                </span>
                <div className="flex items-center gap-2">
                  <LanguageSwitcher />
                  <AnimatedThemeToggler />
                </div>
              </div>
              <a
                href="#download"
                onClick={() => setMobileMenuOpen(false)}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[#F0B90B] text-xs font-semibold text-[#0B0E11] hover:bg-[#F5C52B]"
              >
                <Download className="w-4 h-4" />
                {t("Download for Windows")}
              </a>
              <a
                href={GITHUB_REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-10 w-full items-center justify-center gap-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] text-xs font-medium text-[var(--text)]"
              >
                <Github className="w-4 h-4" />
                {t("View Source on GitHub")}
              </a>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </header>
  );
};
