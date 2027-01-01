# Community client

Read README.md, LICENSE.md, THIRD_PARTY_LICENSES.md and CONTRIBUTING.md. This is the editable browser edition. Keep all work inside this checkout. Never import assets, secrets, credentials or release tooling from another checkout.

Use Node 22 and the committed lockfile. Run npm ci on a new checkout, then npm test and npm run build-prod. Run node scripts/check-public.mjs after staging changes for review. Do not commit node_modules, build, out or any files containing real user data. Use only the local development server for tests. Do not publish, push, tag, change repository settings or accept legal terms on anyone's behalf.

Preserve upstream notices and identify mixed-origin changes. Do not relax game tests to accommodate broken behavior. Recheck the map worker, mobile layout and both maps after renderer changes. Use neutral fixtures for new assets.
