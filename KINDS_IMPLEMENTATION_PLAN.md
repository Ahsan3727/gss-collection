# Product Kinds — Implementation Plan

Project: gss-collection (Next.js 14, MongoDB/Mongoose, Vercel)
Date: 2026-12-04
Status: **Planned — no code has been changed yet.** This plan was checked against the `gss-collection-main` zip you attached, line by line, not only against the Graphify index.

---

## 1. Summary

In the admin "Add product" page, the **Type** section has two inputs:

- **Category** — read from the database, so you can add as many as you want from `/admin/categories`.
- **Kind** — a fixed list of three values: `ring`, `bracelet`, `stone`. It is hardcoded in 12 files (see section 3), so adding a fourth kind (for example `necklace`) needs a code change and a deploy.

**Fix:** make Kind a database-backed entity, the same way Category already is. The admin gets a new **Kinds** screen. Every dropdown, validator and storefront label reads from the database instead of a hardcoded list.

Products only store the kind's slug (a string, like `cat` today), so **no data migration is needed**.

---

## 2. What "kind" does today

| Area | Behaviour |
|---|---|
| Sizes in the product form | `ring` uses the Ladies/Gents ring-size charts. `bracelet` is fixed to `adj` (Adjustable). `stone` is fixed to `one` (Single). Changing kind resets the sizes. |
| Category default | Each category has a `defaultKind`; picking a category pre-selects its kind. |
| Homepage rows | Each category has `homeKindFilter` (`all` or one kind) deciding which products its homepage row shows. |
| Shop card | `ProductCard` prints a label under the title: "925 Sterling Silver", "Natural Stone Bracelet" or "Natural Gemstone · Untreated". |
| Product page | Ring: "Select US Ring Size" + Size Guide button + size buttons. Bracelet/stone: a "Fit & Details" box with hardcoded text. Eyebrow text and trust badges also depend on kind. |

Kind is **not** used for collection pages (those filter by `cat`) and not for pricing, stock or checkout.

---

## 3. Where kind is hardcoded (verified)

| # | File | Lines | What is hardcoded |
|---|---|---|---|
| 1 | `lib/types.ts` | 6–7, 22–23, 50 | `PRODUCT_KINDS`, `HOME_KIND_FILTERS`, derived types, `z.enum(PRODUCT_KINDS)` |
| 2 | `lib/models/Product.ts` | 26, 69 | TS union + Mongoose `enum` on `kind` |
| 3 | `lib/models/Category.ts` | 11–12, 29–30 | Mongoose `enum` on `defaultKind` and `homeKindFilter` |
| 4 | `lib/product-write.ts` | 4, 8, 110 | Second copy of `KINDS`; error "Kind must be ring, bracelet, or stone." |
| 5 | `lib/category-write.ts` | 108, 111 | Validates `defaultKind` / `homeKindFilter` against the constants |
| 6 | `components/admin/ProductForm.tsx` | 16, 62–66, 76, 93–94, 242–253, 765–782, 888–930 | `Kind` type, `KINDS` options, `FIXED_SIZE` map, size UI keyed on `'ring'` / `'bracelet'` |
| 7 | `components/admin/CategoriesClient.tsx` | 50–60, 658–692 | `KIND_OPTIONS`, `HOME_FILTER_OPTIONS` |
| 8 | `app/admin/products/[id]/page.tsx` | 14, 45 | Third copy of `KINDS`; **silently turns any unknown kind into `'ring'`** |
| 9 | `lib/catalogue.ts` | 100–106 | `matchesHomeKindFilter()` |
| 10 | `components/store/ProductCard.tsx` | 24–31 | Card label by kind |
| 11 | `components/store/ProductDetailClient.tsx` | 100, 300–304, 396–442, 485–490 | `isRing`, eyebrow text, size UI, details box, trust badges |
| 12 | `app/(store)/products/[handle]/page.tsx` | 68 | `isRing` (decides whether to load the size-guide page) |

---

## 4. Target design

### 4.1 Principles

