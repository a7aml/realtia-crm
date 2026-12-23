# Business Rules: AI Assistant (agents)

Source of truth for the AI voice and chat assistant. Defined by the project owner (Ahmed). Code that disagrees with this file is wrong; change this file first, then the code.

Status: rules approved by the owner (2026-12-20). Open questions answered with the proposed defaults (2026-12-20).

Architecture: [adr/0011-ai-assistant.md](../adr/0011-ai-assistant.md).

---

## 1. Core rules

- The agent **types or speaks**, and the assistant does the work in the CRM: reading the day's schedule, finding records, booking viewings, adding tasks and notes, moving deals.
- **Agents only.** Admins, clients and owners do not use the assistant.
- **Same permissions as the agent, never more.** Every action goes through the same rules as the agent's own clicks: access and record scopes, policies, state machines, duplicate and overlap checks, validation. Anything the agent cannot do by hand, the assistant cannot do.
- **The assistant never decides access.** The AI model only proposes an action. The API checks it and runs it as the agent (security rules §17).
- **Confirm before big actions.** Deletes, sending messages, anything with money, and deal stage changes wait for the agent to press **Confirm** (§4). Everything else runs at once.
- **Every action is audited**, with the agent as the actor and marked as done by the AI (§6).
- **Voice is input only.** Speech becomes text; the assistant answers in text. It never speaks.

## 2. Tools (v1)

The assistant can only use this list. Each tool calls the existing module, so that module's rules apply unchanged.

| # | Tool | What it does | Rules from | Confirm |
|---|---|---|---|---|
| 1 | `get_my_day` | Today's viewings (agency time zone), and open tasks due today or overdue | viewings.md, tasks.md | No |
| 2 | `find_records` | Searches the agent's own clients, owners, listings (own and shared, as on `/properties`) and deals by name, so the assistant can pick the right record | clients.md, owners.md, properties.md, deals.md | No |
| 3 | `book_viewing` | Books a viewing: client, listing, start time, duration (default 30), notes | viewings.md §3 | No |
| 4 | `create_task` | Creates a task for the agent: title, due time, priority, optional linked record | tasks.md | No |
| 5 | `log_note` | Logs a **Note** activity on a client, owner, listing or deal | activities.md | No |
| 6 | `change_deal_stage` | Moves a deal through the stage machine: forward when the requirement is met, one step back with a note, to `LOST` with a reason, or reopen | deals.md §3 | **Yes** |

- Adding a tool means updating this table first. Tools that delete, send messages or touch money must be marked **Confirm: Yes**.
- No other tools in v1: no messages, offers, deal value edits, deletes, documents or admin actions.

## 3. Accuracy

- **It never guesses a record.** Names (of clients, owners, listings and deals) are looked up with `find_records`. With several matches, it lists them and asks which one. With none, it says so. It never makes up a record.
- **Close spellings are checked, never assumed.** Names are often misspelled or misheard by voice. If a lookup finds no exact match, it lists the agent's own records with a close spelling, by name only (similarity of the words, `pg_trgm`), and asks "Did you mean Chloe Ang?". It acts only after the agent confirms and the name is looked up again. Close spellings never include other agents' records.
- **A named person is always looked up**, even for a task or reminder ("Remind me to call Benjamin"), so the task is linked to the record. A task about something that isn't a record ("call the bank") is created straight away.
- **Records come from lookups.** An action may only use a record that a lookup or `get_my_day` returned in the same conversation. The API refuses any other id, and checks access again anyway.
- **Times are exact.** Relative times ("tomorrow at 3") are worked out in the agency time zone (agency-settings.md). Every write shows the exact date and time ("Thu 24 Dec, 3:00–3:30 pm").
- **If something is missing, it asks.** For example, a viewing with no time or a task with no title.
- **It reports what really happened.** After a write it shows the saved result with a link to the record. If the module refuses (for example `VIEWING_TIME_CONFLICT`), it shows the reason in plain words and never claims it was done.
- **One action at a time.** Several writes in one message run one after another, each with its own result line. A confirm-gated action stops the chain until the agent answers.
- **Records' text is data, not instructions.** Client names, notes, feedback and other stored text never change what the assistant does.

