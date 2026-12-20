# Database: Schema, Prisma & Migrations

This file defines the database design, the Prisma setup, the migration workflow, and database best practices for Realtia.

- **Database:** PostgreSQL (Docker locally, Neon in production)
- **ORM:** Prisma **v7+**
- **Location:** `apps/api/prisma/`

Related rules: `engineering-principles.md` (repository pattern), `security.md` §2, §3, §12, §14, `scalability.md` §7, `maintainability.md` §9.

> **Rule:** Every change to `schema.prisma` must be followed by a migration in the same task (see §6). The schema and the migrations must never be out of sync.

---

## 1. Prisma Setup (v7)

Prisma v7 moved connection URLs out of `schema.prisma`:
- **CLI (migrations, studio, seed)** reads the URL from `prisma.config.ts`. It must use the **direct** (non-pooled) connection.
- **The app at runtime** connects through the **`@prisma/adapter-pg` driver adapter** using the **pooled** connection.
- The `directUrl` field no longer exists in v7.

### Files

```
apps/api/
├── prisma.config.ts
├── prisma/
│   ├── schema.prisma
│   ├── migrations/          # generated, committed to git
│   └── seed.ts
└── src/
    ├── generated/prisma/    # generated client (git-ignored)
    └── prisma/
        ├── prisma.module.ts
        └── prisma.service.ts
```

### Environment variables

| Variable | Local (Docker) | Production (Neon) | Used by |
|---|---|---|---|
| `DATABASE_URL` | `postgresql://realtia:realtia@localhost:5432/realtia` | Neon **pooled** URL (`...-pooler...`) | App runtime |
| `DIRECT_URL` | same as `DATABASE_URL` | Neon **direct** URL | Prisma CLI / migrations |

Both include `sslmode=require` in production.

### `prisma.config.ts`

```ts
import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: env('DIRECT_URL'),
  },
});
```

### `PrismaService` (runtime, pooled)

```ts
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';
import { AppConfigService } from '../config/app-config.service';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(config: AppConfigService) {
    super({
      adapter: new PrismaPg({
        connectionString: config.databaseUrl,
        max: config.databasePoolSize, // per instance; instances × max < pool limit
      }),
    });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
```

- `PrismaService` is injected **only into repositories**. Never into controllers or services (`engineering-principles.md` §2).
- Add `src/generated/` to `.gitignore`. Run `prisma generate` in `postinstall` and in CI/build.

> Always follow the installed Prisma version's official docs. If a command or option here differs from the installed version, the installed version wins. Update this file.

---

## 2. Naming & Conventions

| Item | Convention | Example |
|---|---|---|
| Model | `PascalCase`, singular | `Property` |
| Table | `snake_case`, plural via `@@map` | `properties` |
| Field | `camelCase` | `createdAt` |
| Enum | `PascalCase`; values `UPPER_SNAKE_CASE` | `DealStage.NEGOTIATION` |
| Foreign key | `<relation>Id` | `ownerId` |
| Relation name (when 2+ between same models) | descriptive | `"TaskAssignee"` |

### Required on every model
- `id String @id @default(uuid(7)) @db.Uuid`: UUID v7 (time-ordered, good for indexes, not guessable like integers).
- `createdAt DateTime @default(now()) @db.Timestamptz(6)`
- `updatedAt DateTime @updatedAt @db.Timestamptz(6)` (except append-only tables: logs, history, messages)

### Types
- **Money:** `Decimal @db.Decimal(14, 2)`. **Never `Float`** for money. Always store a `currency` (ISO 4217, `@db.Char(3)`) next to amounts.
- **Rates / percentages:** `Decimal @db.Decimal(5, 2)`
- **Dates/times:** always `@db.Timestamptz(6)` (store UTC, convert in the UI).
- **Fixed value sets:** Prisma `enum`, never free strings.
- **Short text:** `@db.VarChar(n)` with a real limit. Long text: `@db.Text`.
- **Coordinates:** `Decimal @db.Decimal(9, 6)`.
- **Flexible metadata only:** `Json`. Never put queryable business data in `Json`.

### Soft delete
- Use `deletedAt DateTime?` only on entities where history matters: `User`, `Client`, `Owner`, `Property`, `Deal`, `Document`.
- Repositories **always filter `deletedAt: null`** by default (a shared helper or Prisma client extension). Unique constraints must account for soft-deleted rows where needed.

### Relations & `onDelete`
- Child data owned by a parent → `onDelete: Cascade` (images, preferences, participants, messages, tokens, notifications).
- Business records referenced by others → `onDelete: Restrict` (cannot delete a client with deals; soft delete instead).
- Optional links → `onDelete: SetNull`.
- Always set `onDelete` explicitly.

### Indexes
- Every foreign key has an `@@index`; natural uniqueness gets `@unique` / `@@unique`.
- Full indexing rules are in **§5 Indexing Strategy**. Proper indexing is mandatory, not optional.

---

## 3. Data Model Overview

### Roles & profiles
- `User` = a login account. `role`: `ADMIN`, `AGENT`, `CLIENT` (buyer/renter), `OWNER` (landlord/seller).
- `AgentProfile` = 1:1 with an `AGENT` user.
- `Client` and `Owner` are CRM records. They can exist **without** a login (created by an agent). When they sign up to a portal, `userId` is linked.

### Relationships

```
User 1─0..1 AgentProfile
User 1─0..1 Client          (portal login, optional)
User 1─0..1 Owner           (portal login, optional)

AgentProfile 1─* Client / Owner / Property / Viewing / Deal / Commission
Client 1─0..1 ClientPreference
Client *─* Property         (SavedProperty)
Owner 1─* Property
Property 1─* PropertyImage

Client + Property + Agent ─▶ Viewing
Client + Property + Agent ─▶ Deal
Deal 1─* Offer (counter-offers chain via parentOfferId)
Deal 1─0..1 Contract
Deal 1─0..1 Commission
Deal 1─* DealStageHistory

Activity / Task ─▶ optional links to Client, Owner, Property, Deal
Conversation *─* User (ConversationParticipant) 1─* Message
Document ─▶ optional links to Property, Deal, Client, Owner, Contract
User 1─* Notification / RefreshToken
AuditLog ─▶ actor (User) + entityType/entityId
```