1. **Copy the Category pattern.** It already has a model, a seed-when-empty helper (`ensureCategories`), a validator (`parseCategoryWrite`), admin API routes and an admin screen. Kinds should look the same so the codebase stays consistent.
2. **Products keep a plain slug string** in `product.kind`. No ObjectId reference, same as `product.cat`.
3. **Built-in kinds are seeded** (`ring`, `bracelet`, `stone`) with their current labels, so the shop looks exactly the same after the change.
4. **Client-safe shared module.** `ProductForm` and the new admin screen run in the browser and cannot import `lib/product-write.ts` (it imports Mongoose). All shared types and helpers go in one file with no server imports.
5. **The storefront must never break because of kinds.** If the kinds lookup fails, fall back to the built-in labels.

### 4.2 Kind record

| Field | Type | Purpose |
|---|---|---|
| `slug` | string, unique, **immutable** | Stored on every product as `kind`. Lowercase `a-z 0-9 -`, 2–40 chars. `all` is reserved (it means "no filter" on the homepage). |
| `name` | string, 2–40 | Shown in dropdowns, e.g. "Ring", "Necklace". |
| `sizeMode` | `'ring-chart'` \| `'fixed'` \| `'list'` | How sizes work (see 4.4). |
| `fixedSize` | string | Used when `fixed`. `adj` shows as "Adjustable", `one` as "Single". |
| `sizes` | string[] | Used when `list`, e.g. `16, 18, 20`. |
| `cardLabel` | string, ≤ 60 | Small text under the title on shop cards. Defaults to `name`. |
| `detailLabel` | string, ≤ 80 | Small heading above the title on the product page. Empty = use `cardLabel`. |
| `detailNote` | string, ≤ 200 | Text inside the "Fit & Details" box for `fixed` kinds. |
| `sortOrder` | number | Order in dropdowns. |
| `active` | boolean | Off = hidden when creating new products. Existing products are unaffected. |
| `system` | boolean | `true` for the three built-ins. Cannot be deleted. |

### 4.3 Seeded kinds (match today's behaviour exactly)

| slug | name | sizeMode | fixedSize | cardLabel | detailLabel | detailNote |
|---|---|---|---|---|---|---|
| `ring` | Ring | `ring-chart` | — | 925 Sterling Silver | Handcrafted 925 Sterling Silver Ring | — |
| `bracelet` | Bracelet | `fixed` | `adj` | Natural Stone Bracelet | Natural Stone Bead Bracelet | Adjustable durable cord designed to fit wrists comfortably (16 cm – 20 cm). |
| `stone` | Loose stone | `fixed` | `one` | Natural Gemstone · Untreated | Natural Untreated Mineral Specimen | Type: Untreated natural mineral specimen (single piece) |

### 4.4 Size modes

- **`ring-chart`** — current ring behaviour: preset from the Ladies/Gents charts, "Use Ladies Sizes / Use Gents Sizes" buttons, Size Guide button and "Select US Ring Size" on the shop.
- **`fixed`** — one size, set automatically. Shop shows the "Fit & Details" box with `detailNote`.
- **`list`** — admin picks from a list defined on the kind (e.g. necklace lengths). All sizes are pre-selected on a new product. Shop shows size buttons under a "Select Size" heading, with no ring Size Guide.

`list` is what makes new kinds practical. Without it, only one-size kinds (earrings, pendants) could be added.

### 4.5 Rules

- **Slug cannot change after creation.** Products and the `tags` array on each product contain the slug, so a rename would need a risky bulk update. If there is a typo, delete (when unused) and recreate.
- **Delete is blocked** when the kind is built-in, used by any product, or referenced by any category's `defaultKind` / `homeKindFilter` (same idea as the existing "block deleting non-empty categories" rule).
- **Deactivate** hides the kind from new-product and category dropdowns. Existing products keep working and still show correct labels. The last active kind cannot be deactivated.
- **New product** requires an active kind. **Editing** a product whose kind was deactivated is allowed as long as the kind is unchanged.
- **Size tokens** (`fixedSize`, `sizes`) are lowercase `a-z 0-9 -`, 1–12 chars. See gotcha #1 below for why dots are forbidden.

