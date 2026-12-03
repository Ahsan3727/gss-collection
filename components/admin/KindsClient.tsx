'use client';

import { useEffect, useRef, useState } from 'react';
import ConfirmDialog from '@/components/admin/ConfirmDialog';
import {
  formatSizeTokenLabel,
  KIND_LIMITS,
  KIND_SIZE_MODES,
  slugifyKind,
  type KindRecord,
  type KindSizeMode,
} from '@/lib/kinds-shared';

interface FormValues {
  name: string;
  slug: string;
  sizeMode: KindSizeMode;
  fixedSize: string;
  sizesInput: string;
  cardLabel: string;
  detailLabel: string;
  detailNote: string;
  sortOrder: number;
  active: boolean;
}

const BLANK: FormValues = {
  name: '',
  slug: '',
  sizeMode: 'list',
  fixedSize: 'one',
  sizesInput: '',
  cardLabel: '',
  detailLabel: '',
  detailNote: '',
  sortOrder: 0,
  active: true,
};

const SIZE_MODE_OPTIONS: { value: KindSizeMode; label: string; hint: string }[] = [
  {
    value: 'ring-chart',
    label: 'Ring size chart (Ladies & Gents presets)',
    hint: 'Shows Ladies & Gents ring presets and opens the Size Guide modal on products.',
  },
  {
    value: 'list',
    label: 'Size list (pick from custom sizes)',
    hint: 'Admin toggles sizes defined below (e.g. necklace lengths 16, 18, 20); shop shows size buttons.',
  },
  {
    value: 'fixed',
    label: 'Single fixed size (no size picker)',
    hint: 'Assigns one fixed size token automatically; shop shows Fit & Details note instead of size buttons.',
  },
];

const labelClass = 'block uppercase tracking-wider font-semibold text-ink mb-1';
const inputClass =
  'w-full min-w-0 px-3 py-2 min-h-[44px] border border-line text-base md:text-sm bg-white focus:outline-none focus:border-ink';
const cardClass = 'bg-white border border-line shadow-sm';
const cardTitleClass = 'font-display text-xl font-normal text-ink';

function toValues(kind: KindRecord): FormValues {
  return {
    name: kind.name,
    slug: kind.slug,
    sizeMode: KIND_SIZE_MODES.includes(kind.sizeMode) ? kind.sizeMode : 'fixed',
    fixedSize: kind.fixedSize || 'one',
    sizesInput: Array.isArray(kind.sizes) ? kind.sizes.join(', ') : '',
    cardLabel: kind.cardLabel || '',
    detailLabel: kind.detailLabel || '',
    detailNote: kind.detailNote || '',
    sortOrder: Number.isFinite(kind.sortOrder) ? kind.sortOrder : 0,
    active: kind.active ?? true,
  };
}

function sortKinds(list: KindRecord[]): KindRecord[] {
  return [...list].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
}

function summarizeSizing(kind: KindRecord): string {
  if (kind.sizeMode === 'ring-chart') return 'Ring chart';
  if (kind.sizeMode === 'list') {
    return kind.sizes.length ? `Sizes: ${kind.sizes.join(', ')}` : 'Size list';
  }
  return `Fixed: ${formatSizeTokenLabel(kind.fixedSize || 'one')}`;
}

