# SnapCheck — Solana QR & Token Safety Radar

A native Android Solana Mobile (Seeker) app that turns your phone camera and wallet into an instant **Solana token & QR safety radar**, powered by **CoinGecko Onchain API** (via a secure Cloudflare Worker proxy) and **Solana Mobile Wallet Adapter (MWA)**.

- **Download Installable Android APK (`v1.0.9`):** https://github.com/Notesonoli/snapcheck-seeker/releases/tag/v1.0.9
- **Latest Release:** https://github.com/Notesonoli/snapcheck-seeker/releases/latest
- **Live CoinGecko Proxy Health Check:** https://snapcheck-proxy.nightshift-oli.workers.dev/api/health
- **Demo Video (1:47 Android Walkthrough):** https://www.youtube.com/watch?v=M2dHHDAMsN0

---

## How CoinGecko API is used

- **Zero API Keys in APK / Repo:** All CoinGecko Pro Onchain requests route through [`proxy/src/index.ts`](proxy/src/index.ts) deployed on Cloudflare Workers, where `COINGECKO_API_KEY` lives strictly as an encrypted Worker secret (`x-cg-pro-api-key`) and responses are edge-cached for 30–45 seconds.
- **Endpoints Used (`solana` network):**
  - `GET /api/v3/onchain/networks/solana/tokens/{address}?include=top_pools` — Pulls token price, FDV, reserve liquidity, 24h volume, top DEX pools, and 24h buy/sell transaction counts when a QR code or token mint is scanned.
  - `GET /api/v3/onchain/networks/solana/trending_pools?include=base_token,quote_token,dex` — Powers the live **Trending Pools** Radar feed.
  - `GET /api/v3/onchain/networks/solana/new_pools?include=base_token,quote_token,dex` — Powers the **New Pools** Radar feed.
  - `GET /api/v3/onchain/networks/solana/tokens/multi/{addresses}?include=top_pools` — Batch-scores every SPL token discovered in the user's connected Solana wallet.
- **Deterministic Risk Engine (`app/src/lib/riskEngine.ts`):** Converts CoinGecko's live onchain metrics (liquidity depth, FDV-to-liquidity ratio, volume turnover, 24h buy/sell order flow imbalance, and 24h volatility) into a transparent `0–100` safety score (`LOW RISK`, `CAUTION`, `HIGH RISK`) with human-readable flags.
- **Attribution:** Every data screen renders a visible **CoinGecko attribution footer** (`app/src/components/CoinGeckoAttribution.tsx`).

---

## How Solana Mobile is used

- **Official Solana Mobile Expo Stack:** Built natively for Android on the official Solana Mobile `expo-web3js-wallet` template (`npx solana-mobile@latest create --template gh:solana-mobile/templates/mobile/expo-web3js-wallet`, Expo SDK 58 + React Native 0.88 + `@solana-mobile/mobile-wallet-adapter-protocol-web3js`, `com.snapcheck.seeker`)—no wrapped web views or PWAs.
- **Mobile Wallet Adapter (MWA) Connect & Portfolio Audit (`app/src/lib/mwaClient.ts`, `WalletAuditScreen.tsx`):** Authorizes with Solana Mobile Fake Wallet, Phantom, Solflare, or Seed Vault, reads SOL + SPL token accounts via Solana RPC, and pairs each mint with CoinGecko risk diagnostics.
- **On-Chain Audit Memo Signing (`TokenDetailScreen.tsx`):** Builds a real Solana `MemoProgram` (`MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`) transaction recording `SnapCheck|mint=...|score=...|verdict=...` and submits it via MWA (`signTransactions` + multi-RPC failover, or `signAndSendTransactions` fallback) on **Devnet** or **Mainnet**.
- **Phone-Native Hardware & UX Features:**
  - **Camera + Torch + Battery Saver Toggle (`expo-camera`):** Live QR scanning for Solana Pay URIs (`solana:...`), raw Base58 mints, and Solscan/Birdeye URLs, with a 1-tap Camera ON/OFF standby switch.
  - **Tactile Haptics (`expo-haptics`):** Instant success, warning, or danger vibration feedback based on the token's CoinGecko risk verdict.
  - **Local Push Alerts (`expo-notifications`):** Trigger on-device Android risk notifications with preset thresholds (`Instant Ping`, `-10% Dip`, `-25% Rug`, `+20% Pump`).
  - **Virtualized 60-FPS Radar, Watchlist & Settings (`RadarScreen.tsx`, `SettingsModal.tsx`):** Instant search, risk-verdict filters, metric sorting, saved token watchlist, and a `⚙` Settings modal with live Cloudflare proxy latency checks.
  - **Digital Asset Links (`/.well-known/assetlinks.json`):** Hosted alongside `autoVerify: true` Android `intentFilters` in `app.json` for verified MWA app identity.

---

## Setup & Environment Files

- Proxy env template: [`proxy/.env.example`](proxy/.env.example) (`COINGECKO_API_KEY`)
- Mobile app env template: [`app/.env.example`](app/.env.example) (`EXPO_PUBLIC_PROXY_URL`)

### Run Tests Locally
```bash
# Proxy tests
cd proxy && npm test

# Mobile core parser & risk engine tests
cd app && npm test
```

### Deploy Proxy & Build APK
1. Deploy `proxy/` to Cloudflare Workers (`npx wrangler secret put COINGECKO_API_KEY` then `npx wrangler deploy`).
2. Set `EXPO_PUBLIC_PROXY_URL` as a GitHub Repository Variable pointing to your deployed Worker URL.
3. Push to `main` or tag `v*` to trigger `.github/workflows/build-apk.yml` and download `snapcheck-seeker.apk` from Releases.

---

## Screenshots

| QR Safety Radar | Token Safety Report | Live Pool Radar | MWA Wallet Audit |
| :---: | :---: | :---: | :---: |
| ![QR Safety Radar](screenshots/01-scanner.jpg) | ![Token Safety Report](screenshots/02-token-report.jpg) | ![Live Pool Radar](screenshots/03-pool-radar.jpg) | ![MWA Wallet Audit](screenshots/04-wallet-audit.jpg) |