### 4.6 How the storefront learns about a kind

`ProductCard` is used both in server pages and in client pages (Search and Wishlist fetch from APIs), so React context or props threading would not work everywhere. Instead, the server **attaches a small `kindInfo` object to each product** before returning it:

```ts
interface ProductKindInfo {
  name: string;
  cardLabel: string;
  detailLabel: string;
  detailNote: string;
  sizeMode: 'ring-chart' | 'fixed' | 'list';
}
```

Components read `product.kindInfo` and fall back to the old built-in logic when it is missing (for example in tests or if the lookup failed). `ProductCard`, `ProductGrid`, `SearchPage` and `WishlistClient` need no prop changes.

---

## 5. Implementation phases

### Phase 1 — Shared module and data layer

New files:

1. **`lib/kinds-shared.ts`** (client-safe, no Mongoose / `next/cache` imports)
   - `KIND_SIZE_MODES`, `KIND_LIMITS`, `DEFAULT_KINDS`, `DEFAULT_KIND_SLUGS`
   - Types: `KindRecord`, `KindOption` (what forms need), `ProductKindInfo`
   - Helpers: `slugifyKind`, `inferKindSlug(product)` (`product.kind`, else `stone` when `cat === 'gems'`, else `ring`), `matchesHomeKindFilter` (moved from `lib/catalogue.ts:100`, same rules: a missing kind counts as `ring`), `resolveKindInfo(product)` (uses `kindInfo`, else built-in fallback), `attachKindInfo(products, kinds)`, `presetSizesForKind(kind, ringPreset)`
2. **`lib/models/Kind.ts`** — Mongoose model with the fields in 4.2 (`slug` unique).
3. **`lib/kinds.ts`** (server)
   - `ensureKinds()` — seeds the 3 defaults when the collection is empty (same as `ensureCategories`); ignores duplicate-key errors from two requests racing.
   - `loadKinds(includeInactive)`, `getKindsWithCounts()` (product count and category count per kind, for the admin list), `loadKindsSafe()` (falls back to `DEFAULT_KINDS` on error), `withKindInfo(products)`.
4. **`lib/kind-write.ts`** — `parseKindWrite(body)`: validates name, slug, size mode, `fixedSize` / `sizes` for the chosen mode, label lengths, sort order, active. Returns `{ data } | { error }` like the other `*-write.ts` files. Re-exports `KIND_LIMITS` and `slugifyKind` for the admin screen.

Edited files:

5. **`lib/models/Product.ts`** (26, 69) and **`lib/models/Category.ts`** (11–12, 29–30): remove the three-value enums; keep `String` with the same defaults.
6. **`lib/types.ts`**: keep `PRODUCT_KINDS` / `HOME_KIND_FILTERS` as "built-in defaults", change `ProductKind` and `HomeKindFilter` to `string`, change line 50 to `z.string().optional()`, add optional `kindInfo` to `ProductRecordSchema`.
7. **`lib/product-write.ts`**: delete the duplicate `KINDS` and `ProductKind` (lines 4, 8). `parseProductWrite(body, validKinds = DEFAULT_KIND_SLUGS)`; error becomes "Kind must be one of: …".
8. **`lib/category-write.ts`** (108, 111): `parseCategoryWrite(body, validKinds = PRODUCT_KINDS)`. The second argument must stay **optional** because the existing unit test calls it with one argument (`tests/unit/helpers.test.ts:239`).

Done when: the project type-checks and the existing unit tests still pass.

### Phase 2 — API

1. **`app/api/admin/kinds/route.ts`** — `GET` (list with counts), `POST` (create, 409 on duplicate slug, `system: false`).
2. **`app/api/admin/kinds/[slug]/route.ts`** — `PATCH` (slug taken from the URL and forced into the parsed body, so a payload without `slug` cannot change it), `DELETE` (rules in 4.5).
   Use the same admin guard, JSON parsing and audit-log calls the categories routes use (`kind_create`, `kind_update`, `kind_delete`).
