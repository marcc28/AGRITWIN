# The provider area

Related work: #358, #359, #360, #361 and #362. It depends on #353 (choose the
account type when signing up).

## Why

A provider sells products in the AgriTwin market. They do not grow a garden in
the app, so they only need the market and a place to manage their own
products.

## Account types

| Account type      | Garden screens | Buys in the market | Manages own products                                  |
| ----------------- | -------------- | ------------------ | ----------------------------------------------------- |
| `client`          | Yes            | Yes                | No                                                    |
| `provider`        | No             | No                 | Yes, in the provider area                             |
| `client_provider` | Yes            | Yes                | Yes, with the same product rules (the button is #363) |

A provider and a client-provider have a row in `providers` (tax id, business
name and the other business data), created when they sign up (#353).

A client-provider manages their products on `/market/product_manager`, with the
same rules as a provider.

## What a provider sees

After login a provider lands on the market (`/provider/market`). The provider
area has two tabs and the app header.

| Screen                                                    | What it shows                                                                                                                                                                                                                                                         |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Market (`/provider/market`)                               | Every product on sale, including the products of other providers. There is no buy button and no basket. A product opens its full card (photo, price, stock and description) without the order, basket or payment.                                                     |
| My products (`/provider/products`)                        | Only this provider's products, on sale or withdrawn. Create, edit, withdraw and publish again. An empty list shows an empty state with a create button. The Total, On sale and Withdrawn cards filter the list; pressing the selected card again shows every product. |
| Product form (`/market/add-product`, `/market/edit/[id]`) | Create or edit one product. Each wrong required field shows its error under it, with a red border and a warning icon, and the page scrolls to the first one. The optional fields are marked as optional.                                                              |
| Profile (`/profile`, from the header)                     | Name, email, password, language and log out, as for the other accounts. The garden (weather) alerts are not shown.                                                                                                                                                    |

A provider does not see the garden, the calendar, the diagnosis, the devices or
the other client screens. If the app opens one of them (for example a saved
link), it goes back to the market. The rule is in `isProviderRoute`
(`agritwin-app/src/services/accountType.ts`) and is checked in the root layout
and after login.

All the texts are in Catalan, Spanish, English and Italian.

## A product

| Field          | Form name       | Required | Rule                                                                 |
| -------------- | --------------- | -------- | -------------------------------------------------------------------- |
| Photo          | `images`        | Yes      | At least one. JPEG, PNG or WebP, 5 MB at most each.                  |
| Name           | `product`       | Yes      | Not blank, 255 characters at most.                                   |
| Price          | `price`         | Yes      | Greater than 0.                                                      |
| Price per kilo | `price_per_kg`  | Yes      | Greater than 0.                                                      |
| Units          | `left_units`    | Yes      | A whole number, 0 or more.                                           |
| Technical name | `tecnical_name` | No       | An empty value is stored as empty (`NULL`).                          |
| Description    | `description`   | No       | 2000 characters at most. An empty value is stored as empty (`NULL`). |

The photos are uploaded before the product is saved, so a product is never
stored without a photo. If a photo upload or the save fails, the photos already
uploaded by that request are removed from Storage. On edit, the current photo stays if no new photo is
chosen, and the last photo cannot be removed without adding a new one.

A product remembers its owner in `conte_mercat.created_by`.

## Who can change a product

| Who                                 | Create                                    | Edit or withdraw                          |
| ----------------------------------- | ----------------------------------------- | ----------------------------------------- |
| The provider who owns it            | Yes                                       | Yes                                       |
| A client-provider who owns it       | Yes                                       | Yes                                       |
| Another provider or client-provider | -                                         | No: `403` with `PRODUCT_NOT_OWNED`        |
| A client                            | No: `403` with `PRODUCT_MANAGER_REQUIRED` | No: `403` with `PRODUCT_MANAGER_REQUIRED` |

A product that does not exist answers `404` with `PRODUCT_NOT_FOUND`. The app
shows every code in the user's language.

## Withdraw hides, it does not delete

Withdrawing a product sets `conte_mercat.is_hidden` to `true`. The row is kept,
so baskets and payments that point to it still find it.

- A withdrawn product is absent from the market list, the search, the count
  and the product page, for every account type, also for its owner.
- The owner still sees it in "My products", marked as withdrawn, and can open
  it in the edit form and publish it again.
- A basket that contains it cannot be paid: the payment rejects hidden
  products.

The app asks for confirmation before withdrawing.

## The market cache

The app keeps the market in the shared cache (#214). After a product is
created, edited, withdrawn or published again, the API functions in
`agritwin-app/src/services/api_market.ts` call `invalidateMarket()`
(`services/cacheInvalidation.ts`). The market then reloads at once, also when
its tab is already open, so a new product appears and a withdrawn product
disappears without waiting. A new action on products (for example a
promotion, #367) must call it too.

## API

All the routes are under `/api/v1/conte_mercat`.

| Route            | Who                       | What it does                                                |
| ---------------- | ------------------------- | ----------------------------------------------------------- |
| `GET ""`         | Everyone                  | Products on sale (not hidden). Same list for every account. |
| `GET /count`     | Everyone                  | Number of products on sale.                                 |
| `GET /search`    | Everyone                  | Products on sale whose name matches.                        |
| `GET /{id}`      | Everyone                  | One product on sale (`404` if withdrawn).                   |
| `GET /mine`      | Provider, client-provider | Own products, withdrawn ones included.                      |
| `GET /mine/{id}` | The owner                 | One own product, also when withdrawn (edit form).           |
| `POST ""`        | Provider, client-provider | Create a product (multipart form).                          |
| `PATCH /{id}`    | The owner                 | Edit the fields that are sent.                              |
| `DELETE /{id}`   | The owner                 | Withdraw: hide the product and keep the row (`204`).        |

The database change is in `backend/migrations/20261209_provider_products.sql`
(the `description` column and an index on `created_by`).

## Out of scope

- The button that opens "My products" from the client-provider market (#363).
- Promotions and charging a discounted price at payment (#367).
- The team admin panel, which is a different feature.

## Tests

- `backend/tests/unit/router/test_provider_products_flow.py`: the full flow
  with a real login token and an in-memory database.
- `agritwin-app/__tests__/unit/provider/`: the provider market without a buy
  button, the profile without garden alerts and the screens a provider can
  open.
- `agritwin-app/__tests__/unit/screens/product-detail.test.tsx`: the product
  card with its description, and without the order or payment for a provider.
- `agritwin-app/__tests__/unit/market/`: the product form (required fields
  and their errors, withdraw) and the filters of "My products".
- `agritwin-app/__tests__/unit/services/market-cache.test.ts`: every product
  change refreshes the market cache.

From the `backend` directory:

```bash
uv run pytest tests/unit/router/test_provider_products_flow.py
```

From the `agritwin-app` directory:

```bash
npx jest __tests__/unit/provider __tests__/unit/market __tests__/unit/services/market-cache.test.ts
```
