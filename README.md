# Onida Bath Fitting: Shopify theme

The custom Shopify theme behind [onidabathfitting.com](https://onidabathfitting.com), a bath fittings store with 1,250+ products. Buyers send an enquiry instead of checking out, so the theme has to help them find the right catalogue number and ask for a price.

It uses Liquid, plain CSS and plain JavaScript, with no build step and no third-party apps.

## Start here

| Feature | What it does | Main files |
| --- | --- | --- |
| Variant table | Lists a product's variants in a table, so buyers can compare catalogue numbers without clicking through options | [`onida-pdp-variant-table.liquid`](snippets/onida-pdp-variant-table.liquid), [`onida-pdp-vtable.js`](assets/onida-pdp-vtable.js) |
| Enquiry list | Replaces the cart with a list of products and quantities, sent as one enquiry | [`onida-enquiry-drawer.liquid`](sections/onida-enquiry-drawer.liquid), [`onida-enquiry.js`](assets/onida-enquiry.js) |
| Mega menu | Desktop panel and mobile drawer built from Shopify menus, with its own search | [`onida-mega-menu.liquid`](sections/onida-mega-menu.liquid), [`onida-mega-menu.js`](assets/onida-mega-menu.js) |
| Catalogue search | Finds products by name or catalogue number, and shows matching collections | [`onida-shop-search-results.liquid`](sections/onida-shop-search-results.liquid), [`onida-shop.js`](assets/onida-shop.js) |

- **Variant table:** a value that is the same for every variant is shown once above the table, so the columns only hold what differs.
- **Enquiry list:** the list is kept in the browser, stays in sync with the variant table, and is sent through Shopify's own contact form.
- **Mega menu:** it loads after the page through the Section Rendering API, and Back returns shoppers to where they were in the menu. Its search allows for typos and for synonyms set in the theme settings.
- **Catalogue search:** older requests are cancelled as the shopper types, and an exact catalogue number match comes first.

## How the theme is organised

| Folder | What is in it |
| --- | --- |
| `sections` | Page sections and their settings. The product page, for example, is five sections: main, details, explore, related products and dealers |
| `snippets` | Pieces shared between sections, such as cards, images, icons and filters |
| `assets` | One stylesheet and one script per feature, loaded by the section that uses them |
| `templates` | JSON templates for the home, product, collection, about, contact, category and enquiry list pages, and Liquid templates for the rest |
| `config` | Theme settings: colours, fonts, motion, navigation, contact details |

File names say where a file belongs:

- `onida-pdp-*` is the product page
- `onida-shop-*` is collections, filters and search
- `onida-home-*` and `onida-hero*` are the home page
- `onida-mega-*` is the menu
- `onida-about-*` is the about page

**Blocks.** The merchant builds pages in the theme editor. On the product page the catalogue number, title, finishes, enquiry buttons, highlights and sales help are blocks that can be moved or removed. Hero cards, video slides, header links, popular searches and FAQs are blocks too.

**Menus as the source.** The mega menu, the collection sidebar and the collection links on product pages all read the same Shopify menu, so the catalogue is organised in one place. [`onida-shop-resolve.liquid`](snippets/onida-shop-resolve.liquid) works out where the current collection sits in it.

**Styles.** `design-system.css` holds the shared values and `base.css` the shared elements. Each feature then has its own file.

**Motion.** Animation can be turned down or off in the theme settings, and it respects the visitor's reduced motion setting.

## Not included

Phone numbers, email and postal addresses, tax details and catalogue PDFs have been taken out. Images and videos live in the store, not in the theme, so a fresh install shows placeholders until they are added.

## Use

Shared for review only. Please don't reuse the code or the Onida brand.

Tarkesh Chaturvedi · [tarkesh.pages.dev](https://tarkesh.pages.dev)
