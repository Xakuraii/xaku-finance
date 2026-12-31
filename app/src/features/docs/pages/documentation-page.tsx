import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Lightbulb,
  Search,
  AlertTriangle,
  Sparkles,
} from "lucide-react";
import { TAB_GUIDES } from "../data/tab-guides";
import { EXTRA_GUIDES } from "../data/extra-guides";
import { TAB_GUIDES_KM } from "../data/tab-guides-km";
import { EXTRA_GUIDES_KM } from "../data/extra-guides-km";
import { DocGuide } from "../types";
import { Button, Card, CardContent, PageHeader, TextInput } from "@/components/ui";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n/i18n-context";

export const DocumentationPage: React.FC = () => {
  const { t, language } = useI18n();
  const navigate = useNavigate();
  const tabGuides = language === "km" ? TAB_GUIDES_KM : TAB_GUIDES;
  const extraGuides = language === "km" ? EXTRA_GUIDES_KM : EXTRA_GUIDES;
  const allGuides: DocGuide[] = useMemo(
    () => [...tabGuides, ...extraGuides],
    [tabGuides, extraGuides]
  );
  const [selectedId, setSelectedId] = useState<string>(TAB_GUIDES[0].id);
  const [query, setQuery] = useState("");

  const filteredGuides = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allGuides;
    return allGuides.filter((g) => {
      const hay = [
        g.title,
        t(g.title),
        g.subtitle,
        g.overview.whatFor,
        g.overview.whyUseful,
        g.overview.whenToUse,
        ...g.features.map((f) => `${f.name} ${f.description}`),
        ...g.howToUse.map((s) => `${s.title} ${s.detail}`),
        ...g.examples.map((e) => `${e.title} ${e.scenario} ${e.result}`),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [query, allGuides, t]);

  const activeIdx = Math.max(
    0,
    allGuides.findIndex((g) => g.id === selectedId)
  );
  const activeGuide = allGuides[activeIdx] || allGuides[0];
  const prevGuide = activeIdx > 0 ? allGuides[activeIdx - 1] : null;
  const nextGuide = activeIdx < allGuides.length - 1 ? allGuides[activeIdx + 1] : null;

  const tabItems = filteredGuides.filter((g) => g.group === "tabs");
  const extraItems = filteredGuides.filter((g) => g.group === "guides");

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("Documentation")}
        subtitle={t("Complete beginner-friendly guide organized tab by tab in the exact order of your sidebar.")}
        icon={<BookOpen className="w-5 h-5" />}
        actions={
          activeGuide.route ? (
            <Button
              variant="secondary"
              size="sm"
              rightIcon={<ExternalLink className="w-3.5 h-3.5" />}
              onClick={() => navigate(activeGuide.route!)}
            >
              {t("Open {tab}", { tab: t(activeGuide.title) })}
            </Button>
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Navigation Panel */}
        <aside className="lg:col-span-3 lg:sticky lg:top-20 space-y-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <TextInput
              compact
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("Search guides...")}
              aria-label={t("Search documentation")}
              className="pl-8"
            />
          </div>

          <Card padding="sm" className="space-y-4">
            {tabItems.length > 0 && (
              <div className="space-y-1">
                <div className="px-2.5 text-[10px] font-semibold uppercase tracking-widest text-[var(--text-faint)]">
                  {t("Sidebar Tabs")}
                </div>
                {tabItems.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setSelectedId(g.id)}
                    className={cn(
                      "w-full text-left px-2.5 py-2 rounded-[var(--radius-md)] text-xs font-medium transition-colors cursor-pointer",
                      selectedId === g.id
                        ? "bg-[var(--accent-subtle)] text-[var(--text)] font-semibold border border-[var(--accent-border)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)] border border-transparent"
                    )}
                  >
                    {t(g.title)}
                  </button>
                ))}
              </div>
            )}

            {extraItems.length > 0 && (
              <div className="space-y-1 pt-2 border-t border-[var(--border-subtle)]">
                <div className="px-2.5 text-[10px] font-semibold uppercase tracking-widest text-[var(--text-faint)]">
                  {t("Extra Guides")}
                </div>
                {extraItems.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setSelectedId(g.id)}
                    className={cn(
                      "w-full text-left px-2.5 py-2 rounded-[var(--radius-md)] text-xs font-medium transition-colors cursor-pointer",
                      selectedId === g.id
                        ? "bg-[var(--accent-subtle)] text-[var(--text)] font-semibold border border-[var(--accent-border)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)] border border-transparent"
                    )}
                  >
                    {t(g.title)}
                  </button>
                ))}
              </div>
            )}

            {filteredGuides.length === 0 && (
              <p className="text-xs text-[var(--text-muted)] text-center py-4">
                {t("No matching guides found.")}
              </p>
            )}
          </Card>
        </aside>

        {/* Right Reading Area */}
        <article className="lg:col-span-9 space-y-5">
          <Card padding="lg">
            <CardContent className="p-0 space-y-6">
              {/* Guide Title */}
              <div className="border-b border-[var(--border)] pb-4">
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[var(--text)]">
                  {t(activeGuide.title)}
                </h2>
                <p className="mt-1 text-sm text-[var(--text-muted)]">{activeGuide.subtitle}</p>
              </div>

              {/* Overview */}
              <section className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-faint)]">
                  {t("Overview")}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-3 text-xs space-y-1">
                    <div className="font-semibold text-[var(--text)]">{t("What it's for")}</div>
                    <p className="text-[var(--text-muted)] leading-relaxed">{activeGuide.overview.whatFor}</p>
                  </div>
                  <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-3 text-xs space-y-1">
                    <div className="font-semibold text-[var(--text)]">{t("Why it's useful")}</div>
                    <p className="text-[var(--text-muted)] leading-relaxed">{activeGuide.overview.whyUseful}</p>
                  </div>
                  <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-3 text-xs space-y-1">
                    <div className="font-semibold text-[var(--text)]">{t("When to use it")}</div>
                    <p className="text-[var(--text-muted)] leading-relaxed">{activeGuide.overview.whenToUse}</p>
                  </div>
                </div>
              </section>

              {/* Features */}
              {activeGuide.features.length > 0 && (
                <section className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-faint)]">
                    {t("Features & Controls")}
                  </h3>
                  <div className="space-y-2">
                    {activeGuide.features.map((f) => (
                      <div
                        key={f.name}
                        className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)]/60 px-3.5 py-2.5 text-xs"
                      >
                        <span className="font-semibold text-[var(--text)]">{f.name}: </span>
                        <span className="text-[var(--text-muted)]">{f.description}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Step-by-Step */}
              {activeGuide.howToUse.length > 0 && (
                <section className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-faint)]">
                    {t("How to Use It")}
                  </h3>
                  <ol className="space-y-2">
                    {activeGuide.howToUse.map((step, i) => (
                      <li
                        key={step.title}
                        className="flex items-start gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2.5 text-xs"
                      >
                        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)] text-[11px] font-bold">
                          {i + 1}
                        </span>
                        <div className="space-y-0.5">
                          <div className="font-semibold text-[var(--text)]">{step.title}</div>
                          <p className="text-[var(--text-muted)] leading-relaxed">{step.detail}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </section>
              )}

              {/* Sample Workflow Table */}
              {activeGuide.table && (
                <section className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-faint)]">
                    {t("Quick Reference")}
                  </h3>
                  <div className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border)]">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[var(--surface-raised)] border-b border-[var(--border)] text-[var(--text-muted)] uppercase text-[10px]">
                        <tr>
                          {activeGuide.table.headers.map((h) => (
                            <th key={h} className="px-3.5 py-2.5 font-semibold">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)]">
                        {activeGuide.table.rows.map((row, rIdx) => (
                          <tr key={rIdx} className="hover:bg-[var(--surface-raised)]/50">
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} className="px-3.5 py-2.5 text-[var(--text-secondary)]">
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {/* Practical Examples */}
              {activeGuide.examples.length > 0 && (
                <section className="space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-faint)]">
                    {t("Practical Examples")}
                  </h3>
                  {activeGuide.examples.map((ex) => (
                    <div
                      key={ex.title}
                      className="rounded-[var(--radius-lg)] border border-[var(--accent-border)] bg-[var(--accent-subtle)]/60 p-4 space-y-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2 font-semibold text-[var(--accent-text)]">
                        <Sparkles className="w-4 h-4 shrink-0" />
                        <span>{ex.title}</span>
                      </div>
                      <p className="text-[var(--text-secondary)] italic">{ex.scenario}</p>
                      <ul className="space-y-1 pl-4 list-disc text-[var(--text)]">
                        {ex.steps.map((s) => (
                          <li key={s}>{s}</li>
                        ))}
                      </ul>
                      <div className="flex items-start gap-2 rounded-[var(--radius-md)] bg-[var(--positive-bg)] border border-[var(--positive-border)] px-3 py-2 text-[var(--positive)]">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>
                          <strong>{t("Result:")}</strong> {ex.result}
                        </span>
                      </div>
                    </div>
                  ))}
                </section>
              )}

              {/* Understanding Results */}
              {activeGuide.understandingResults && activeGuide.understandingResults.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-faint)]">
                    {t("Understanding the Results")}
                  </h3>
                  <ul className="space-y-1.5 text-xs text-[var(--text-secondary)]">
                    {activeGuide.understandingResults.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <Lightbulb className="w-3.5 h-3.5 text-[var(--accent-text)] shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Tips & Common Mistakes */}
              {(activeGuide.tips?.length || activeGuide.commonMistakes?.length) && (
                <section className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {activeGuide.tips && activeGuide.tips.length > 0 && (
                    <div className="rounded-[var(--radius-md)] border border-[var(--positive-border)] bg-[var(--positive-bg)]/70 p-3.5 space-y-1.5 text-xs">
                      <div className="font-semibold text-[var(--positive)] flex items-center gap-1.5">
                        <Lightbulb className="w-3.5 h-3.5" />
                        {t("Tips")}
                      </div>
                      <ul className="list-disc pl-4 space-y-1 text-[var(--text-secondary)]">
                        {activeGuide.tips.map((tip) => (
                          <li key={tip}>{tip}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {activeGuide.commonMistakes && activeGuide.commonMistakes.length > 0 && (
                    <div className="rounded-[var(--radius-md)] border border-[var(--warning-border)] bg-[var(--warning-bg)]/70 p-3.5 space-y-1.5 text-xs">
                      <div className="font-semibold text-[var(--warning)] flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        {t("Avoid These Mistakes")}
                      </div>
                      <ul className="list-disc pl-4 space-y-1 text-[var(--text-secondary)]">
                        {activeGuide.commonMistakes.map((m) => (
                          <li key={m}>{m}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </section>
              )}

              {/* Previous / Next Navigation */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--border)]">
                {prevGuide ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}
                    onClick={() => setSelectedId(prevGuide.id)}
                  >
                    {t(prevGuide.title)}
                  </Button>
                ) : (
                  <span />
                )}
                {nextGuide && (
                  <Button
                    variant="primary"
                    size="sm"
                    rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                    onClick={() => setSelectedId(nextGuide.id)}
                  >
                    {t(nextGuide.title)}
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </article>
      </div>
    </div>
  );
};
