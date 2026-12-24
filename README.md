# Onida Bath Fitting: Shopify theme code sample

Four features from the custom Shopify theme behind [onidabathfitting.com](https://onidabathfitting.com), a bath fittings store with 1,250+ products. Buyers send an enquiry instead of checking out, so the theme has to help them find the right catalogue number and ask for a price.

These are selected files, not the whole theme. They won't run on their own. The easiest way to see them working is on the live store.

| Folder | What it does | Start here |
| --- | --- | --- |
| `variant-table` | Lists a product's variants in a table, so buyers can compare catalogue numbers without clicking through options | `snippets/onida-pdp-variant-table.liquid` |
| `enquiry-list` | Replaces the cart with a list of products and quantities, sent as one enquiry | `assets/onida-enquiry.js` |
| `mega-menu` | Desktop panel and mobile drawer built from Shopify menus, with its own search | `assets/onida-mega-menu.js` |
| `catalogue-search` | Finds products by name or catalogue number, and shows matching collections | `assets/onida-shop.js` |

## Worth a look

- **Variant table:** a value that is the same for every variant is shown once above the table, so the columns only hold what differs.
- **Enquiry list:** the list is kept in the browser, stays in sync with the variant table, and is sent through Shopify's own contact form.
- **Mega menu:** it loads after the page through the Section Rendering API, and Back returns shoppers to where they were in the menu. Its search allows for typos and for synonyms set in the theme settings.
- **Catalogue search:** older requests are cancelled as the shopper types, and an exact catalogue number match comes first.

The theme uses no third-party apps.

## Use

Shared for review only. Please don't reuse the code or the Onida brand.

Tarkesh Chaturvedi · [tarkesh.pages.dev](https://tarkesh.pages.dev)