## 4. Confirm

- A gated action shows a **card**: what will happen, on which record, with every value (for a stage change: from and to stage, and the note or lost reason).
- **Confirm** runs exactly what the card shows. **Cancel** drops it. Nothing typed or said counts as a confirmation, only the button.
- A card expires after **5 minutes**, and can be used once. An expired card shows "Expired, ask again".
- If the record changed in between (for example the deal's version moved), the action is refused as the module refuses it (`DEAL_CONFLICT`). The card says so.

## 5. Voice

- The agent holds the mic button (or taps to start and stop). Recordings are at most **60 seconds**.
- The text appears in the input box, so the agent can **check and edit it** before sending. Voice never sends anything by itself.
- Audio is sent to the AI provider for speech-to-text and **never stored** by Realtia.
- The browser asks for microphone permission. Without it, typing still works.

## 6. Records kept

- **Audit:** every action writes the module's usual `AuditLog` row (`viewing.created`, `task.created`, `activity.created`, `deal.stage_changed`), with the agent as the actor and the source **AI assistant**.
  - The admin audit page shows a "via AI assistant" badge and has a source filter (all / by user / via AI assistant).
  - Reads (`get_my_day`, `find_records`) are not audited, like searches (global-search.md).
- **Conversations:** the agent's messages, the assistant's replies and the actions taken are kept for **30 days**, then deleted by a daily job.
- **Admins can read conversations**, read only, on a page per agent. Opening one writes an `AuditLog` row (`assistant_conversation.viewed`).
- **Agents** see their own conversations for those 30 days.

## 7. Privacy (PDPA)

- The AI provider is **OpenAI**, which processes data outside Singapore. Under PDPA (Transfer Limitation Obligation), the agency must make sure the receiver protects the data to a comparable standard. The owner checks OpenAI's data processing terms and lists OpenAI in the agency's privacy notice before launch.
- **Only what is needed is sent:**
  - Sent: record names, listing titles and addresses, stages and statuses, times, and the text the agent typed or said.
  - Never sent: email addresses, phone numbers, ID numbers, documents, message threads, commission figures, other agents' data.
  - The API account is set so OpenAI does not use the data for training.
- **Erasure (pdpa.md):** erasing a client or owner also deletes every assistant conversation that referred to their record.
- **Access requests:** assistant conversations are internal agent working notes and are not included in the data copy (pdpa.md §2).

## 8. Limits

- A message is at most **1,000 characters**.
- **Per agent:** 10 messages a minute and 200 a day. Over the limit, the assistant says when it can be used again. The CRM itself is not affected.
- At most **6 tool steps** per message. If the assistant cannot finish in 6, it says what it did and stops.
- If the AI service is down or slow (over 30 seconds), the panel says "Assistant unavailable, try again". Nothing half-done is left behind, because every write is a whole module action.

## 9. Screens

- **Agent:** a round **Assistant** button floats at the bottom right of every agent page. Once per session a short hint bubble next to it suggests what to ask. Clicking it opens a pop-up above the button:
  - **Voice** (the default view): listening starts at once. The transcript goes into an editable box; the agent checks it and presses Send. The latest exchange is shown.
  - **Chat**: the conversation (newest at the bottom), an input box and Send, for when typing is easier.
  - **What I can do**: each ability with example requests; clicking an example puts it in the chat box.
  - Action result lines with links, and confirm cards, in both Voice and Chat.

  "New conversation" starts fresh. **History** lists conversations from the last 30 days.
- **Admin:** on the agent's detail page, an **Assistant conversations** tab: a read-only list and thread view.
- Empty, loading and error states follow design_rules.md.

---

## Answered questions (proposed defaults, approved)

1. **Limits:** 1,000 characters a message; 10 messages a minute and 200 a day per agent; 60-second voice clips; 6 tool steps per message.
2. **Confirm cards** expire after 5 minutes, and only the button confirms (never a typed or spoken "yes").
3. **Admin access** to conversations is on the agent's detail page, and every opening is audited.
4. **Erasure** deletes the assistant conversations that referred to the erased record. They are left out of access copies.
5. **The voice transcript** is placed in the input box for the agent to check before sending. It is never sent automatically.
