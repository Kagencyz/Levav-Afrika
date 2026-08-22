import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { t } from '@/copy';
import { trpc } from '@/providers/trpc';

export type ProfileItemKind = 'experience' | 'education' | 'project' | 'certification' | 'link';
export type ProfileItemVisibility = 'public' | 'signed_in' | 'private';

type Draft = {
  primary: string;
  secondary: string;
  visibility: ProfileItemVisibility;
  featured: boolean;
};

type SectionConfig = {
  title: string;
  empty: string;
  primary: string;
  secondary: string;
  primaryMaxLength: number;
  secondaryMaxLength: number;
  secondaryType?: 'url';
};

const DEFAULT_DRAFT: Draft = {
  primary: '',
  secondary: '',
  visibility: 'private',
  featured: false,
};

const KINDS: ProfileItemKind[] = ['experience', 'education', 'project', 'certification', 'link'];

const config: Record<ProfileItemKind, SectionConfig> = {
  experience: {
    title: t('profile.section.experience'),
    empty: t('profile.experience.empty'),
    primary: t('profile.experience.field.title'),
    secondary: t('profile.experience.field.organisation'),
    primaryMaxLength: 180,
    secondaryMaxLength: 255,
  },
  education: {
    title: t('profile.section.education'),
    empty: t('profile.education.empty'),
    primary: t('profile.education.field.qualification'),
    secondary: t('profile.education.field.institution'),
    primaryMaxLength: 255,
    secondaryMaxLength: 255,
  },
  project: {
    title: t('profile.section.projects'),
    empty: t('profile.projects.empty'),
    primary: t('profile.project.field.title'),
    secondary: t('profile.project.field.description'),
    primaryMaxLength: 255,
    secondaryMaxLength: 5000,
  },
  certification: {
    title: t('profile.section.certifications'),
    empty: t('profile.certifications.empty'),
    primary: t('profile.certification.field.name'),
    secondary: t('profile.certification.field.issuer'),
    primaryMaxLength: 255,
    secondaryMaxLength: 255,
  },
  link: {
    title: t('profile.section.links'),
    empty: t('profile.links.empty'),
    primary: t('profile.link.field.label'),
    secondary: t('profile.link.field.url'),
    primaryMaxLength: 120,
    secondaryMaxLength: 500,
    secondaryType: 'url',
  },
};

const visibilityLabels: Record<ProfileItemVisibility, string> = {
  private: t('visibility.private'),
  signed_in: t('visibility.members'),
  public: t('visibility.public'),
};

export function buildProfileItemInput(
  kind: ProfileItemKind,
  draft: Draft,
  displayOrder: number,
) {
  const primary = draft.primary.trim();
  const secondary = draft.secondary.trim();
  const shared = {
    visibility: draft.visibility,
    featured: draft.featured,
    displayOrder,
  };

  if (kind === 'experience') {
    return { kind, title: primary, organisation: secondary, ...shared };
  }
  if (kind === 'education') {
    return { kind, qualification: primary, institution: secondary, ...shared };
  }
  if (kind === 'project') {
    return { kind, title: primary, description: secondary, ...shared };
  }
  if (kind === 'certification') {
    return { kind, name: primary, issuer: secondary, ...shared };
  }
  return { kind, label: primary, url: secondary, ...shared };
}

function itemText(item: Record<string, unknown>) {
  const primary = item.title ?? item.qualification ?? item.name ?? item.label;
  const secondary = item.organisation ?? item.institution ?? item.description ?? item.issuer ?? item.url;
  return {
    primary: typeof primary === 'string' ? primary : '',
    secondary: typeof secondary === 'string' ? secondary : '',
  };
}

