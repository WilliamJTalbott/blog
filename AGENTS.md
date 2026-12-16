# Blog (williamtalbott.com)

## Publishing

Pushing to `main` publishes the site. Cloudflare Workers Builds runs
`npm run build` then `npx wrangler deploy` on every push, and the change is live
at https://williamtalbott.com in about a minute. So only push to `main` what is
ready for readers; use another branch for unfinished work.

`npm run deploy` deploys straight from a local checkout (needs Wrangler signed in
to Cloudflare); normally you don't need it.

## Writing posts

See `WRITING.md`. A post's URL comes from its filename, so don't rename
published posts.