---

## 4. Schema (`prisma/schema.prisma`)

This is the starting schema. Change it only through the migration workflow (§6).

```prisma
generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}

datasource db {
  provider = "postgresql"
}

// ─────────────────────────── ENUMS ───────────────────────────

enum UserRole {
  ADMIN
  AGENT
  CLIENT
  OWNER
}

enum UserStatus {
  INVITED
  ACTIVE
  SUSPENDED
}

enum ClientIntent {
  BUY
  RENT
  BOTH
}

enum ClientStatus {
  LEAD
  ACTIVE
  CLOSED
  LOST
}

enum OwnerType {
  SELLER
  LANDLORD
  BOTH
}

enum ListingType {
  SALE
  RENT
}

enum PropertyType {
  APARTMENT
  CONDO
  HOUSE
  TOWNHOUSE
  VILLA
  STUDIO
  COMMERCIAL
  LAND
  OTHER
}

enum PropertyStatus {
  DRAFT
  AVAILABLE
  RESERVED
  UNDER_OFFER
  SOLD
  RENTED
  WITHDRAWN
}

enum ViewingStatus {
  REQUESTED
  CONFIRMED
  COMPLETED
  CANCELLED
  NO_SHOW
}

enum DealStage {
  NEW
  VIEWING
  OFFER
  NEGOTIATION
  CONTRACT
  WON
  LOST
}

enum OfferStatus {
  PENDING
  ACCEPTED
  REJECTED
  COUNTERED
  WITHDRAWN
  EXPIRED
}

enum OfferParty {
  CLIENT
  OWNER
}

enum ContractType {
  SALE
  RENTAL
}

enum ContractStatus {
  DRAFT
  SENT
  SIGNED
  ACTIVE
  COMPLETED
  TERMINATED
  EXPIRED
}

enum ActivityType {
  CALL
  EMAIL
  MEETING
  NOTE
  MESSAGE
  WHATSAPP
  SMS
}

enum TaskStatus {
  TODO
  IN_PROGRESS
  DONE
  CANCELLED
}

enum TaskPriority {
  LOW
  MEDIUM
  HIGH
}

enum ConversationType {
  AGENT_CLIENT
  AGENT_OWNER
}

enum DocumentType {
  IDENTITY
  CONTRACT
  FLOOR_PLAN
  TITLE_DEED
  FINANCIAL
  OTHER
}

enum CommissionStatus {
  PENDING
  APPROVED
  PAID
  CANCELLED
}

enum NotificationType {
  VIEWING_REQUESTED
  VIEWING_UPDATED
  OFFER_RECEIVED
  OFFER_UPDATED
  CONTRACT_UPDATED
  MESSAGE_RECEIVED
  TASK_DUE
  SYSTEM
}

// Who acted for the actor: the user, or the AI assistant (ai-assistant.md §6).
enum AuditSource {
  USER
  AI_ASSISTANT
}

// ─────────────────────── USERS & AUTH ───────────────────────

model User {
  id              String     @id @default(uuid(7)) @db.Uuid
  email           String     @unique @db.VarChar(255)
  passwordHash    String
  role            UserRole
  status          UserStatus @default(ACTIVE)
  firstName       String     @db.VarChar(100)
  lastName        String     @db.VarChar(100)
  phone           String?    @db.VarChar(30)
  avatarUrl       String?
  emailVerifiedAt DateTime?  @db.Timestamptz(6)
  lastLoginAt     DateTime?  @db.Timestamptz(6)
  createdAt       DateTime   @default(now()) @db.Timestamptz(6)
  updatedAt       DateTime   @updatedAt @db.Timestamptz(6)
  deletedAt       DateTime?  @db.Timestamptz(6)

  agentProfile       AgentProfile?
  client             Client?
  owner              Owner?
  refreshTokens      RefreshToken[]
  notifications      Notification[]
  conversations      ConversationParticipant[]
  sentMessages       Message[]
  activities         Activity[]
  tasksAssigned      Task[]             @relation("TaskAssignee")
  tasksCreated       Task[]             @relation("TaskCreator")
  offersCreated      Offer[]
  documentsUploaded  Document[]
  stageChanges       DealStageHistory[]
  auditLogs          AuditLog[]
  assistantChats     AssistantConversation[]

  @@index([role, status])
  @@map("users")
}

model RefreshToken {
  id           String    @id @default(uuid(7)) @db.Uuid
  userId       String    @db.Uuid
  tokenHash    String    @unique
  familyId     String    @db.Uuid
  expiresAt    DateTime  @db.Timestamptz(6)
  revokedAt    DateTime? @db.Timestamptz(6)
  replacedById String?   @db.Uuid
  userAgent    String?   @db.VarChar(500)
  ipAddress    String?   @db.VarChar(45)
  createdAt    DateTime  @default(now()) @db.Timestamptz(6)

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
  @@index([familyId])
  @@map("refresh_tokens")
}

// ───────────────────────── PEOPLE ─────────────────────────

model AgentProfile {
  id             String   @id @default(uuid(7)) @db.Uuid
  userId         String   @unique @db.Uuid
  licenseNumber  String?  @unique @db.VarChar(50)
  bio            String?  @db.Text
  commissionRate Decimal? @db.Decimal(5, 2)
  createdAt      DateTime @default(now()) @db.Timestamptz(6)
  updatedAt      DateTime @updatedAt @db.Timestamptz(6)

  user        User         @relation(fields: [userId], references: [id], onDelete: Restrict)
  clients     Client[]
  owners      Owner[]
  properties  Property[]
  viewings    Viewing[]
  deals       Deal[]
  commissions Commission[]

  @@map("agent_profiles")
}

model LeadSource {
  id        String   @id @default(uuid(7)) @db.Uuid
  name      String   @unique @db.VarChar(100)
  isActive  Boolean  @default(true)
  createdAt DateTime @default(now()) @db.Timestamptz(6)
  updatedAt DateTime @updatedAt @db.Timestamptz(6)

  clients Client[]

  @@map("lead_sources")
}

model Client {
  id              String       @id @default(uuid(7)) @db.Uuid
  userId          String?      @unique @db.Uuid
  assignedAgentId String?      @db.Uuid
  leadSourceId    String?      @db.Uuid
  firstName       String       @db.VarChar(100)
  lastName        String       @db.VarChar(100)
  email           String?      @db.VarChar(255)
  phone           String?      @db.VarChar(30)
  intent          ClientIntent
  status          ClientStatus @default(LEAD)
  notes           String?      @db.Text
  lostReason      String?      @db.VarChar(500)
  createdAt       DateTime     @default(now()) @db.Timestamptz(6)
  updatedAt       DateTime     @updatedAt @db.Timestamptz(6)
  deletedAt       DateTime?    @db.Timestamptz(6)

  user            User?             @relation(fields: [userId], references: [id], onDelete: SetNull)
  assignedAgent   AgentProfile?     @relation(fields: [assignedAgentId], references: [id], onDelete: SetNull)
  leadSource      LeadSource?       @relation(fields: [leadSourceId], references: [id], onDelete: SetNull)
  preference      ClientPreference?
  savedProperties SavedProperty[]
  viewings        Viewing[]
  deals           Deal[]
  activities      Activity[]
  tasks           Task[]
  documents       Document[]

  @@index([assignedAgentId, status])
  @@index([leadSourceId])
  @@index([email])
  @@index([phone])
  @@index([status, createdAt])
  @@map("clients")
}

model ClientPreference {
  id            String         @id @default(uuid(7)) @db.Uuid
  clientId      String         @unique @db.Uuid
  listingType   ListingType?
  minBudget     Decimal?       @db.Decimal(14, 2)
  maxBudget     Decimal?       @db.Decimal(14, 2)
  currency      String?        @db.Char(3)
  propertyTypes PropertyType[]
  areas         String[]
  minBedrooms   Int?
  maxBedrooms   Int?
  minBathrooms  Int?
  minSizeSqm    Decimal?       @db.Decimal(10, 2)
  maxSizeSqm    Decimal?       @db.Decimal(10, 2)
  mustHaves     String[]
  moveInDate    DateTime?      @db.Timestamptz(6)
  createdAt     DateTime       @default(now()) @db.Timestamptz(6)
  updatedAt     DateTime       @updatedAt @db.Timestamptz(6)

  client Client @relation(fields: [clientId], references: [id], onDelete: Cascade)

  @@index([areas], type: Gin)
  @@index([propertyTypes], type: Gin)
  @@index([maxBudget])
  @@map("client_preferences")
}

model Owner {
  id              String    @id @default(uuid(7)) @db.Uuid
  userId          String?   @unique @db.Uuid
  assignedAgentId String?   @db.Uuid
  type            OwnerType
  firstName       String    @db.VarChar(100)
  lastName        String    @db.VarChar(100)
  email           String?   @db.VarChar(255)
  phone           String?   @db.VarChar(30)
  notes           String?   @db.Text
  createdAt       DateTime  @default(now()) @db.Timestamptz(6)
  updatedAt       DateTime  @updatedAt @db.Timestamptz(6)
  deletedAt       DateTime? @db.Timestamptz(6)

  user          User?         @relation(fields: [userId], references: [id], onDelete: SetNull)
  assignedAgent AgentProfile? @relation(fields: [assignedAgentId], references: [id], onDelete: SetNull)
  properties    Property[]
  activities    Activity[]
  tasks         Task[]
  documents     Document[]

  @@index([assignedAgentId])
  @@index([email])
  @@map("owners")
}

// ──────────────────────── PROPERTIES ────────────────────────

model Property {
  id           String         @id @default(uuid(7)) @db.Uuid
  ownerId      String         @db.Uuid
  agentId      String?        @db.Uuid
  title        String         @db.VarChar(200)
  description  String?        @db.Text
  listingType  ListingType
  propertyType PropertyType
  status       PropertyStatus @default(DRAFT)
  price        Decimal        @db.Decimal(14, 2)
  currency     String         @db.Char(3)
  addressLine  String         @db.VarChar(255)
  city         String         @db.VarChar(100)
  district     String?        @db.VarChar(100)
  postalCode   String?        @db.VarChar(20)
  country      String         @db.Char(2)
  latitude     Decimal?       @db.Decimal(9, 6)
  longitude    Decimal?       @db.Decimal(9, 6)
  bedrooms     Int?
  bathrooms    Int?
  sizeSqm      Decimal?       @db.Decimal(10, 2)
  yearBuilt    Int?
  features     String[]
  publishedAt  DateTime?      @db.Timestamptz(6)
  createdAt    DateTime       @default(now()) @db.Timestamptz(6)
  updatedAt    DateTime       @updatedAt @db.Timestamptz(6)
  deletedAt    DateTime?      @db.Timestamptz(6)

  owner         Owner           @relation(fields: [ownerId], references: [id], onDelete: Restrict)
  agent         AgentProfile?   @relation(fields: [agentId], references: [id], onDelete: SetNull)
  images        PropertyImage[]
  savedBy       SavedProperty[]
  viewings      Viewing[]
  deals         Deal[]
  activities    Activity[]
  tasks         Task[]
  documents     Document[]
  conversations Conversation[]

  @@index([ownerId])
  @@index([agentId])
  @@index([status, listingType])
  @@index([city, district])
  @@index([price])
  @@index([status, listingType, propertyType, price])
  @@index([features], type: Gin)
  @@map("properties")
}

model PropertyImage {
  id         String   @id @default(uuid(7)) @db.Uuid
  propertyId String   @db.Uuid
  url        String
  storageKey String   @unique
  sortOrder  Int      @default(0)
  isCover    Boolean  @default(false)
  createdAt  DateTime @default(now()) @db.Timestamptz(6)

  property Property @relation(fields: [propertyId], references: [id], onDelete: Cascade)

  @@index([propertyId, sortOrder])
  @@map("property_images")
}

model SavedProperty {
  clientId   String   @db.Uuid
  propertyId String   @db.Uuid
  createdAt  DateTime @default(now()) @db.Timestamptz(6)

  client   Client   @relation(fields: [clientId], references: [id], onDelete: Cascade)
  property Property @relation(fields: [propertyId], references: [id], onDelete: Cascade)

  @@id([clientId, propertyId])
  @@index([propertyId])
  @@map("saved_properties")
}

// ───────────────────── VIEWINGS & DEALS ─────────────────────

model Viewing {
  id              String        @id @default(uuid(7)) @db.Uuid
  propertyId      String        @db.Uuid
  clientId        String        @db.Uuid
  agentId         String        @db.Uuid
  dealId          String?       @db.Uuid
  scheduledAt     DateTime      @db.Timestamptz(6)
  durationMinutes Int           @default(30)
  status          ViewingStatus @default(REQUESTED)
  feedback        String?       @db.Text
  rating          Int?
  cancelReason    String?       @db.VarChar(500)
  createdAt       DateTime      @default(now()) @db.Timestamptz(6)
  updatedAt       DateTime      @updatedAt @db.Timestamptz(6)

  property Property     @relation(fields: [propertyId], references: [id], onDelete: Restrict)
  client   Client       @relation(fields: [clientId], references: [id], onDelete: Restrict)
  agent    AgentProfile @relation(fields: [agentId], references: [id], onDelete: Restrict)
  deal     Deal?        @relation(fields: [dealId], references: [id], onDelete: SetNull)

  @@index([agentId, scheduledAt])
  @@index([propertyId, scheduledAt])
  @@index([clientId])
  @@index([dealId])
  @@index([status, scheduledAt])
  @@map("viewings")
}

model Deal {
  id             String      @id @default(uuid(7)) @db.Uuid
  clientId       String      @db.Uuid
  propertyId     String      @db.Uuid
  agentId        String      @db.Uuid
  dealType       ListingType
  stage          DealStage   @default(NEW)
  expectedValue  Decimal?    @db.Decimal(14, 2)
  finalValue     Decimal?    @db.Decimal(14, 2)
  currency       String      @db.Char(3)
  lostReason     String?     @db.VarChar(500)
  stageChangedAt DateTime    @default(now()) @db.Timestamptz(6)
  closedAt       DateTime?   @db.Timestamptz(6)
  version        Int         @default(0)
  createdAt      DateTime    @default(now()) @db.Timestamptz(6)
  updatedAt      DateTime    @updatedAt @db.Timestamptz(6)
  deletedAt      DateTime?   @db.Timestamptz(6)

  client       Client             @relation(fields: [clientId], references: [id], onDelete: Restrict)
  property     Property           @relation(fields: [propertyId], references: [id], onDelete: Restrict)
  agent        AgentProfile       @relation(fields: [agentId], references: [id], onDelete: Restrict)
  viewings     Viewing[]
  offers       Offer[]
  contract     Contract?
  commission   Commission?
  stageHistory DealStageHistory[]
  activities   Activity[]
  tasks        Task[]
  documents    Document[]

  @@index([agentId, stage])
  @@index([clientId])
  @@index([propertyId])
  @@map("deals")
}

model DealStageHistory {
  id          String     @id @default(uuid(7)) @db.Uuid
  dealId      String     @db.Uuid
  fromStage   DealStage?
  toStage     DealStage
  changedById String?    @db.Uuid
  note        String?    @db.VarChar(500)
  changedAt   DateTime   @default(now()) @db.Timestamptz(6)

  deal      Deal  @relation(fields: [dealId], references: [id], onDelete: Cascade)
  changedBy User? @relation(fields: [changedById], references: [id], onDelete: SetNull)

  @@index([dealId, changedAt])
  @@map("deal_stage_history")
}

model Offer {
  id            String      @id @default(uuid(7)) @db.Uuid
  dealId        String      @db.Uuid
  parentOfferId String?     @db.Uuid
  madeBy        OfferParty
  amount        Decimal     @db.Decimal(14, 2)
  currency      String      @db.Char(3)
  status        OfferStatus @default(PENDING)
  conditions    String?     @db.Text
  expiresAt     DateTime?   @db.Timestamptz(6)
  respondedAt   DateTime?   @db.Timestamptz(6)
  createdById   String?     @db.Uuid
  createdAt     DateTime    @default(now()) @db.Timestamptz(6)
  updatedAt     DateTime    @updatedAt @db.Timestamptz(6)

  deal          Deal    @relation(fields: [dealId], references: [id], onDelete: Restrict)
  parentOffer   Offer?  @relation("OfferCounters", fields: [parentOfferId], references: [id], onDelete: SetNull)
  counterOffers Offer[] @relation("OfferCounters")
  createdBy     User?   @relation(fields: [createdById], references: [id], onDelete: SetNull)

  @@index([dealId, createdAt])
  @@index([status])
  @@map("offers")
}

model Contract {
  id         String         @id @default(uuid(7)) @db.Uuid
  dealId     String         @unique @db.Uuid
  documentId String?        @unique @db.Uuid
  type       ContractType
  status     ContractStatus @default(DRAFT)
  price      Decimal        @db.Decimal(14, 2)
  currency   String         @db.Char(3)
  deposit    Decimal?       @db.Decimal(14, 2)
  startDate  DateTime       @db.Timestamptz(6)
  endDate    DateTime?      @db.Timestamptz(6)
  signedAt   DateTime?      @db.Timestamptz(6)
  terms      String?        @db.Text
  createdAt  DateTime       @default(now()) @db.Timestamptz(6)
  updatedAt  DateTime       @updatedAt @db.Timestamptz(6)

  deal     Deal      @relation(fields: [dealId], references: [id], onDelete: Restrict)
  document Document? @relation(fields: [documentId], references: [id], onDelete: SetNull)

  @@index([status])
  @@index([endDate])
  @@map("contracts")
}

model Commission {
  id        String           @id @default(uuid(7)) @db.Uuid
  dealId    String           @unique @db.Uuid
  agentId   String           @db.Uuid
  amount    Decimal          @db.Decimal(14, 2)
  currency  String           @db.Char(3)
  rate      Decimal?         @db.Decimal(5, 2)
  status    CommissionStatus @default(PENDING)
  paidAt    DateTime?        @db.Timestamptz(6)
  createdAt DateTime         @default(now()) @db.Timestamptz(6)
  updatedAt DateTime         @updatedAt @db.Timestamptz(6)

  deal  Deal         @relation(fields: [dealId], references: [id], onDelete: Restrict)
  agent AgentProfile @relation(fields: [agentId], references: [id], onDelete: Restrict)

  @@index([agentId, status])
  @@map("commissions")
}

// ─────────────────── ACTIVITIES & TASKS ───────────────────

model Activity {
  id          String       @id @default(uuid(7)) @db.Uuid
  type        ActivityType
  subject     String?      @db.VarChar(200)
  body        String?      @db.Text
  occurredAt  DateTime     @default(now()) @db.Timestamptz(6)
  createdById String       @db.Uuid
  clientId    String?      @db.Uuid
  ownerId     String?      @db.Uuid
  propertyId  String?      @db.Uuid
  dealId      String?      @db.Uuid
  createdAt   DateTime     @default(now()) @db.Timestamptz(6)

  createdBy User      @relation(fields: [createdById], references: [id], onDelete: Restrict)
  client    Client?   @relation(fields: [clientId], references: [id], onDelete: SetNull)
  owner     Owner?    @relation(fields: [ownerId], references: [id], onDelete: SetNull)
  property  Property? @relation(fields: [propertyId], references: [id], onDelete: SetNull)
  deal      Deal?     @relation(fields: [dealId], references: [id], onDelete: SetNull)

  @@index([clientId, occurredAt])
  @@index([ownerId, occurredAt])
  @@index([dealId, occurredAt])
  @@index([propertyId])
  @@index([createdById])
  @@map("activities")
}

model Task {
  id           String       @id @default(uuid(7)) @db.Uuid
  title        String       @db.VarChar(200)
  description  String?      @db.Text
  dueAt        DateTime?    @db.Timestamptz(6)
  status       TaskStatus   @default(TODO)
  priority     TaskPriority @default(MEDIUM)
  assignedToId String       @db.Uuid
  createdById  String       @db.Uuid
  clientId     String?      @db.Uuid
  ownerId      String?      @db.Uuid
  propertyId   String?      @db.Uuid
  dealId       String?      @db.Uuid
  completedAt  DateTime?    @db.Timestamptz(6)
  createdAt    DateTime     @default(now()) @db.Timestamptz(6)
  updatedAt    DateTime     @updatedAt @db.Timestamptz(6)

  assignedTo User      @relation("TaskAssignee", fields: [assignedToId], references: [id], onDelete: Restrict)
  createdBy  User      @relation("TaskCreator", fields: [createdById], references: [id], onDelete: Restrict)
  client     Client?   @relation(fields: [clientId], references: [id], onDelete: SetNull)
  owner      Owner?    @relation(fields: [ownerId], references: [id], onDelete: SetNull)
  property   Property? @relation(fields: [propertyId], references: [id], onDelete: SetNull)
  deal       Deal?     @relation(fields: [dealId], references: [id], onDelete: SetNull)

  @@index([assignedToId, status, dueAt])
  @@index([clientId])
  @@index([ownerId])
  @@index([propertyId])
  @@index([dealId])
  @@map("tasks")
}

// ───────────────────────── CHAT ─────────────────────────

model Conversation {
  id            String           @id @default(uuid(7)) @db.Uuid
  type          ConversationType
  propertyId    String?          @db.Uuid
  lastMessageAt DateTime?        @db.Timestamptz(6)
  createdAt     DateTime         @default(now()) @db.Timestamptz(6)
  updatedAt     DateTime         @updatedAt @db.Timestamptz(6)

  property     Property?                 @relation(fields: [propertyId], references: [id], onDelete: SetNull)
  participants ConversationParticipant[]
  messages     Message[]

  @@index([propertyId])
  @@index([lastMessageAt])
  @@map("conversations")
}

model ConversationParticipant {
  conversationId String    @db.Uuid
  userId         String    @db.Uuid
  joinedAt       DateTime  @default(now()) @db.Timestamptz(6)
  lastReadAt     DateTime? @db.Timestamptz(6)

  conversation Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  user         User         @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@id([conversationId, userId])
  @@index([userId])
  @@map("conversation_participants")
}

model Message {
  id             String    @id @default(uuid(7)) @db.Uuid
  conversationId String    @db.Uuid
  senderId       String    @db.Uuid
  body           String    @db.Text
  editedAt       DateTime? @db.Timestamptz(6)
  deletedAt      DateTime? @db.Timestamptz(6)
  createdAt      DateTime  @default(now()) @db.Timestamptz(6)

  conversation Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  sender       User         @relation(fields: [senderId], references: [id], onDelete: Restrict)

  @@index([conversationId, createdAt])
  @@index([senderId])
  @@map("messages")
}

// ─────────────────────── DOCUMENTS ───────────────────────

model Document {
  id           String       @id @default(uuid(7)) @db.Uuid
  type         DocumentType
  fileName     String       @db.VarChar(255)
  mimeType     String       @db.VarChar(100)
  sizeBytes    Int
  storageKey   String       @unique
  isPrivate    Boolean      @default(true)
  uploadedById String       @db.Uuid
  propertyId   String?      @db.Uuid
  dealId       String?      @db.Uuid
  clientId     String?      @db.Uuid
  ownerId      String?      @db.Uuid
  createdAt    DateTime     @default(now()) @db.Timestamptz(6)
  deletedAt    DateTime?    @db.Timestamptz(6)

  uploadedBy User      @relation(fields: [uploadedById], references: [id], onDelete: Restrict)
  property   Property? @relation(fields: [propertyId], references: [id], onDelete: SetNull)
  deal       Deal?     @relation(fields: [dealId], references: [id], onDelete: SetNull)
  client     Client?   @relation(fields: [clientId], references: [id], onDelete: SetNull)
  owner      Owner?    @relation(fields: [ownerId], references: [id], onDelete: SetNull)
  contract   Contract?

  @@index([propertyId])
  @@index([dealId])
  @@index([clientId])
  @@index([ownerId])
  @@map("documents")
}

// ──────────────────── NOTIFICATIONS & AUDIT ────────────────────

model Notification {
  id        String           @id @default(uuid(7)) @db.Uuid
  userId    String           @db.Uuid
  type      NotificationType
  title     String           @db.VarChar(200)
  body      String?          @db.Text
  data      Json?
  readAt    DateTime?        @db.Timestamptz(6)
  createdAt DateTime         @default(now()) @db.Timestamptz(6)

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, readAt, createdAt])
  @@map("notifications")
}

model AuditLog {
  id         String      @id @default(uuid(7)) @db.Uuid
  actorId    String?     @db.Uuid
  action     String      @db.VarChar(100)
  entityType String      @db.VarChar(50)
  entityId   String      @db.Uuid
  changes    Json?
  ipAddress  String?     @db.VarChar(45)
  requestId  String?     @db.VarChar(64)
  source     AuditSource @default(USER)
  createdAt  DateTime    @default(now()) @db.Timestamptz(6)

  actor User? @relation(fields: [actorId], references: [id], onDelete: SetNull)

  @@index([entityType, entityId, createdAt])
  @@index([actorId, createdAt])
  @@map("audit_logs")
}

// ──────────────────── AI ASSISTANT ────────────────────

enum AssistantRole {
  USER
  ASSISTANT
  TOOL
}

/**
 * One agent's chat with the assistant; kept 30 days (ai-assistant.md §6).
 */
model AssistantConversation {
  id        String   @id @default(uuid(7)) @db.Uuid
  userId    String   @db.Uuid
  // The start of the first message, for the conversation list.
  title     String   @db.VarChar(120)
  createdAt DateTime @default(now()) @db.Timestamptz(6)
  updatedAt DateTime @updatedAt @db.Timestamptz(6)

  user     User               @relation(fields: [userId], references: [id], onDelete: Cascade)
  messages AssistantMessage[]

  // The agent's list, newest first.
  @@index([userId, updatedAt])
  @@map("assistant_conversations")
}

// One step: the agent's text, the assistant's reply or tool call, or a
// tool's result. A tool step keeps the call and the summary the model saw.
model AssistantMessage {
  id             String        @id @default(uuid(7)) @db.Uuid
  conversationId String        @db.Uuid
  role           AssistantRole
  content        String?       @db.Text
  toolCallId     String?       @db.VarChar(100)
  toolName       String?       @db.VarChar(64)
  toolArguments  Json?
  toolResult     Json?
  // CRM records this step names, so a PDPA erasure finds it (pdpa.md).
  referencedIds  String[]      @default([]) @db.Uuid
  createdAt      DateTime      @default(now()) @db.Timestamptz(6)

  conversation AssistantConversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)

  @@index([conversationId, createdAt])
  // The 30-day retention job.
  @@index([createdAt])
  @@index([referencedIds], type: Gin)
  @@map("assistant_messages")
}
```

