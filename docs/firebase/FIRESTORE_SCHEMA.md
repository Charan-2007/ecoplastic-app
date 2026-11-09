# EcoPlastic — Cloud Firestore Database Schema Specification

**Database Mode**: Standard Cloud Firestore  
**Primary Region**: `asia-south1` (Mumbai)  
**Hosting Tier**: Firebase Spark ($0 Tier)  

This document details the **9 core collections**, document structures, data types, constraints, and composite indexes required for EcoPlastic.

---

## 1. Collections Overview

| Collection Name | Document ID Pattern | Purpose | Read Access | Write Access |
|---|---|---|---|---|
| `users` | `uid` (Firebase Auth UID) | User profiles & role-specific stats | Own profile / Admin (all) | Own profile / Admin |
| `collectionCenters` | Auto-generated UID | Physical recycling depots & geolocations | Public | Admin only |
| `deposits` | Auto-generated UID | Waste drop-offs awaiting/completed verification | Own / Partner / Admin | Resident (create) / Partner (verify) |
| `pickupRequests` | Auto-generated UID | Doorstep pickup logistics | Own / Partner / Admin | Resident (create) / Partner / Admin |
| `rewards` | Auto-generated UID | Corporate eco-vouchers catalog | Public (in-stock) | Business / Admin |
| `voucherRedemptions` | Auto-generated UID | Generated coupons claimed by residents | Own / Business / Admin | Resident (atomic redeem) |
| `events` | Auto-generated UID | Community beach/park cleanup drives | Public | Admin only |
| `eventRegistrations` | Auto-generated UID | Drive participant list | Own / Admin | Resident (create) |
| `auditLogs` | Auto-generated UID | Immutable security and activity timeline | Own / Admin | System / Append-only |

---

## 2. Detailed Document Schemas

### 2.1 Collection: `users`
- **Path**: `/users/{uid}`
- **Document Structure**:
  ```typescript
  interface UserDocument {
    uid: string;                      // Firebase Auth UID
    name: string;                     // Full name
    email: string;                    // Email address
    role: 'resident' | 'partner' | 'business' | 'admin';
    createdAt: Timestamp;             // Account creation timestamp
    updatedAt: Timestamp;             // Last profile update
    
    // Role: resident
    residentProfile?: {
      points: number;                 // Redeemable points (min: 0)
      totalRecycledKg: number;        // Lifetime recycled mass (kg)
      co2ReducedKg: number;           // Calculated CO2 offset (kg)
      badges: string[];               // e.g. ['FIRST_DEPOSIT', 'GREEN_HERO']
      address?: string;               // Default pickup address
      phone?: string;                 // Mobile number
    };

    // Role: partner
    partnerProfile?: {
      centerId: string;               // Assigned collection center ID
      centerName?: string;            // Cached depot name
      phone?: string;                 // Depot contact
    };

    // Role: business
    businessProfile?: {
      companyName: string;            // Registered corporate name
      website?: string;               // URL
      description?: string;           // Sustainable mission statement
      totalSponsoredPoints?: number;  // Cumulative value of vouchers
    };
  }
  ```

---

### 2.2 Collection: `collectionCenters`
- **Path**: `/collectionCenters/{centerId}`
- **Document Structure**:
  ```typescript
  interface CollectionCenterDocument {
    id?: string;
    name: string;                     // Depot name (e.g., 'EcoPlastic Mumbai Hub')
    address: string;                  // Physical street address
    lat: number;                      // Latitude coordinate
    lng: number;                      // Longitude coordinate
    timings: string;                  // e.g., '09:00 - 18:00 (Mon - Sat)'
    contactNumber: string;            // Phone contact
    acceptedPolymers: string[];       // ['PET', 'HDPE', 'LDPE', 'PP']
    capacityStatus?: 'open' | 'near-full' | 'maintenance';
    createdAt: Timestamp;
  }
  ```

---

### 2.3 Collection: `deposits`
- **Path**: `/deposits/{depositId}`
- **Document Structure**:
  ```typescript
  interface DepositDocument {
    id?: string;
    depositCode: string;              // Unique short code (e.g., 'DEP-847291')
    userId: string;                   // Submitter UID
    userName: string;                 // Submitter Name
    centerId: string;                 // Target Collection Center ID
    plasticType: string;              // 'PET' | 'HDPE' | 'PP' | 'LDPE' | 'OTHER'
    weightKg: number;                 // Submitter estimate
    pointsEarned: number;             // Calculated points (weightKg * 10)
    status: 'pending' | 'verified' | 'rejected';
    
    // Partner verification details (filled upon verification)
    verifiedWeightKg?: number;        // Certified scale weight
    verifiedPlasticType?: string;     // Certified polymer classification
    verifiedBy?: string;              // Partner UID
    verifiedAt?: Timestamp;           // Verification timestamp
    createdAt: Timestamp;             // Submission timestamp
  }
  ```

---

