# EcoPlastic — Cost Analysis, Quotas & Spark Plan Limitations

**Target Cost**: $0.00 / month (Zero Cost Strict Constraint)  
**Tiers Used**: Firebase Spark Plan (Free) & Google Gemini Developer API (Free Tier)  

---

## 1. Firebase Spark Tier Quota Boundaries

The Firebase Spark plan offers generous free usage limits for web and mobile applications without requiring a credit card or billing account.

| Resource / Service | Spark Tier Free Quota | EcoPlastic Projected Usage | Safety Margin |
|---|---|---|---|
| **Cloud Firestore Reads** | 50,000 reads / day | ~500 - 2,000 reads / day | **25x headroom** |
| **Cloud Firestore Writes** | 20,000 writes / day | ~100 - 500 writes / day | **40x headroom** |
| **Cloud Firestore Deletes**| 20,000 deletes / day | ~10 - 50 deletes / day | **400x headroom** |
| **Firestore Stored Data** | 1 GiB total | ~15 - 50 MB | **20x headroom** |
| **Firestore Network Egress**| 10 GiB / month | ~200 - 500 MB / month | **20x headroom** |
| **Firebase Auth (Email/Pass)**| Unlimited accounts | Unlimited | **Unlimited** |
| **Firebase Hosting Storage** | 10 GB total | ~85 MB | **110x headroom** |
| **Firebase Hosting Transfer**| 360 MB / day (10 GB/mo) | ~50 - 100 MB / day | **3.6x headroom** |
| **Cloud Functions** | **0 (NOT AVAILABLE ON SPARK)** | **0 (Client SDK + Transactions)** | **$0 Guaranteed** |

---

## 2. Gemini Developer API Free Tier Quota Boundaries

For AI-based waste segregation and plastic polymer identification:

| Metric | Free Tier Quota (`gemini-1.5-flash`) | EcoPlastic Mitigation / Enforcement |
|---|---|---|
| **Requests Per Minute (RPM)** | 15 RPM | Client debounce (minimum 2s cooldown) |
| **Requests Per Day (RPD)** | 1,500 RPD | Transparent fallback to local heuristic classifier |
| **Tokens Per Minute (TPM)** | 1,000,000 TPM | Input constrained to short descriptions (< 100 tokens) |
| **Cost** | **$0.00** | Strict API key restrictions; no billing attached |

---

## 3. Spark Architectural Limitations & Engineering Mitigations

### 3.1 Limitation: No Cloud Functions on Spark Plan
- **The Challenge**: Typically, operations like verifying a deposit and crediting points to a resident are done on a Node.js server or Cloud Function to prevent tampering.
- **EcoPlastic Solution**: 
  1. We execute the operation using client-side **Firestore Atomic Transactions (`runTransaction`)**.
  2. The transaction is validated and enforced on the Google Cloud side by **Firestore Security Rules (`firestore.rules`)**.
  3. Security rules guarantee that only the certified partner assigned to that collection center can modify the deposit and increment user points.
  4. If an unauthorized user attempts to forge a points write, Firestore rejects the transaction at the network layer.

### 3.2 Limitation: Firestore Daily Read Budget (50k/day)
- **The Challenge**: If every page load queries all collection centers, events, and rewards from Firestore, a few thousand visits could consume the read budget.
- **EcoPlastic Solution**:
  1. **IndexedDb Persistence**: `enableIndexedDbPersistence` caches documents in the user's browser. Subsequent reads for unchanged documents are served from local disk with 0 Firestore read counts.
  2. **Memory Cache**: `collectionCenters` and `rewards` are cached in memory for the duration of the user session.
  3. **Targeted Queries**: Pagination and `limit(50)` on all collection feeds.

### 3.3 Limitation: Gemini API Rate Limits (15 RPM)
- **The Challenge**: If a user rapidly taps multiple sample waste items on `index.html`, requests will be throttled with HTTP 429.
- **EcoPlastic Solution**:
  1. UI disables the analyze button during an active scan.
  2. Local dictionary `LocalPolymerClassifier` provides immediate results for common municipal plastics (e.g., water bottles, milk jugs, cling wrap, straws) without invoking the remote API.

---

## 4. Zero-Cost Protection Checklist

- [x] Billing Account **NOT attached** to Firebase project.
- [x] Project plan explicitly locked to **Spark**.
- [x] No Cloud Functions, Cloud Run, or paid GCP APIs enabled.
- [x] Gemini API key configured with free-tier restrictions and application referrer locks.
- [x] No third-party paid SMS providers enabled (Email/Password authentication only).