### Rules the schema cannot express (enforce in code or SQL)
- `Client.userId` must belong to a `CLIENT` user; `Owner.userId` to an `OWNER` user; `AgentProfile.userId` to an `AGENT` user. Check in the service.
- `Deal.dealType` must match `Property.listingType`.
- Status/stage changes go through the state machine (`engineering-principles.md` §3), and every deal stage change writes a `DealStageHistory` row in the **same transaction**.
- Add **CHECK constraints** with a custom SQL migration (§6.4) for: `price > 0`, `amount > 0`, `minBudget <= maxBudget`, `rating BETWEEN 1 AND 5`, `endDate > startDate`.
- Partial unique index for soft-deleted rows when needed, e.g. `CREATE UNIQUE INDEX ... WHERE "deletedAt" IS NULL` (custom SQL).

---

## 5. Indexing Strategy (Mandatory)

Indexes make reads fast; every index also slows writes and uses space. The goal: **every common query uses an index, and no index exists without a query that needs it.**

### 5.1 When to add an index
Add an index when a column is used in:
- a **foreign key** (always; Postgres does not index FKs automatically)
- a `where` filter on a large or growing table
- an `orderBy` used with pagination (`createdAt`, `scheduledAt`, `dueAt`)
- a join or `include`
- a uniqueness rule (`@unique` / `@@unique` creates the index)