### 2.4 Collection: `pickupRequests`
- **Path**: `/pickupRequests/{pickupId}`
- **Document Structure**:
  ```typescript
  interface PickupRequestDocument {
    id?: string;
    userId: string;                   // Requester UID
    userName: string;                 // Requester Name
    weightKgEstimate: number;         // Estimated waste weight (kg)
    plasticType: string;              // Target polymer category
    pickupDate: string;               // Scheduled date (YYYY-MM-DD)
    address: string;                  // Doorstep pickup address
    contactNumber: string;            // Resident contact number
    notes?: string;                   // Optional access notes / landmark
    status: 'pending' | 'claimed' | 'completed' | 'cancelled';
    claimedBy?: string;               // Partner UID who claimed route
    verifiedWeightKg?: number;        // Final collected weight
    verifiedPlasticType?: string;
    pointsEarned?: number;            // Points awarded to resident
    createdAt: Timestamp;
    updatedAt: Timestamp;
  }
  ```

---

### 2.5 Collection: `rewards`
- **Path**: `/rewards/{rewardId}`
- **Document Structure**:
  ```typescript
  interface RewardDocument {
    id?: string;
    businessId: string;               // Corporate sponsor UID
    sponsorName: string;              // Business name
    title: string;                    // Reward headline (e.g., '15% Off Organic Groceries')
    description: string;              // Redemption terms
    costPoints: number;               // Points required (min: 10)
    category: 'groceries' | 'transit' | 'eco-goods' | 'lifestyle' | 'all';
    voucherCodePattern: string;       // Pattern (e.g., 'ECO-SAVE-XXXX')
    stock: number;                    // Available inventory count
    expiryDate: string;               // Expiration date (YYYY-MM-DD)
    createdAt: Timestamp;
  }
  ```

---

### 2.6 Collection: `voucherRedemptions`
- **Path**: `/voucherRedemptions/{redemptionId}`
- **Document Structure**:
  ```typescript
  interface VoucherRedemptionDocument {
    id?: string;
    rewardId: string;                 // Linked Reward ID
    rewardTitle: string;              // Cached reward title
    businessId: string;               // Corporate sponsor UID
    userId: string;                   // Resident UID
    userName: string;                 // Resident Name
    voucherCode: string;              // Concrete unique coupon code (e.g., 'ECO-SAVE-7482')
    pointsSpent: number;              // Deducted points
    status: 'active' | 'used' | 'expired';
    redeemedAt: Timestamp;
  }
  ```

---

### 2.7 Collection: `events`
- **Path**: `/events/{eventId}`
- **Document Structure**:
  ```typescript
  interface EventDocument {
    id?: string;
    title: string;                    // Event title (e.g., 'Juhu Beach Cleanup Drive')
    description: string;              // Event briefing & logistics
    date: string;                     // Date (YYYY-MM-DD)
    time: string;                     // Time string (e.g., '07:30 AM - 10:30 AM')
    location: string;                 // Assembly location
    pointsReward: number;             // Points awarded for completion
    maxParticipants: number;          // Capacity limit
    currentParticipants: number;      // Current registration count
    createdBy: string;                // Admin UID
    createdAt: Timestamp;
  }
  ```

---

### 2.8 Collection: `eventRegistrations`
- **Path**: `/eventRegistrations/{regId}`
- **Document Structure**:
  ```typescript
  interface EventRegistrationDocument {
    id?: string;
    eventId: string;                  // Linked Event ID
    eventTitle: string;               // Cached Event Title
    userId: string;                   // Resident UID
    userName: string;                 // Resident Name
    attended: boolean;                // Attendance certified by Admin
    registeredAt: Timestamp;
  }
  ```

---

### 2.9 Collection: `auditLogs`
- **Path**: `/auditLogs/{logId}`
- **Document Structure**:
  ```typescript
  interface AuditLogDocument {
    id?: string;
    userId: string;                   // Actor UID
    userName: string;                 // Actor Name
    userRole: string;                 // Actor Role
    action: string;                   // Description (e.g., 'Deposit DEP-847291 created')
    metadata?: Record<string, any>;   // Optional contextual key-values
    timestamp: Timestamp;             // Immutable server timestamp
  }
  ```

---

## 3. Required Firestore Composite Indexes

To support complex queries and sorting across role-specific dashboards without query degradation:

```json
{
  "indexes": [
    {
      "collectionGroup": "deposits",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "userId", "order": "ASCENDING" },
        { "fieldPath": "createdAt", "order": "DESCENDING" }
      ]
    },
    {
      "collectionGroup": "deposits",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "centerId", "order": "ASCENDING" },
        { "fieldPath": "createdAt", "order": "DESCENDING" }
      ]
    },
    {
      "collectionGroup": "pickupRequests",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "status", "order": "ASCENDING" },
        { "fieldPath": "createdAt", "order": "DESCENDING" }
      ]
    },
    {
      "collectionGroup": "pickupRequests",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "userId", "order": "ASCENDING" },
        { "fieldPath": "createdAt", "order": "DESCENDING" }
      ]
    },
    {
      "collectionGroup": "voucherRedemptions",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "userId", "order": "ASCENDING" },
        { "fieldPath": "redeemedAt", "order": "DESCENDING" }
      ]
    },
    {
      "collectionGroup": "voucherRedemptions",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "businessId", "order": "ASCENDING" },
        { "fieldPath": "redeemedAt", "order": "DESCENDING" }
      ]
    },
    {
      "collectionGroup": "auditLogs",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "userId", "order": "ASCENDING" },
        { "fieldPath": "timestamp", "order": "DESCENDING" }
      ]
    }
  ],
  "fieldOverrides": []
}
```