export default function KindsClient({ initialKinds }: { initialKinds: KindRecord[] }) {
  const [kinds, setKinds] = useState<KindRecord[]>(() => sortKinds(initialKinds));
  const [mode, setMode] = useState<'none' | 'new' | 'edit'>('none');
  const [activeSlug, setActiveSlug] = useState('');
  const [values, setValues] = useState<FormValues>(BLANK);
  const [saved, setSaved] = useState<FormValues>(BLANK);
  const [slugTouched, setSlugTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => void;
  } | null>(null);

  const editorRef = useRef<HTMLDivElement>(null);
  const scrollPending = useRef(false);

  const isNew = mode === 'new';
  const isEdit = mode === 'edit';
  const dirty = mode !== 'none' && JSON.stringify(values) !== JSON.stringify(saved);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  useEffect(() => {
    if (!scrollPending.current) return;
    scrollPending.current = false;
    if (window.innerWidth < 1024) editorRef.current?.scrollIntoView({ block: 'start' });
  }, [mode, activeSlug]);

  const runIfClean = (action: () => void) => {
    if (!dirty) {
      action();
      return;
    }
    setConfirmState({
      title: 'Discard unsaved changes?',
      description: 'You have unsaved product kind changes. Leaving will discard them.',
      confirmLabel: 'Discard',
      onConfirm: action,
    });
  };

  const openKind = (kind: KindRecord) => {
    if (isEdit && activeSlug === kind.slug) return;
    runIfClean(() => {
      const next = toValues(kind);
      setMode('edit');
      setActiveSlug(kind.slug);
      setValues(next);
      setSaved(next);
      setSlugTouched(true);
      setError('');
      setMessage('');
      scrollPending.current = true;
    });
  };

  const openNew = () => {
    if (isNew && !dirty) {
      if (window.innerWidth < 1024) editorRef.current?.scrollIntoView({ block: 'start' });
      return;
    }
    runIfClean(() => {
      const nextSort = kinds.reduce((max, k) => Math.max(max, Number(k.sortOrder) || 0), 0) + 1;
      const blank = { ...BLANK, sortOrder: nextSort };
      setMode('new');
      setActiveSlug('');
      setValues(blank);
      setSaved(blank);
      setSlugTouched(false);
      setError('');
      setMessage('');
      scrollPending.current = true;
    });
  };

  const closeEditor = () => {
    runIfClean(() => {
      setMode('none');
      setActiveSlug('');
      setValues(BLANK);
      setSaved(BLANK);
      setError('');
      setMessage('');
    });
  };

  const effectiveSlug = isEdit ? activeSlug : slugifyKind(values.slug || values.name);
  const activeRecord = isEdit ? kinds.find((k) => k.slug === activeSlug) : undefined;
  const previewListSizes = values.sizesInput
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || mode === 'none') return;

    setError('');
    setMessage('');

    const trimmedName = values.name.trim();
    if (trimmedName.length < KIND_LIMITS.nameMin) {
      setError(`Kind name must be at least ${KIND_LIMITS.nameMin} characters.`);
      return;
    }
    if (!effectiveSlug || effectiveSlug.length < KIND_LIMITS.slugMin) {
      setError('Enter a valid identifier (at least 2 lowercase letters or numbers).');
      return;
    }
    if (values.sizeMode === 'fixed' && !values.fixedSize.trim()) {
      setError('Enter a fixed size token (for example: adj or one).');
      return;
    }
    if (values.sizeMode === 'list' && previewListSizes.length === 0) {
      setError('Enter at least one size option (comma-separated, e.g. 16, 18, 20).');
      return;
    }

    setSaving(true);
    try {
      const url = isNew
        ? '/api/admin/kinds'
        : `/api/admin/kinds/${encodeURIComponent(activeSlug)}`;
      const res = await fetch(url, {
        method: isNew ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          slug: effectiveSlug,
          sizeMode: values.sizeMode,
          fixedSize: values.sizeMode === 'fixed' ? values.fixedSize.trim() : '',
          sizes: values.sizeMode === 'list' ? values.sizesInput : [],
          cardLabel: values.cardLabel.trim(),
          detailLabel: values.detailLabel.trim(),
          detailNote: values.detailNote.trim(),
          sortOrder: Number(values.sortOrder) || 0,
          active: values.active,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.kind) {
        throw new Error(data.error || 'Could not save product kind.');
      }

      const record = data.kind as KindRecord;
      setKinds((curr) =>
        sortKinds(
          isNew
            ? [...curr.filter((k) => k.slug !== record.slug), record]
            : curr.map((k) => (k.slug === activeSlug ? record : k))
        )
      );

      const next = toValues(record);
      setMode('edit');
      setActiveSlug(record.slug);
      setValues(next);
      setSaved(next);
      setSlugTouched(true);
      setMessage(
        isNew
          ? `Kind "${record.name}" created and ready in product & category forms.`
          : 'Product kind updated and storefront cache refreshed.'
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save product kind.');
    } finally {
      setSaving(false);
    }
  };

  const performDelete = async () => {
    if (!isEdit || !activeSlug || saving) return;
    setError('');
    setMessage('');
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/kinds/${encodeURIComponent(activeSlug)}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not delete kind.');

      setKinds((curr) => curr.filter((k) => k.slug !== activeSlug));
      setMode('none');
      setActiveSlug('');
      setValues(BLANK);
      setSaved(BLANK);
      setMessage('Product kind deleted.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not delete kind.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Kinds List */}
      <aside className={`lg:col-span-5 ${cardClass}`} aria-label="Product kinds list">
        <div className="flex items-center justify-between gap-3 p-4 border-b border-line">
          <h2 className={cardTitleClass}>All kinds ({kinds.length})</h2>
          <button
            type="button"
            onClick={openNew}
            className="bg-ink text-white px-4 min-h-[44px] text-xs uppercase tracking-wider font-semibold hover:bg-neutral-800 transition whitespace-nowrap"
          >
            Add kind
          </button>
        </div>

        <ul className="divide-y divide-line">
          {kinds.map((kind) => {
            const selected = isEdit && activeSlug === kind.slug;
            const prodCount = kind.productCount ?? 0;
            const catCount = kind.categoryCount ?? 0;
            return (
              <li
                key={kind.slug}
                className={`p-4 border-l-2 ${
                  selected ? 'bg-ground border-ink' : 'border-transparent'
                }`}
              >
                <button
                  type="button"
                  onClick={() => openKind(kind)}
                  aria-current={selected ? 'true' : undefined}
                  className="w-full text-left min-h-[44px] group"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-medium text-sm text-ink group-hover:underline truncate">
                      {kind.name}
                    </span>
                    <span className="text-xs font-semibold text-ink-2 shrink-0">
                      {prodCount} {prodCount === 1 ? 'article' : 'articles'}
                    </span>
                  </div>
                  <span className="block text-xs font-mono text-ink-2 truncate mt-0.5">
                    {kind.slug}
                    {catCount > 0 ? ` · ${catCount} ${catCount === 1 ? 'category' : 'categories'}` : ''}
                  </span>
                  <div className="flex flex-wrap gap-1.5 mt-2 text-xs">
                    <span className="px-2 py-0.5 bg-ground border border-line text-ink font-medium">
                      {summarizeSizing(kind)}
                    </span>
                    {kind.system && (
                      <span className="px-2 py-0.5 bg-neutral-900 text-white font-semibold uppercase">
                        Built-in
                      </span>
                    )}
                    {!kind.active && (
                      <span className="px-2 py-0.5 bg-neutral-200 text-ink-2 font-semibold uppercase">
                        Hidden
                      </span>
                    )}
                    <span className="px-2 py-0.5 bg-ground border border-line text-ink-2 uppercase">
                      Order {kind.sortOrder}
                    </span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      {/* Editor */}
      <div ref={editorRef} className="lg:col-span-7 scroll-mt-28">
        {mode === 'none' ? (
          <div className={`${cardClass} p-6 md:p-8`}>
            <h2 className={`${cardTitleClass} mb-2`}>Edit or add a product kind</h2>
            <p className="text-xs text-ink-2 leading-relaxed max-w-lg mb-4">
              Product kinds control how sizes work on new products (ring size charts, custom lists like
              necklace lengths, or fixed single-size pieces) and the labels displayed on shop cards and
              product pages.
            </p>
            {message && (
              <p
                role="status"
                className="text-xs font-semibold text-emerald-800 bg-emerald-50 p-3 border border-emerald-200"
              >
                {message}
              </p>
            )}
          </div>
        ) : (
          <form onSubmit={handleSave} noValidate className={`${cardClass} p-5 md:p-6 text-xs`}>
            <div className="flex flex-wrap items-baseline justify-between gap-3 pb-2 mb-4 border-b border-line">
              <h2 className={cardTitleClass}>
                {isNew ? 'New Product Kind' : `Edit: ${saved.name}`}
                {dirty && (
                  <span className="ml-3 text-xs font-sans font-semibold text-amber-800">
                    Unsaved changes
                  </span>
                )}
              </h2>
              {isEdit && activeRecord?.system && (
                <span className="px-2 py-0.5 bg-neutral-900 text-white font-semibold uppercase">
                  Built-in
                </span>
              )}
            </div>

            {error && (
              <p role="alert" className="mb-4 text-xs text-red-700 bg-red-50 p-3 border border-red-200">
                {error}
              </p>
            )}
            {message && (
              <p
                role="status"
                className="mb-4 text-xs font-semibold text-emerald-800 bg-emerald-50 p-3 border border-emerald-200"
              >
                {message}
              </p>
            )}

            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="kind-name" className={labelClass}>
                    Name *
                  </label>
                  <input
                    id="kind-name"
                    type="text"
                    maxLength={KIND_LIMITS.nameMax}
                    value={values.name}
                    onChange={(e) => {
                      const nextName = e.target.value;
                      setValues((v) => ({
                        ...v,
                        name: nextName,
                        slug: isEdit || slugTouched ? v.slug : slugifyKind(nextName),
                      }));
                    }}
                    placeholder="e.g. Necklace"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="kind-slug" className={labelClass}>
                    Identifier (Slug) *
                  </label>
                  <input
                    id="kind-slug"
                    type="text"
                    readOnly={isEdit}
                    maxLength={KIND_LIMITS.slugMax}
                    value={values.slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setValues((v) => ({ ...v, slug: e.target.value }));
                    }}
                    onBlur={() => {
                      if (!isEdit) {
                        setValues((v) => ({ ...v, slug: slugifyKind(v.slug || v.name) }));
                      }
                    }}
                    placeholder="e.g. necklace"
                    className={`${inputClass} font-mono ${isEdit ? 'bg-ground text-ink-2' : ''}`}
                  />
                  <p className="text-xs text-ink-2 mt-1">
                    {isEdit
                      ? 'Identifiers cannot be changed once created because products store them.'
                      : 'Lowercase letters, numbers, and hyphens only.'}
                  </p>
                </div>
              </div>

              <div>
                <label htmlFor="kind-size-mode" className={labelClass}>
                  Sizing Mode *
                </label>
                <select
                  id="kind-size-mode"
                  value={values.sizeMode}
                  onChange={(e) =>
                    setValues((v) => ({ ...v, sizeMode: e.target.value as KindSizeMode }))
                  }
                  className={inputClass}
                >
                  {SIZE_MODE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-ink-2 mt-1">
                  {SIZE_MODE_OPTIONS.find((opt) => opt.value === values.sizeMode)?.hint}
                </p>
                {isEdit &&
                  (activeRecord?.productCount ?? 0) > 0 &&
                  values.sizeMode !== saved.sizeMode && (
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 p-2 mt-2">
                      Existing products keep their saved sizes until you edit and save each product.
                    </p>
                  )}
              </div>

              {values.sizeMode === 'fixed' && (
                <div>
                  <label htmlFor="kind-fixed-size" className={labelClass}>
                    Fixed Size Token *
                  </label>
                  <input
                    id="kind-fixed-size"
                    type="text"
                    maxLength={KIND_LIMITS.fixedSizeMax}
                    value={values.fixedSize}
                    onChange={(e) => setValues((v) => ({ ...v, fixedSize: e.target.value }))}
                    placeholder="adj or one"
                    className={`${inputClass} font-mono`}
                  />
                  <p className="text-xs text-ink-2 mt-1">
                    Displays as:{' '}
                    <span className="font-semibold text-ink">
                      {formatSizeTokenLabel(values.fixedSize || 'one')}
                    </span>{' '}
                    (letters, numbers, hyphens only — no dots or spaces).
                  </p>
                </div>
              )}

              {values.sizeMode === 'list' && (
                <div>
                  <label htmlFor="kind-sizes-input" className={labelClass}>
                    Size Options (comma-separated) *
                  </label>
                  <input
                    id="kind-sizes-input"
                    type="text"
                    value={values.sizesInput}
                    onChange={(e) => setValues((v) => ({ ...v, sizesInput: e.target.value }))}
                    placeholder="16, 18, 20"
                    className={inputClass}
                  />
                  <p className="text-xs text-ink-2 mt-1">
                    Up to {KIND_LIMITS.maxSizes} sizes, using letters, numbers, and hyphens only (no spaces or dots).
                  </p>
                  {previewListSizes.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {previewListSizes.map((tok, idx) => (
                        <span
                          key={`${tok}-${idx}`}
                          className="px-2.5 py-1 border border-line bg-ground text-ink font-semibold"
                        >
                          {tok}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="kind-card-label" className={labelClass}>
                    Shop Card Label
                  </label>
                  <input
                    id="kind-card-label"
                    type="text"
                    maxLength={KIND_LIMITS.cardLabelMax}
                    value={values.cardLabel}
                    onChange={(e) => setValues((v) => ({ ...v, cardLabel: e.target.value }))}
                    placeholder={values.name.trim() || 'Defaults to kind name'}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="kind-detail-label" className={labelClass}>
                    Product Page Label
                  </label>
                  <input
                    id="kind-detail-label"
                    type="text"
                    maxLength={KIND_LIMITS.detailLabelMax}
                    value={values.detailLabel}
                    onChange={(e) => setValues((v) => ({ ...v, detailLabel: e.target.value }))}
                    placeholder="Defaults to shop card label"
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="kind-detail-note" className={labelClass}>
                  Fit &amp; Details Note
                </label>
                <textarea
                  id="kind-detail-note"
                  rows={2}
                  maxLength={KIND_LIMITS.detailNoteMax}
                  value={values.detailNote}
                  onChange={(e) => setValues((v) => ({ ...v, detailNote: e.target.value }))}
                  placeholder="Shown on fixed-size product pages (e.g. Adjustable cord fits 16 cm – 20 cm)."
                  className={`${inputClass} resize-y`}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-line items-end">
                <div>
                  <label htmlFor="kind-sort" className={labelClass}>
                    Display Order
                  </label>
                  <input
                    id="kind-sort"
                    type="number"
                    inputMode="numeric"
                    value={values.sortOrder}
                    onChange={(e) =>
                      setValues((v) => ({ ...v, sortOrder: Number(e.target.value) || 0 }))
                    }
                    className={inputClass}
                  />
                </div>

                <label className="flex items-center gap-2.5 cursor-pointer min-h-[44px]">
                  <input
                    id="kind-active"
                    type="checkbox"
                    checked={values.active}
                    onChange={(e) => setValues((v) => ({ ...v, active: e.target.checked }))}
                    className="w-4 h-4 accent-ink"
                  />
                  <span className="font-medium text-ink">Active for new products &amp; categories</span>
                </label>
              </div>
            </div>

            <div className="mt-6 pt-5 border-t border-line flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={saving}
                className="bg-ink text-white px-7 min-h-[44px] py-2.5 uppercase tracking-wider font-semibold hover:bg-neutral-800 disabled:opacity-40 transition"
              >
                {saving ? 'Saving...' : isNew ? 'Create Kind' : 'Save Changes'}
              </button>

              {isEdit && (
                <button
                  type="button"
                  disabled={saving || Boolean(activeRecord?.system)}
                  title={
                    activeRecord?.system
                      ? 'Built-in kinds cannot be deleted.'
                      : 'Delete product kind'
                  }
                  onClick={() =>
                    setConfirmState({
                      title: `Delete "${activeRecord?.name || activeSlug}"?`,
                      description:
                        (activeRecord?.productCount ?? 0) > 0 || (activeRecord?.categoryCount ?? 0) > 0
                          ? `Deletion is blocked while used by ${activeRecord?.productCount ?? 0} product(s) or ${activeRecord?.categoryCount ?? 0} category reference(s).`
                          : 'This permanently removes the product kind.',
                      confirmLabel: 'Delete Kind',
                      onConfirm: () => {
                        void performDelete();
                      },
                    })
                  }
                  className="px-4 min-h-[44px] border border-line text-red-700 hover:border-red-700 uppercase tracking-wider font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Delete
                </button>
              )}

              <button
                type="button"
                disabled={saving}
                onClick={closeEditor}
                className="sm:ml-auto min-h-[44px] px-2 text-ink-2 hover:text-ink underline uppercase tracking-wider font-semibold"
              >
                {isNew ? 'Cancel' : 'Close'}
              </button>
            </div>
          </form>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirmState)}
        onOpenChange={(open) => {
          if (!open) setConfirmState(null);
        }}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        destructive
        onConfirm={() => confirmState?.onConfirm()}
      />
    </div>
  );
}