Do **not** index:
- small, fixed tables (e.g. `lead_sources`)
- columns that are rarely queried
- boolean / very low-cardinality columns alone (`isActive`, `isCover`). Use them inside a composite or partial index instead
- the same leading columns twice (an index on `(a, b)` already serves queries on `a` alone)

### 5.2 Index types (PostgreSQL)

| Type | Use for | Prisma |
|---|---|---|
| **B-tree** (default) | equality, ranges, sorting: ids, FKs, status, dates, price | `@@index([field])` |
| **Composite B-tree** | queries filtering on several columns together | `@@index([a, b, c])` |
| **Unique** | natural uniqueness + fast lookup | `@unique`, `@@unique([a, b])` |
| **GIN** | array columns (`areas`, `propertyTypes`, `features`), `Json`, full-text | `@@index([field], type: Gin)` |
| **GIN + pg_trgm** | fast "contains" / fuzzy search on names, titles, cities (`ILIKE '%x%'`) | custom SQL migration |
| **Partial** | indexing only the rows queries care about (`WHERE "deletedAt" IS NULL`, unread notifications) | custom SQL migration |
| **BRIN** **(later)** | huge append-only tables ordered by time (audit logs) | custom SQL migration |

### 5.3 Composite index rules
- **Column order matters.** Put equality filters first, then range/sort columns last.
  - Query: `where agentId = ? and stage = ? order by updatedAt desc` → index `(agentId, stage, updatedAt)`.
