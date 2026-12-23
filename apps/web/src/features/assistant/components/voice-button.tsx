"use client";

import { Loader2, Mic, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { recordingClock, useVoiceRecorder } from "../hooks/use-voice-recorder";

interface VoiceButtonProps {
  disabled: boolean;
  /** What was said: it goes into the input box, never sent by itself. */
  onText: (text: string) => void;
}

/** The chat view's small mic: tap to record, tap again to stop. */
export function VoiceButton({ disabled, onText }: VoiceButtonProps) {
  const voice = useVoiceRecorder(onText);
  if (!voice.supported) {
    return (
      <Button
        type="button"
        variant="outline"
        size="icon"
        disabled
        aria-label="Voice input is not supported in this browser"
        title="Voice input is not supported in this browser"
      >
        <Mic aria-hidden="true" />
      </Button>
    );
  }
  if (voice.state === "recording") {
    return (
      <Button
        type="button"
        variant="destructive"
        onClick={voice.stop}
        aria-label={`Stop recording, ${recordingClock(voice.seconds)} of 1:00`}
      >
        <Square aria-hidden="true" />
        <span aria-hidden="true">{recordingClock(voice.seconds)}</span>
      </Button>
    );
  }
  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      disabled={disabled || voice.state === "transcribing"}
      onClick={() => void voice.start()}
      aria-label={
        voice.state === "transcribing"
          ? "Turning speech into text"
          : "Speak your message"
      }
      title="Speak your message (up to 60 seconds)"
    >
      {voice.state === "transcribing" ? (
        <Loader2 className="animate-spin" aria-hidden="true" />
      ) : (
        <Mic aria-hidden="true" />
      )}
    </Button>
  );
}
