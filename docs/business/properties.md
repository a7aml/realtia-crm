# Business Rules: Properties

Source of truth for properties (listings). Defined by the project owner (Ahmed). Code that disagrees with this file is wrong; change this file first, then the code.

Status: rules given by the owner (2026-11-26). Decisions approved by the owner (2026-11-26).

---

## 1. Access

- Same as owners.md §1: agents create and edit their own properties, admins read all, every write is audited, and the rules live in `properties.policy.ts`.
- **Shared listings:** an agent can **view** (read only) another agent's property when its status is `AVAILABLE`, `RESERVED` or `UNDER_OFFER`, and can book viewings on it for their own clients.
- The owner's contact details are **never** shown to an agent who does not own the property.
- Any other property of another agent answers `404`.

## 2. Fields

- `title`, `description`, `listingType` (`SALE`/`RENT`), `propertyType`, `price` (> 0), `currency` (default `SGD`), address (`addressLine`, `city`, `district`, `postalCode`, `country`), `latitude`/`longitude` (optional), `bedrooms`, `bathrooms`, `sizeSqm`, `yearBuilt`, `features`, photos.
- `ownerId` is required, and the owner must belong to the current agent.
- `agentId` is the agent who creates the property.

## 3. Status (state machine, defined in one place, enforced in the service)

```
DRAFT → AVAILABLE → RESERVED → UNDER_OFFER → SOLD (sale) / RENTED (rent)
any active status → WITHDRAWN
WITHDRAWN → DRAFT (relist)
```

- Only these transitions are allowed; any other is refused with `PROPERTY_INVALID_STATUS_TRANSITION`.
- `SOLD` and `RENTED` are set by the Deals module when a deal is won (deals.md). Agents cannot set them by hand.
- **Going `AVAILABLE`** requires a price, an address, a district, at least 1 photo and a cover photo. It sets `publishedAt`.

## 4. Delete

- Only when the status is `DRAFT` **and** the property has no viewings. Otherwise the agent withdraws it.

## 5. Photos

- Upload (storage.md), reorder (drag and drop plus buttons), set the cover, delete.

## 6. Screens

- **Agent:**
  - list: table and grid toggle, with filters for status, listing type, property type, price range, district and bedrooms, and a "Mine / All listings" switch;
  - detail: gallery, facts, owner, viewings;
  - create and edit form.
- **Admin:** list of all properties (with an agent filter) and detail. Read only.

## Decisions

- **Active statuses** (can go to `WITHDRAWN`): `AVAILABLE`, `RESERVED`, `UNDER_OFFER`. A `DRAFT` is deleted, not withdrawn.
- **No backward moves** other than withdraw then relist (`WITHDRAWN → DRAFT`).
- The **first photo** uploaded becomes the cover automatically.
- The **last photo** of a property that is not `DRAFT` cannot be deleted (`PROPERTY_PHOTO_REQUIRED`).
- On their own listing, the listing agent sees other agents' viewings with **time and status only**, never the client's details.
- The owner type does **not** limit the listing type.
- **SOLD and RENTED listings are read-only**: no field, photo or status changes (Deals will own them). Every other status can be edited.
- **Rent prices are monthly** amounts ("S$4,500 / month"); sale prices are the full price.
- **Shared listings** show the listing agent's name but nothing about the owner (not even the name).
- **Demo photos** (seed data) are static placeholder images served by the web app; their storage keys start with `demo/` and are never sent to Cloudinary.