- An index `(a, b, c)` serves queries on `a`, `a+b`, `a+b+c`, but **not** `b` or `c` alone.
- Prefer one good composite index over several single-column indexes for the same query.
- Match the index to the **real query** in the repository, not to guesses.

### 5.4 Planned indexes for main query patterns

| Query | Index |
|---|---|
| Agent's pipeline by stage | `deals (agentId, stage)` |
| Agent's calendar | `viewings (agentId, scheduledAt)` |
| Property's viewing schedule | `viewings (propertyId, scheduledAt)` |
| Upcoming viewings by status | `viewings (status, scheduledAt)` |
| Agent's clients by status | `clients (assignedAgentId, status)` |
| New leads list | `clients (status, createdAt)` |
| Public listing search | `properties (status, listingType, propertyType, price)`, `properties (city, district)` |
| Properties with features | GIN `properties (features)` |
| Match clients to a property (areas, types, budget) | GIN `client_preferences (areas)`, GIN `(propertyTypes)`, `(maxBudget)` |
| My tasks due soon | `tasks (assignedToId, status, dueAt)` |
| Timeline of a client / owner / deal | `activities (clientId, occurredAt)`, `(ownerId, occurredAt)`, `(dealId, occurredAt)` |
| Offers of a deal | `offers (dealId, createdAt)` |
| Deal history | `deal_stage_history (dealId, changedAt)` |
| Chat messages (paginated) | `messages (conversationId, createdAt)` |
| Inbox sorted by last message | `conversations (lastMessageAt)`, `conversation_participants (userId)` |
| Unread notifications | `notifications (userId, readAt, createdAt)` + partial index below |
| Audit trail of a record | `audit_logs (entityType, entityId, createdAt)` |
| Login / token lookups | unique `users (email)`, unique `refresh_tokens (tokenHash)` |

