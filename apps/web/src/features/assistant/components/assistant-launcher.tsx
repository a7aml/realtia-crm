"use client";

import {
  History,
  Keyboard,
  ListChecks,
  MessageSquarePlus,
  Mic,
  Sparkle,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { HINTS } from "../capabilities";
import { useAssistantChat } from "../hooks/use-assistant-chat";
import {
  CapabilitiesView,
  ChatView,
  HistoryView,
  VoiceView,
} from "./assistant-views";

type View = "voice" | "chat" | "capabilities" | "history";

const HINT_SEEN_KEY = "realtia.assistant.hint-seen";
const HINT_DELAY_MS = 1500;
const HINT_SHOWN_MS = 9000;

/** One tip per session, shown once beside the button (no looping). */
function useHint(open: boolean) {
  const [hint, setHint] = useState<string | null>(null);
  useEffect(() => {
    if (sessionStorage.getItem(HINT_SEEN_KEY)) return;
    const show = window.setTimeout(() => {
      setHint(HINTS[Math.floor(Math.random() * HINTS.length)] ?? null);
      sessionStorage.setItem(HINT_SEEN_KEY, "1");
    }, HINT_DELAY_MS);
    const hide = window.setTimeout(
      () => setHint(null),
      HINT_DELAY_MS + HINT_SHOWN_MS,
    );
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(hide);
    };
  }, []);
  return { hint: open ? null : hint, dismiss: () => setHint(null) };
}

const VIEW_TABS: { view: View; label: string; icon: typeof Mic }[] = [
  { view: "voice", label: "Voice", icon: Mic },
  { view: "chat", label: "Chat", icon: Keyboard },
  { view: "capabilities", label: "What I can do", icon: ListChecks },
];

/**
 * ai-assistant.md §9: a floating button on every agent page. A tap opens
 * the assistant listening (voice first); Chat and "What I can do" are one
 * tap away. The conversation stays while the agent moves between pages.
 */
export function AssistantLauncher() {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("voice");
  // Each opening by the button starts listening once.
  const [listenToken, setListenToken] = useState(0);
  const chat = useAssistantChat();
  const { hint, dismiss } = useHint(open);
  const close = () => setOpen(false);

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      dismiss();
      setView("voice");
      setListenToken((token) => token + 1);
    }
  };

  return (
    <div className="fixed right-4 bottom-4 z-40 flex items-end gap-3 sm:right-6 sm:bottom-6">
      {hint && (
        <div
          role="status"
          className="mb-2 flex max-w-64 animate-in items-start gap-2 rounded-lg border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-md fade-in-0 slide-in-from-right-2 duration-(--motion-base) ease-enter"
        >
          <p className="min-w-0 flex-1">{hint}</p>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss tip"
            className="-mr-1 rounded-md p-0.5 text-muted-foreground hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
      <Popover open={open} onOpenChange={onOpenChange}>
        <PopoverTrigger
          render={
            <Button
              className="size-14 rounded-full shadow-lg"
              aria-label={open ? "Close assistant" : "Open assistant"}
            >
              {open ? (
                <X className="size-6" aria-hidden="true" />
              ) : (
                <Sparkle className="size-6" aria-hidden="true" />
              )}
            </Button>
          }
        />
        <PopoverContent
          side="top"
          align="end"
          sideOffset={12}
          className="flex h-[min(36rem,calc(100dvh-7rem))] w-[min(26rem,calc(100vw-2rem))] gap-0 p-0"
        >
          <div className="flex items-start justify-between gap-2 border-b p-4 pb-3">
            <div className="flex min-w-0 flex-col gap-0.5">
              <PopoverTitle className="text-base font-semibold">
                Assistant
              </PopoverTitle>
              <PopoverDescription className="text-xs text-muted-foreground">
                Acts with your permissions. Every change is in the audit log.
              </PopoverDescription>
            </div>
            <div className="flex shrink-0 gap-1">
              <Button
                variant={view === "history" ? "secondary" : "ghost"}
                size="icon"
                aria-label="Conversation history"
                aria-pressed={view === "history"}
                title="History"
                onClick={() => setView(view === "history" ? "chat" : "history")}
              >
                <History aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="New conversation"
                title="New conversation"
                onClick={() => {
                  chat.startNew();
                  setView("voice");
                }}
              >
                <MessageSquarePlus aria-hidden="true" />
              </Button>
            </div>
          </div>

          <nav
            aria-label="Assistant views"
            className="flex gap-1 border-b px-3 py-2"
          >
            {VIEW_TABS.map((tab) => (
              <Button
                key={tab.view}
                variant={view === tab.view ? "secondary" : "ghost"}
                aria-pressed={view === tab.view}
                onClick={() => setView(tab.view)}
              >
                <tab.icon aria-hidden="true" />
                {tab.label}
              </Button>
            ))}
          </nav>

          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
            {view === "voice" && (
              <VoiceView
                key={listenToken}
                chat={chat}
                onNavigate={close}
                autoStart
              />
            )}
            {view === "chat" && <ChatView chat={chat} onNavigate={close} />}
            {view === "capabilities" && (
              <CapabilitiesView
                onTry={(text) => {
                  chat.setDraft(text);
                  setView("chat");
                }}
              />
            )}
            {view === "history" && (
              <HistoryView
                onOpen={(id) => {
                  chat.open(id);
                  setView("chat");
                }}
              />
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
