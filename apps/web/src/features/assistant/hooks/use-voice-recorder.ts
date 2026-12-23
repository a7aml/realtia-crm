"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { assistantApi } from "../api/assistant-api";
import { describeAssistantError } from "../error-messages";

/** ai-assistant.md §5: a recording is at most 60 seconds. */
export const MAX_RECORDING_SECONDS = 60;
// Chrome, Edge and Firefox record webm/opus; Safari records mp4.
const TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];

export type VoiceState = "idle" | "recording" | "transcribing";

function supportedType(): string | null {
  if (typeof window === "undefined" || !("MediaRecorder" in window)) {
    return null;
  }
  return TYPES.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

export const recordingClock = (seconds: number) =>
  `0:${String(seconds).padStart(2, "0")}`;

/**
 * Records one clip with the browser's MediaRecorder and turns it into text.
 * The text goes to `onText` (the input box); nothing is sent by itself.
 */
export function useVoiceRecorder(onText: (text: string) => void) {
  const [state, setState] = useState<VoiceState>("idle");
  const [seconds, setSeconds] = useState(0);
  const [type] = useState(supportedType);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<number | null>(null);
  const onTextRef = useRef(onText);
  useEffect(() => {
    onTextRef.current = onText;
  });

  const stopTimer = () => {
    if (timer.current !== null) window.clearInterval(timer.current);
    timer.current = null;
  };

  // Leaving mid-recording turns the microphone off and keeps nothing.
  useEffect(
    () => () => {
      stopTimer();
      const active = recorder.current;
      if (active && active.state !== "inactive") {
        active.onstop = null;
        active.stop();
        active.stream.getTracks().forEach((track) => track.stop());
      }
    },
    [],
  );

  const transcribe = async (clip: Blob) => {
    setState("transcribing");
    try {
      const { text } = await assistantApi.transcribe(clip);
      if (text.trim()) onTextRef.current(text.trim());
      else toast("Nothing was heard. Try again, closer to the microphone.");
    } catch (error) {
      toast.error(describeAssistantError(error).message);
    } finally {
      setState("idle");
    }
  };

  const start = useCallback(async () => {
    if (type === null || recorder.current) return;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      toast.error(
        "Allow the microphone in your browser to use voice. You can still type.",
      );
      return;
    }
    const media = new MediaRecorder(stream, type ? { mimeType: type } : {});
    const chunks: Blob[] = [];
    media.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    media.onstop = () => {
      stopTimer();
      stream.getTracks().forEach((track) => track.stop());
      recorder.current = null;
      const clip = new Blob(chunks, { type: media.mimeType });
      if (clip.size > 0) void transcribe(clip);
      else setState("idle");
    };
    recorder.current = media;
    media.start();
    setSeconds(0);
    setState("recording");
    const startedAt = Date.now();
    timer.current = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      setSeconds(elapsed);
      if (elapsed >= MAX_RECORDING_SECONDS) media.stop();
    }, 250);
  }, [type]);

  const stop = useCallback(() => recorder.current?.stop(), []);

  return { state, seconds, supported: type !== null, start, stop };
}
