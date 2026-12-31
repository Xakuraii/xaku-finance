import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Save, User } from "lucide-react";
import { getMe, updateMe } from "../api/settings-api";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Field,
  SegmentedControl,
  SelectInput,
  Skeleton,
  TextInput,
} from "@/components/ui";
import { Language, useI18n } from "@/lib/i18n/i18n-context";

interface ProfileSectionProps {
  onFeedback: (msg: { type: "success" | "error"; message: string }) => void;
}

export const ProfileSection: React.FC<ProfileSectionProps> = ({ onFeedback }) => {
  const { language, setLanguage, t } = useI18n();
  const queryClient = useQueryClient();
  const [displayName, setDisplayName] = useState("");
  const [timezone, setTimezone] = useState("Asia/Phnom_Penh");
  const [locale, setLocale] = useState("en-US");
  const [dirty, setDirty] = useState(false);

  const { data: profile, isLoading } = useQuery({
    queryKey: ["settings", "me"],
    queryFn: getMe,
  });

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.display_name || "");
    setTimezone(profile.timezone || "Asia/Phnom_Penh");
    setLocale(profile.locale || "en-US");
    setDirty(false);
  }, [profile]);

  const mutation = useMutation({
    mutationFn: () =>
      updateMe({
        display_name: displayName.trim() || "XakuFinance User",
        timezone,
        locale,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(["settings", "me"], updated);
      queryClient.invalidateQueries({ queryKey: ["settings", "workspace"] });
      setDirty(false);
      onFeedback({ type: "success", message: t("Local profile preferences saved.") });
    },
    onError: (err: unknown) => {
      onFeedback({
        type: "error",
        message: err instanceof Error ? err.message : t("Failed to save profile."),
      });
    },
  });

  if (isLoading) {
    return <Skeleton className="h-64" />;
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <User className="w-4 h-4 text-[var(--accent-text)]" />
              {t("Local Profile")}
            </CardTitle>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              {t("Stored strictly inside your encrypted local SQLite vault. No cloud identity or email address is collected.")}
            </p>
          </div>
          {dirty && (
            <span className="text-[11px] font-medium text-[var(--warning)]">
              {t("Unsaved changes")}
            </span>
          )}
        </div>
      </CardHeader>

      <CardContent>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
          className="space-y-4 max-w-xl"
        >
          <Field label={t("Display Name")} required>
            {({ id, describedBy }) => (
              <TextInput
                id={id}
                aria-describedby={describedBy}
                type="text"
                value={displayName}
                onChange={(e) => {
                  setDisplayName(e.target.value);
                  setDirty(true);
                }}
                placeholder="Alex Trader"
                required
              />
            )}
          </Field>

          <Field
            label={t("Language")}
            hint={t("Switch interface text immediately between English and Khmer.")}
          >
            {() => (
              <SegmentedControl<Language>
                ariaLabel={t("Language")}
                value={language}
                onChange={setLanguage}
                layoutId="settings-language-selector"
                options={[
                  { value: "en", label: "English" },
                  { value: "km", label: "ខ្មែរ" },
                ]}
              />
            )}
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label={t("Timezone")}>
              {({ id, describedBy }) => (
                <SelectInput
                  id={id}
                  aria-describedby={describedBy}
                  value={timezone}
                  onChange={(e) => {
                    setTimezone(e.target.value);
                    setDirty(true);
                  }}
                >
                  <option value="Asia/Phnom_Penh">Asia/Phnom_Penh (UTC+7)</option>
                  <option value="Asia/Bangkok">Asia/Bangkok (UTC+7)</option>
                  <option value="Asia/Singapore">Asia/Singapore (UTC+8)</option>
                  <option value="UTC">UTC</option>
                  <option value="America/New_York">America/New_York</option>
                  <option value="Europe/London">Europe/London</option>
                </SelectInput>
              )}
            </Field>

            <Field label={t("Number Formatting Locale")}>
              {({ id, describedBy }) => (
                <SelectInput
                  id={id}
                  aria-describedby={describedBy}
                  value={locale}
                  onChange={(e) => {
                    setLocale(e.target.value);
                    setDirty(true);
                  }}
                >
                  <option value="en-US">{t("English (1,234.56)")}</option>
                  <option value="km-KH">{t("Khmer (km-KH)")}</option>
                  <option value="en-GB">{t("English UK (en-GB)")}</option>
                </SelectInput>
              )}
            </Field>
          </div>

          <div className="pt-2">
            <Button
              type="submit"
              variant="primary"
              size="md"
              loading={mutation.isPending}
              leftIcon={<Save className="w-4 h-4" />}
            >
              {mutation.isPending ? t("Saving...") : t("Save Profile")}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
};