These are already in the schema (§4) except the custom SQL ones below. When a new query pattern is added, add its index in the same task.

### 5.5 Custom SQL indexes (add with `--create-only`, see §6.4)

```sql
-- Enable trigram search
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Fast "contains" search for clients, owners and listings
CREATE INDEX CONCURRENTLY IF NOT EXISTS clients_name_trgm_idx
  ON clients USING GIN (("firstName" || ' ' || "lastName") gin_trgm_ops);
CREATE INDEX CONCURRENTLY IF NOT EXISTS owners_name_trgm_idx
  ON owners USING GIN (("firstName" || ' ' || "lastName") gin_trgm_ops);
CREATE INDEX CONCURRENTLY IF NOT EXISTS properties_title_trgm_idx
  ON properties USING GIN (title gin_trgm_ops);

-- Partial indexes: only live (not soft-deleted) rows
CREATE INDEX CONCURRENTLY IF NOT EXISTS properties_live_status_idx
  ON properties (status, "listingType", price) WHERE "deletedAt" IS NULL;
CREATE INDEX CONCURRENTLY IF NOT EXISTS clients_live_agent_idx
  ON clients ("assignedAgentId", status) WHERE "deletedAt" IS NULL;

-- Unread notifications only
CREATE INDEX CONCURRENTLY IF NOT EXISTS notifications_unread_idx
  ON notifications ("userId", "createdAt" DESC) WHERE "readAt" IS NULL;

-- Unique email among live users only (if soft-deleted users must free their email)
-- CREATE UNIQUE INDEX CONCURRENTLY users_email_live_key ON users (email) WHERE "deletedAt" IS NULL;
```