3. **`app/api/products/route.ts`** (POST) and **`app/api/products/[id]/route.ts`** (PATCH): after `ensureCategories()` (lines 86 / 56), load kinds, call `parseProductWrite(body, slugs)`, then enforce "active kind" (POST) or "active or unchanged" (PATCH). Return 400 with a clear message.
4. **`app/api/admin/categories/route.ts`** and **`[slug]/route.ts`**: pass the kind slugs to `parseCategoryWrite`.
5. **Cache invalidation** on every kind write: `revalidateTag('products')`, `revalidateTag('categories')`, `revalidateTag('kinds')`, `revalidatePath('/')`, and the layout path, because shop cards and homepage rows now show kind labels.

Done when: API tests (Phase 5) pass; creating a product with a new kind returns 201; an unknown kind returns 400.

### Phase 3 — Admin UI

1. **`app/admin/kinds/page.tsx`** + **`components/admin/KindsClient.tsx`** — list on the left (name, slug, sizing summary, product count, "Built-in" / "Hidden" badges), editor on the right (same layout and unsaved-changes handling as `CategoriesClient`). Editor fields: name, slug (locked when editing), sizing mode, fixed size or size list (depending on mode), card label, product-page label, details note, order, active. Show a warning when changing sizing mode on a kind that already has products ("Existing products keep their saved sizes").
2. **`components/admin/AdminNav.tsx`** — add `{ href: '/admin/kinds', label: 'Kinds' }` **right after Products** (gotcha #2).
3. **`components/admin/ProductForm.tsx`**
   - Remove `Kind` type, `KINDS`, `FIXED_SIZE` (lines 16, 62, 76). New optional `kinds` prop; falls back to `DEFAULT_KINDS`.
   - `blankValues`, `changeCat`, `changeKind` (93–94, 242–253) use `presetSizesForKind`.
   - Kind select (765–782) is built from the prop and gets a "Manage kinds" link, like the category field. Keep the label text `Kind *`.
   - Size section (888–930) switches on `sizeMode`: ring-chart (current UI), list (toggle chips from the kind's sizes), fixed (info text).
   - Add the product's current kind to the options if it is missing, as the form already does for categories.
4. **`app/admin/products/new/page.tsx`** and **`[id]/page.tsx`** — load kinds and pass them in. On the edit page, delete the local `KINDS` (14) and the silent fallback (45); use `inferKindSlug` and include the product's kind even if inactive.
5. **`components/admin/CategoriesClient.tsx`** (50–60, 658–692) — build the "Default Article Type" and homepage-filter dropdowns from a `kinds` prop; **`app/admin/categories/page.tsx`** loads and passes them.

Done when: an admin can create "Necklace" on `/admin/kinds`, then see it in the product form and the category form without a deploy.

### Phase 4 — Storefront

1. **`lib/catalogue.ts`** — import `matchesHomeKindFilter` from the shared file; attach `kindInfo` in `getHomeCategoryShowcases`, `getCollectionProducts`, `getProductByHandle`, `getRelatedProducts`, `getHomeFeaturedProducts`. Inside the `unstable_cache` callbacks call `loadKindsSafe()` directly rather than another cached function (gotcha #5).
2. **`app/api/search/route.ts`** (the `.select` on line 43 already includes `kind`) and the public `GET /api/products` (used by the Wishlist via `?handles=`) — attach `kindInfo` to results.
3. **`ProductCard.tsx`** (24–31) — `resolveKindInfo(product).cardLabel`.
4. **`ProductDetailClient.tsx`** — replace `isRing` (100) and the four `kind === 'stone' || cat === 'gems'` checks (300, 432, 485, 490): eyebrow = `detailLabel || cardLabel`; size heading and buttons by `sizeMode`; Size Guide button only for `ring-chart`; details box shows `detailNote` (the stone-only Mohs/weight lines stay for slug `stone`).
5. **`app/(store)/products/[handle]/page.tsx`** (68) — load the size-guide page only when `sizeMode === 'ring-chart'`.

Done when: the shop looks identical for ring/bracelet/stone products, and a "Necklace" product shows its own label and size buttons.

### Phase 5 — Tests

CI runs `typecheck`, `lint` (`no-explicit-any` is an error), `test:coverage` (**80% line threshold** on `lib/**` and `app/api/**`) and Playwright e2e, so new code needs tests.

- **`tests/unit/kinds.test.ts`** — `parseKindWrite` (each mode, bad slug, reserved `all`, size tokens with `.` or spaces, limits), `parseProductWrite` and `parseCategoryWrite` with a custom `validKinds`, `matchesHomeKindFilter` (including missing kind = ring), `resolveKindInfo` fallbacks, `presetSizesForKind`, and a check that `PRODUCT_KINDS` equals `DEFAULT_KIND_SLUGS`.
- **`tests/integration/kinds.test.ts`** — same setup as `catalogue-admin.test.ts`; clear the `Kind` collection in `beforeEach`. Cover: list seeds 3 kinds; create `necklace`; duplicate slug = 409; create a product with it = 201 and `kindInfo` appears on `getProductByHandle`; deactivate then create = 400 but edit unchanged = 200; delete blocked while a product or category uses it; delete works once free; built-ins cannot be deleted; PATCH cannot change the slug.
- **Keep existing tests green:** `catalogue-admin.test.ts` and `orders.test.ts` create products with `kind: 'ring'` / `'bracelet'` without creating kinds first. This works because `ensureKinds()` seeds on first use.
- **E2E (optional, recommended):** one scenario in `tests/e2e/store.spec.ts` that creates a kind, a product with it, and checks the card label.

---

## 6. Gotchas found in the code

1. **Mongoose Map keys cannot contain `.`** — `Product.inventory` and `stoneDeltas` are Maps, and stock keys are built as `stone:size`. A size such as `5.5` would crash on save. Hence size tokens are limited to `a-z 0-9 -`. (Today's `SIZE_MM` sizes are whole numbers, so nothing breaks yet.)
2. **Mobile admin nav** — `primaryMobileLinks = links.slice(0, 4)` in `AdminNav.tsx`. Inserting "Kinds" before Products would push Products out of the bottom tabs. Insert after Products.
3. **E2E depends on exact UI text** — `tests/e2e/store.spec.ts:298` selects the label `/Default Article Type/` and the option value `bracelet`. Keep that label and keep option values equal to slugs. The e2e also clicks a "Size Guide" button on ring products.
4. **`ProductForm` is a client component**, so the shared module must not import Mongoose.
5. **Cache behaviour** — `vitest.setup.ts` replaces `unstable_cache` with a pass-through, so tests will not reveal nested-cache problems in production. Avoid calling one cached function from inside another; use the plain loader inside `catalogue.ts` callbacks and rely on tag revalidation (`products`) when kinds change.
6. **Duplicate definitions** — `ProductKind` is defined in both `lib/types.ts:22` and `lib/product-write.ts:8`, and `KINDS` three times. Collapse them so there is one source.
7. **Silent data change** — `app/admin/products/[id]/page.tsx:45` converts an unknown kind to `ring` on load, so saving the form would overwrite the product's kind. Must be removed or custom kinds will be corrupted by editing.
8. **Seed data and scripts** (`data/seed.ts`, `scripts/run_e2e.ts`) write products with built-in kinds directly. That is fine because the built-ins are seeded lazily by `ensureKinds()`.

---

## 7. Behaviour changes to expect

- **Products in the `gems` category with kind `bracelet`** currently get the *gemstone* card label and trust badges, because the code checks `kind === 'stone' || cat === 'gems'`. After the change, kind alone decides, so such a bracelet shows "Natural Stone Bracelet" and "Guaranteed 925 Silver". This looks like a latent bug today, but it is a visible change for any such products. Products with **no** kind stored still follow the old inference (`gems` → stone, otherwise ring).
- Wording of two admin messages changes slightly ("Bracelet items are sold in one adjustable size." instead of "Bracelets are sold in one adjustable size.") and the homepage-filter labels become "<Name> only".

---

## 8. Rollout and rollback

**Rollout**

1. Deploy once. The change is additive: the `kinds` collection is created and seeded the first time any code calls `ensureKinds()`. No migration script is required.
2. Optional pre-check: `db.products.distinct('kind')` should only return `ring`, `bracelet`, `stone` (and nothing unexpected).
3. Open `/admin/kinds`, confirm the three built-ins appear, then add the new kind.

**Rollback**

Reverting the code is safe for existing products. The one catch: once custom-kind products exist, the *old* code still has the Mongoose `enum`, so saving those products would fail and their shop pages would use the ring/bracelet fallback. If you roll back, archive or re-kind those products first.

---

## 9. Decisions needed from you

1. **Name in the admin** — "Kinds" (matches the current "Kind *" field) or "Product Types". The category form already says "Default Article Type". Recommended: **Kinds**.
2. **Include the `list` size mode now?** Recommended: **yes** — it is a small addition and it is what makes necklaces, anklets, etc. possible.
3. **Slug locked after creation?** Recommended: **yes** (see 4.5).
4. **Accept the `gems` + bracelet behaviour fix** (section 7)? Recommended: **yes**.

---

## 10. Manual QA checklist

- [ ] `/admin/kinds` lists Ring, Bracelet, Loose stone as built-in; delete is disabled for them.
- [ ] Create "Necklace" (`list`, sizes `16, 18, 20`); it appears in the product form's Kind dropdown and in the category form.
- [ ] New product with Necklace: sizes 16/18/20 are pre-selected; stock table has a row per stone × size; save succeeds.
- [ ] Shop card and product page show the Necklace labels and size buttons; no Size Guide button.
- [ ] Ring, bracelet and stone products look exactly as before.
- [ ] Deactivate Necklace: it disappears from new-product dropdowns; an existing Necklace product still opens, edits and saves.
- [ ] Delete Necklace while a product uses it → blocked with a clear message; after reassigning, delete works.
- [ ] Category "Default Article Type" and homepage filter list the new kind; a category filtered to Necklace shows only necklaces on the homepage.
- [ ] Search and Wishlist show the right card label for a Necklace.
- [ ] Mobile admin nav still shows Dashboard, Orders, Categories, Products as the bottom tabs; Kinds is under "More".

---

## 11. Effort

Roughly **1–1.5 working days** for one developer: Phase 1–2 about half a day, Phase 3 about half a day, Phase 4–5 about half a day. The admin screen (`KindsClient.tsx`) and the `ProductForm` size section are the two largest pieces.

---

## 12. File inventory

**New (8):** `lib/kinds-shared.ts`, `lib/kinds.ts`, `lib/kind-write.ts`, `lib/models/Kind.ts`, `app/api/admin/kinds/route.ts`, `app/api/admin/kinds/[slug]/route.ts`, `app/admin/kinds/page.tsx`, `components/admin/KindsClient.tsx`
**New tests (2):** `tests/unit/kinds.test.ts`, `tests/integration/kinds.test.ts`

**Edited (~20):** `lib/types.ts`, `lib/models/Product.ts`, `lib/models/Category.ts`, `lib/product-write.ts`, `lib/category-write.ts`, `lib/catalogue.ts`, `app/api/products/route.ts`, `app/api/products/[id]/route.ts`, `app/api/admin/categories/route.ts`, `app/api/admin/categories/[slug]/route.ts`, `app/api/search/route.ts`, `app/admin/products/new/page.tsx`, `app/admin/products/[id]/page.tsx`, `app/admin/categories/page.tsx`, `components/admin/ProductForm.tsx`, `components/admin/CategoriesClient.tsx`, `components/admin/AdminNav.tsx`, `components/store/ProductCard.tsx`, `components/store/ProductDetailClient.tsx`, `app/(store)/products/[handle]/page.tsx`