export function ProfileSectionsEditor() {
  const utils = trpc.useUtils();
  const { data: profile } = trpc.talent.getOwnProfile.useQuery();
  const add = trpc.talent.addItem.useMutation();
  const update = trpc.talent.updateItem.useMutation();
  const remove = trpc.talent.deleteItem.useMutation();
  const setSectionVisibility = trpc.talent.setSectionVisibility.useMutation();
  const [open, setOpen] = useState<ProfileItemKind | null>(null);
  const [draft, setDraft] = useState<Draft>(DEFAULT_DRAFT);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  if (!profile) return null;

  const items = (kind: ProfileItemKind) => kind === 'experience' ? profile.experience
    : kind === 'education' ? profile.education
    : kind === 'project' ? profile.projects
    : kind === 'certification' ? profile.certifications
    : profile.links;

  const toggleForm = (kind: ProfileItemKind) => {
    setOpen((current) => current === kind ? null : kind);
    setDraft(DEFAULT_DRAFT);
  };

  const save = async (kind: ProfileItemKind) => {
    if (!draft.primary.trim() || !draft.secondary.trim() || add.isPending) return;

    try {
      await add.mutateAsync(buildProfileItemInput(kind, draft, items(kind).length));
      await utils.talent.getOwnProfile.invalidate();
      setDraft(DEFAULT_DRAFT);
      setOpen(null);
    } catch {
      toast.error(t('global.error.generic.title'));
    }
  };

  const deleteItem = async (kind: ProfileItemKind, id: string) => {
    if (deletingId) return;
    setDeletingId(id);
    try {
      await remove.mutateAsync({ kind, id });
      await utils.talent.getOwnProfile.invalidate();
    } catch {
      toast.error(t('global.error.generic.title'));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4 border-t border-border pt-5">
      <p className="text-xs leading-5 text-muted-foreground">
        {t('profile.item.selfdeclared.notice')}
      </p>

      {KINDS.map((kind) => {
        const sectionItems = items(kind);
        const section = config[kind];
        const sectionTitleId = `profile-${kind}-title`;
        const formId = `profile-${kind}-form`;
        const sectionKey = kind === 'project' ? 'projects' : kind === 'certification' ? 'certifications' : kind === 'link' ? 'links' : kind;
        const sectionVisibility = profile[`${sectionKey}Visibility`];

        return (
          <section
            key={kind}
            aria-labelledby={sectionTitleId}
            className="rounded-xl border border-border p-3 sm:p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 id={sectionTitleId} className="text-sm font-semibold text-foreground">
                  {section.title}
                </h3>
                {sectionItems.length === 0 ? (
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">{section.empty}</p>
                ) : null}
              </div>
              <button
                type="button"
                aria-label={t('profile.item.add', { section: section.title })}
                aria-expanded={open === kind}
                aria-controls={formId}
                onClick={() => toggleForm(kind)}
                className="shrink-0 rounded-lg border border-border p-2 text-muted-foreground transition-colors hover:border-primary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-3 grid gap-1.5">
              <label htmlFor={`${formId}-section-visibility`} className="text-xs font-medium text-muted-foreground">{t('visibility.label')}</label>
              <select
                id={`${formId}-section-visibility`}
                value={sectionVisibility}
                disabled={setSectionVisibility.isPending}
                onChange={async (event) => {
                  const visibility = event.target.value as ProfileItemVisibility;
                  try {
                    await setSectionVisibility.mutateAsync({ section: sectionKey, visibility });
                    await utils.talent.getOwnProfile.invalidate();
                    toast.success(visibility === 'public' ? t('visibility.changed.public') : visibility === 'private' ? t('visibility.changed.private') : t('visibility.changed.members'));
                  } catch { toast.error(t('global.error.generic.title')); }
                }}
                className="min-h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
              >
                <option value="private">{t('visibility.private')}</option>
                <option value="signed_in">{t('visibility.members')}</option>
                <option value="public">{t('visibility.public')}</option>
              </select>
            </div>

            {sectionItems.length > 0 ? (
              <ul className="mt-3 space-y-2">
                {sectionItems.map((item) => {
                  const text = itemText(item);
                  const itemVisibility = visibilityLabels[item.visibility];
                  const isDeleting = deletingId === item.id;

                  return (
                    <li
                      key={item.id}
                      className="grid min-w-0 gap-3 rounded-lg border border-border/70 bg-muted/40 p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
                    >
                      <div className="min-w-0">
                        <p className="break-words text-sm font-medium text-foreground">{text.primary}</p>
                        {text.secondary ? (
                          <p className="mt-1 break-words text-xs text-muted-foreground">{text.secondary}</p>
                        ) : null}
                        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                          <span className="rounded-full border border-border px-2 py-1">
                            {t('profile.evidence.selfdeclared')}
                          </span>
                          <span className="rounded-full border border-border px-2 py-1">{itemVisibility}</span>
                          {item.featured ? (
                            <span className="rounded-full border border-primary/40 bg-primary/10 px-2 py-1 text-primary">
                              {t('profile.item.featured')}
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <label className="grid gap-1 text-xs text-muted-foreground">
                            {t('visibility.label')}
                            <select
                              value={item.visibility}
                              disabled={update.isPending}
                              onChange={async (event) => {
                                try {
                                  await update.mutateAsync({ kind, id: item.id, visibility: event.target.value as ProfileItemVisibility });
                                  await utils.talent.getOwnProfile.invalidate();
                                } catch { toast.error(t('global.error.generic.title')); }
                              }}
                              className="min-h-10 rounded-lg border border-border bg-background px-2 text-xs text-foreground"
                            >
                              <option value="private">{t('visibility.private')}</option>
                              <option value="signed_in">{t('visibility.members')}</option>
                              <option value="public">{t('visibility.public')}</option>
                            </select>
                          </label>
                          {(kind === 'project' || kind === 'link') ? <label className="flex min-h-10 items-center gap-2 self-end rounded-lg border border-border px-3 text-xs text-foreground">
                            <input
                              type="checkbox"
                              checked={item.featured}
                              disabled={update.isPending}
                              onChange={async (event) => {
                                try {
                                  await update.mutateAsync({ kind, id: item.id, featured: event.target.checked });
                                  await utils.talent.getOwnProfile.invalidate();
                                } catch { toast.error(t('global.error.generic.title')); }
                              }}
                              className="h-4 w-4 accent-primary"
                            />
                            {t('profile.item.feature')}
                          </label> : null}
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label={t('profile.item.delete', { item: text.primary })}
                        disabled={deletingId !== null}
                        onClick={() => void deleteItem(kind, item.id)}
                        className="inline-flex min-h-10 w-full items-center justify-center rounded-lg border border-border px-3 text-muted-foreground transition-colors hover:border-destructive/50 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50 sm:w-10 sm:px-0"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        <span className="ml-2 text-xs sm:sr-only">{t('profile.item.delete.short')}</span>
                        <span className="sr-only">{isDeleting ? t('global.state.saving') : ''}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : null}

            {open === kind ? (
              <form
                id={formId}
                className="mt-4 grid min-w-0 gap-4 rounded-xl border border-border bg-background/60 p-3 sm:p-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  void save(kind);
                }}
              >
                <div className="grid min-w-0 gap-1.5">
                  <label htmlFor={`${formId}-primary`} className="text-sm font-medium text-foreground">
                    {section.primary}
                  </label>
                  <input
                    id={`${formId}-primary`}
                    name={`${kind}-primary`}
                    autoFocus
                    required
                    maxLength={section.primaryMaxLength}
                    value={draft.primary}
                    onChange={(event) => setDraft((current) => ({ ...current, primary: event.target.value }))}
                    className="min-h-11 min-w-0 rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  />
                </div>

                <div className="grid min-w-0 gap-1.5">
                  <label htmlFor={`${formId}-secondary`} className="text-sm font-medium text-foreground">
                    {section.secondary}
                  </label>
                  <input
                    id={`${formId}-secondary`}
                    name={`${kind}-secondary`}
                    type={section.secondaryType ?? 'text'}
                    inputMode={section.secondaryType === 'url' ? 'url' : 'text'}
                    required
                    maxLength={section.secondaryMaxLength}
                    placeholder={section.secondaryType === 'url' ? 'https://example.com' : undefined}
                    value={draft.secondary}
                    onChange={(event) => setDraft((current) => ({ ...current, secondary: event.target.value }))}
                    className="min-h-11 min-w-0 rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  />
                </div>

                <div className="grid gap-1.5">
                  <label htmlFor={`${formId}-visibility`} className="text-sm font-medium text-foreground">
                    {t('visibility.label')}
                  </label>
                  <select
                    id={`${formId}-visibility`}
                    name={`${kind}-visibility`}
                    value={draft.visibility}
                    onChange={(event) => setDraft((current) => ({
                      ...current,
                      visibility: event.target.value as ProfileItemVisibility,
                    }))}
                    className="min-h-11 min-w-0 rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <option value="private">{t('visibility.private')}</option>
                    <option value="signed_in">{t('visibility.members')}</option>
                    <option value="public">{t('visibility.public')}</option>
                  </select>
                </div>

                {(kind === 'project' || kind === 'link') ? <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-border px-3 text-sm text-foreground">
                  <input
                    type="checkbox"
                    name={`${kind}-featured`}
                    checked={draft.featured}
                    onChange={(event) => setDraft((current) => ({ ...current, featured: event.target.checked }))}
                    className="h-4 w-4 accent-primary"
                  />
                  {t('profile.item.feature')}
                </label> : null}

                <div className="grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(null);
                      setDraft(DEFAULT_DRAFT);
                    }}
                    className="min-h-11 rounded-xl border border-border px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {t('global.action.cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={add.isPending || !draft.primary.trim() || !draft.secondary.trim()}
                    className="min-h-11 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {add.isPending ? t('global.state.saving') : t('global.action.save')}
                  </button>
                </div>
              </form>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