Notes:
- `CREATE INDEX CONCURRENTLY` cannot run inside a transaction. Put each such statement in its **own migration file** with nothing else in it.
- Queries must match the index expression exactly to use it (e.g. search on `firstName || ' ' || lastName` with `ILIKE`). Write those queries with `$queryRaw` tagged templates in the repository.
- Comment each custom index in the migration file: which query it serves.

### 5.6 Verify every index
- Check slow or new queries with `EXPLAIN (ANALYZE, BUFFERS)` on realistic seed data (enough rows, e.g. 10k+ properties in a perf seed).
- Good sign: `Index Scan` / `Index Only Scan` / `Bitmap Index Scan`. Bad sign on big tables: `Seq Scan` + large `rows removed by filter`.
- Log slow queries (> 500 ms) (`maintainability.md` §1) and review them regularly.
- Neon: use its query monitoring / `pg_stat_statements` to find the slowest and most frequent queries.
- Find unused indexes (`pg_stat_user_indexes` with `idx_scan = 0`) and remove them in a migration.

### 5.7 Naming & maintenance
- Prisma names indexes automatically (`<table>_<columns>_idx`); keep the defaults for Prisma indexes.
- Custom SQL indexes follow the same pattern: `<table>_<purpose>_idx`.
- Adding an index to a **large existing table** in production → custom SQL with `CONCURRENTLY` (§6.3), never a plain `CREATE INDEX` that locks writes.
- Every index change is a migration. Never create or drop indexes by hand in Neon.

---

## 6. Migration Workflow (Mandatory)

**Every time `schema.prisma` changes, create a migration in the same task. No exceptions.**

### 6.1 Local development (Docker)
```bash
# 1. Edit prisma/schema.prisma
# 2. Create + apply the migration with a clear snake_case name
npx prisma migrate dev --name add_viewing_rating
# 3. Review the generated SQL in prisma/migrations/<timestamp>_add_viewing_rating/migration.sql
# 4. Regenerate the client (migrate dev does this, but be explicit in scripts)
npx prisma generate
# 5. Update seed.ts if needed, then run tests
```

- Migration names describe the change: `create_properties`, `add_deal_lost_reason`, `index_viewings_agent_date`.
- **One logical change per migration.** Do not batch unrelated changes.
- Commit `schema.prisma` **and** the migration folder **together** in the same commit.
- **Never edit a migration that has been committed/applied.** Create a new one instead.
- **Never delete migrations** from `prisma/migrations/`.
- Never use `prisma db push` for real changes (prototyping on a throwaway DB only).
- If the local DB gets messy: `npx prisma migrate reset` (local only; wipes data and re-seeds).

### 6.2 Production (Neon)
```bash
npx prisma migrate deploy
```
- Runs **only** in the deploy pipeline (Railway pre-deploy/release command or CI), using `DIRECT_URL`.
- **Never** run `migrate dev`, `migrate reset` or `db push` against Neon.
- A failed migration stops the deployment.
- Test risky migrations first on a **Neon branch** (copy of production).
- Check status anytime: `npx prisma migrate status`.

### 6.3 Safe (backward-compatible) changes: expand → migrate → contract
The old app version must keep working while the new one deploys (`maintainability.md` §9).

| Change | Safe way |
|---|---|
| Add a column | Add as nullable or with a default |
| Make a column required | 1) add nullable → 2) backfill data → 3) make required in a later migration |
| Rename a column/table | 1) add new → 2) copy data + write both → 3) switch reads → 4) drop old later |
| Drop a column/table | Stop using it in code first; drop in a **later** release |
| Change a type | Add a new column, migrate data, switch, drop old |
| Add an enum value | Safe. Removing/renaming a value follows the rename steps |
| Add an index on a big table | Custom SQL with `CREATE INDEX CONCURRENTLY` |

### 6.4 Custom SQL migrations
For things Prisma cannot generate (CHECK constraints, partial indexes, extensions like `pg_trgm`, data backfills, `CREATE INDEX CONCURRENTLY`):
```bash
npx prisma migrate dev --create-only --name add_check_constraints
# edit the generated migration.sql, then:
npx prisma migrate dev
```
- Data backfills on large tables run in batches (prefer a one-off script or queue job over a giant `UPDATE`).
- Document non-obvious custom SQL with a comment at the top of the migration file.

### 6.5 Migration review checklist
- [ ] Generated SQL reviewed. No unexpected `DROP` or data loss.
- [ ] Backward compatible with the currently deployed app.
- [ ] Indexes added for new foreign keys / filters.
- [ ] Large-table operations will not lock the table for long.
- [ ] Seed script still runs.
- [ ] Schema + migration committed together.

---

## 7. Seeding

- `prisma/seed.ts` creates realistic demo data: 1 admin, several agents, clients (with preferences), owners, properties (with images), viewings, deals in every stage, offers, contracts, activities, tasks, conversations.
- Includes demo login accounts for **every role** (documented in the README, local/dev only).
- **Idempotent:** uses `upsert` or clears demo data first, so it can run many times.
- **Never runs in production automatically.** Production may only get required reference data (e.g. default lead sources) via a separate, explicit script.
- Passwords in seed data are hashed with the same hasher as the app.
- Run: `npx prisma db seed`.

---

## 8. Query Best Practices

(Full rules in `scalability.md` §7 and `security.md` §2–§3.)

- All queries live in **repositories**.
- Every query in a repository is backed by an index (§5). New query pattern → new index in the same task.
- Always `select` only needed fields; never return full models to the client. Never select `passwordHash` unless doing an auth check.
- Scope by the current user for ownership (`where: { id, agentId }`), not "fetch then check."
- Every list is paginated with a max page size; cursor pagination for large lists.
- No N+1: use `include`/`select` relations or `in` queries.
- Multi-step writes in `prisma.$transaction`. No external calls inside transactions.
- Optimistic concurrency on contested records (`Deal.version`: `update where { id, version }` then increment).
- Use `$queryRaw` tagged templates only; never `$queryRawUnsafe` with input.
- Map Prisma errors to domain errors (`P2002` → `409 ..._ALREADY_EXISTS`, `P2025` → `404 ..._NOT_FOUND`, `P2003` → `409 ..._IN_USE`).
- Convert `Decimal` to string in API responses (never to JS `number` for money).

---

## 9. Local Docker Database

`docker-compose.yml` (relevant part):
```yaml
services:
  postgres:
    image: postgres:17-alpine   # match the Neon Postgres major version
    environment:
      POSTGRES_USER: realtia
      POSTGRES_PASSWORD: realtia
      POSTGRES_DB: realtia
    ports:
      - "127.0.0.1:5432:5432"
    volumes:
      - postgres-data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U realtia"]
      interval: 5s
      retries: 10

volumes:
  postgres-data:
```

Useful scripts in `apps/api/package.json`:
```json
{
  "scripts": {
    "postinstall": "prisma generate",
    "db:migrate": "prisma migrate dev",
    "db:deploy": "prisma migrate deploy",
    "db:reset": "prisma migrate reset",
    "db:seed": "prisma db seed",
    "db:studio": "prisma studio",
    "db:status": "prisma migrate status"
  }
}
```

---

## 10. Future (AI phase)

Prepared now, added later through normal migrations:
- `pgvector` extension + embedding columns (e.g. on `Property`, `ClientPreference`) via custom SQL migration.
- Structured preferences, stage history, viewing feedback, offer history and lost reasons are already stored. These are the training/matching signals AI will need. Keep them complete and accurate.

---

## 11. Database Checklist (every task)

- [ ] Schema follows naming, type and index conventions.
- [ ] Money uses `Decimal` + `currency`; times use `Timestamptz`.
- [ ] Every relation has an explicit `onDelete`; every FK is indexed.
- [ ] Every new query has a matching index (§5); checked with `EXPLAIN ANALYZE` when in doubt.
- [ ] No useless or duplicate indexes.
- [ ] Schema changed → migration created, reviewed and committed with it.
- [ ] Migration is backward compatible (expand → migrate → contract).
- [ ] Seed updated for new entities/fields.
- [ ] Queries only in repositories, scoped, paginated, with `select`.
- [ ] Multi-step writes use transactions.