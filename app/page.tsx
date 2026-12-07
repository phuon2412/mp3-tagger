"use client";

import { AppSidebar, type AppSection } from "@/components/app-sidebar";
import { ModeToggle } from "@/components/mode-toggle";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Textarea } from "@/components/ui/textarea";
import { fingerprintAudio } from "@/lib/client/fingerprint";
import { clearLegacyApiSettings } from "@/lib/client/legacy-settings";
import { defaultDownloadName, isValidDownloadName, normalizeDownloadName } from "@/lib/client/download-name";
import { emptyTags, inferTagsFromFilename, mergeSuggestedTags, readTags } from "@/lib/client/read-tags";
import { writeTags } from "@/lib/client/write-tags";
import type {
  Candidate,
  ExistingMetadata,
  FlowPhase,
  HistoryEntry,
  IdentifyRequest,
  IdentifyResponse,
  TagValues,
} from "@/lib/types";
import {
  AlertCircle,
  ArrowDownToLine,
  AudioLines,
  Check,
  CheckCircle2,
  Clock3,
  FileAudio2,
  FileMusic,
  ImagePlus,
  LoaderCircle,
  Music2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import type { DragEvent } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

const HISTORY_KEY = "tagger-history-v1";
const lyricsLanguages = [
  { value: "eng", label: "English" },
  { value: "vie", label: "Vietnamese" },
  { value: "jpn", label: "Japanese" },
  { value: "kor", label: "Korean" },
  { value: "zho", label: "Chinese" },
  { value: "fra", label: "French" },
  { value: "deu", label: "German" },
  { value: "spa", label: "Spanish" },
  { value: "ita", label: "Italian" },
  { value: "por", label: "Portuguese" },
  { value: "rus", label: "Russian" },
  { value: "tha", label: "Thai" },
  { value: "ind", label: "Indonesian" },
  { value: "hin", label: "Hindi" },
  { value: "ara", label: "Arabic" },
  { value: "und", label: "Undetermined" },
];
const tagsSchema = z.object({
  title: z.string(),
  artist: z.string(),
  album: z.string(),
  albumArtist: z.string(),
  year: z.string(),
  genre: z.string(),
  trackNumber: z.string(),
});
const historySchema = z.array(
  z.object({
    id: z.string(),
    filename: z.string(),
    tags: tagsSchema,
    taggedAt: z.string(),
  }),
);
const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});
const identifyResponseSchema = z.object({
  candidates: z.array(
    z.object({
      id: z.string(),
      tags: tagsSchema,
      confidence: z.number().min(0).max(1),
      source: z.literal("acoustid"),
    }),
  ),
});

const fields: { key: keyof TagValues; label: string; placeholder: string }[] = [
  { key: "title", label: "Title", placeholder: "Track title" },
  { key: "artist", label: "Artist", placeholder: "Artist name" },
  { key: "album", label: "Album", placeholder: "Album title" },
  { key: "albumArtist", label: "Album artist", placeholder: "Album artist" },
  { key: "year", label: "Year", placeholder: "2024" },
  { key: "genre", label: "Genre", placeholder: "Indie pop" },
  { key: "trackNumber", label: "Track", placeholder: "1 or 1/12" },
];

const phaseLabels: { id: FlowPhase; label: string }[] = [
  { id: "reading", label: "Read tags" },
  { id: "fingerprinting", label: "Fingerprint" },
  { id: "identifying", label: "Find metadata" },
  { id: "results", label: "Review & save" },
];

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "Unknown duration";
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60);
  return `${minutes}:${remainder.toString().padStart(2, "0")}`;
}

function isWorking(phase: FlowPhase): boolean {
  return ["reading", "fingerprinting", "identifying"].includes(phase);
}

function progressFor(phase: FlowPhase): number {
  if (phase === "reading") return 20;
  if (phase === "fingerprinting") return 48;
  if (phase === "identifying") return 76;
  if (["results", "low-confidence", "no-match", "success"].includes(phase)) return 100;
  return 0;
}

function FieldInput({
  id,
  label,
  value,
  placeholder,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <Input id={id} value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}

function readCandidateResponse(value: unknown): IdentifyResponse {
  return identifyResponseSchema.parse(value);
}

export default function Home() {
  const [section, setSection] = useState<AppSection>("tagger");
  const [phase, setPhase] = useState<FlowPhase>("empty");
  const [file, setFile] = useState<File | null>(null);
  const [metadata, setMetadata] = useState<ExistingMetadata | null>(null);
  const [tags, setTags] = useState<TagValues>(emptyTags);
  const [lyrics, setLyrics] = useState("");
  const [lyricsLanguage, setLyricsLanguage] = useState("eng");
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [selectedCandidate, setSelectedCandidate] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [dragging, setDragging] = useState(false);
  const [fingerprintStatus, setFingerprintStatus] = useState<"ready" | "skipped" | null>(null);
  const [fingerprintNote, setFingerprintNote] = useState<string | null>(null);
  const [identifyNote, setIdentifyNote] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [replacementCover, setReplacementCover] = useState<File | undefined>();
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [downloadedFilename, setDownloadedFilename] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      clearLegacyApiSettings(window.sessionStorage);
    } catch {
      toast.error("Old API settings could not be removed from this tab's storage. Clear the site's session storage manually.");
    }
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(HISTORY_KEY);
      if (saved) {
        const parsed = historySchema.parse(JSON.parse(saved));
        window.requestAnimationFrame(() => setHistory(parsed));
      }
    } catch {
      toast.error("Local history could not be read in this browser.");
    }
  }, []);

  useEffect(() => {
    const picture = metadata?.pictures[0];
    const previewBlob = replacementCover
      ? replacementCover
      : picture
        ? new Blob([Uint8Array.from(picture.data).buffer], { type: picture.mimeType })
        : undefined;
    const objectUrl = previewBlob ? URL.createObjectURL(previewBlob) : null;
    const frame = window.requestAnimationFrame(() => setCoverPreview(objectUrl));
    return () => {
      window.cancelAnimationFrame(frame);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [metadata, replacementCover]);

  const setField = (field: keyof TagValues, value: string) => {
    setTags((current) => ({ ...current, [field]: value }));
  };

  /**
   * Looks up candidates while preserving existing fields when suggestions are blank.
   * Lookup failures and missing fingerprints leave original tags available for manual review.
   */
  const identify = useCallback(async (pickedFile: File, localMetadata: ExistingMetadata, fingerprint?: string) => {
    setPhase("identifying");
    setIdentifyNote(null);
    setErrorMessage(null);

    try {
      const request: IdentifyRequest = {
        filename: pickedFile.name,
        durationSec: localMetadata.durationSec,
        ...(fingerprint ? { fingerprint } : {}),
        existingTags: localMetadata.tags,
      };
      const response = await fetch("/api/identify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
      });
      if (!response.ok) {
        let responseBody: unknown;
        try {
          responseBody = await response.json();
        } catch {
          responseBody = undefined;
        }
        const apiError = apiErrorSchema.safeParse(responseBody);
        const message = apiError.success
          ? `${apiError.data.error.message} [${apiError.data.error.code}]`
          : response.status === 429
            ? "The metadata service is rate limited."
            : `Metadata lookup is unavailable (HTTP ${response.status}).`;
        throw new Error(`${message} You can continue with manual tags.`);
      }

      const result = readCandidateResponse(await response.json());
      setCandidates(result.candidates);
      if (result.candidates.length === 0) {
        setPhase("no-match");
        setIdentifyNote(
          fingerprint
            ? "No matches found. Review or enter the tags below."
            : "No fingerprint was available. Review or enter the tags below.",
        );
        setTags(mergeSuggestedTags(inferTagsFromFilename(pickedFile.name), localMetadata.tags));
        return;
      }

      const best = result.candidates[0];
      setSelectedCandidate(best.id);
      setTags(mergeSuggestedTags(localMetadata.tags, best.tags));
      setPhase(best.confidence < 0.6 ? "low-confidence" : "results");
    } catch (error) {
      setCandidates([]);
      setPhase("no-match");
      setIdentifyNote(
        error instanceof Error ? error.message : "Metadata lookup failed. You can continue with manual tags.",
      );
      setTags(mergeSuggestedTags(inferTagsFromFilename(pickedFile.name), localMetadata.tags));
    }
  }, []);

  /**
   * Reads a selected MP3 locally and initializes the review and download state.
   * @param pickedFile - MP3 selected by the user.
   * @returns A promise that resolves after local reading and identification settle.
   */
  const handleFile = useCallback(
    async (pickedFile: File) => {
      if (!pickedFile.name.toLowerCase().endsWith(".mp3")) {
        setErrorMessage("Choose an MP3 file to continue.");
        setPhase("error");
        return;
      }

      setFile(pickedFile);
      setDownloadedFilename(defaultDownloadName(pickedFile.name));
      setMetadata(null);
      setLyrics("");
      setLyricsLanguage("eng");
      setCandidates([]);
      setSelectedCandidate(null);
      setReplacementCover(undefined);
      setIdentifyNote(null);
      setFingerprintStatus(null);
      setFingerprintNote(null);
      setErrorMessage(null);
      setPhase("reading");

      let existing: ExistingMetadata;
      try {
        existing = await readTags(pickedFile);
      } catch {
        setErrorMessage("This MP3 could not be read. It may be damaged or use an unsupported format.");
        setPhase("error");
        return;
      }

      setMetadata(existing);
      setLyrics(existing.lyrics[0] ?? "");
      setLyricsLanguage(existing.lyricsLanguage ?? "eng");
      setPhase("fingerprinting");
      let fingerprint: string | undefined;
      try {
        fingerprint = await fingerprintAudio(pickedFile);
        if (fingerprint) {
          setFingerprintStatus("ready");
          setFingerprintNote(
            "A compact acoustic fingerprint was created locally from up to the first 120 seconds of audio.",
          );
        } else {
          setFingerprintStatus("skipped");
          setFingerprintNote(
            "No fingerprint was produced. You can review or enter tags manually.",
          );
        }
      } catch {
        setFingerprintStatus("skipped");
        setFingerprintNote(
          "Audio fingerprinting is unavailable for this file. No audio is uploaded; you can review or enter tags manually.",
        );
      }

      await identify(pickedFile, existing, fingerprint);
    },
    [identify],
  );

  /** Rejects dropped files unless session settings permit local processing. */
  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const droppedFile = event.dataTransfer.files[0];
    if (droppedFile) void handleFile(droppedFile);
  };

  /** Applies a selected candidate without erasing original tags for unknown fields. */
  const chooseCandidate = (candidate: Candidate) => {
    setSelectedCandidate(candidate.id);
    setTags(mergeSuggestedTags(metadata?.tags ?? emptyTags, candidate.tags));
    setPhase(candidate.confidence < 0.6 ? "low-confidence" : "results");
  };

  const saveHistory = (entry: HistoryEntry) => {
    const updated = [entry, ...history.filter((item) => item.id !== entry.id)].slice(0, 20);
    setHistory(updated);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
    } catch {
      toast.error("Tags were downloaded, but this browser could not save local history.");
    }
  };

  /**
   * Writes the reviewed tags and downloads a separately named MP3 copy.
   * @returns A promise that resolves after the browser starts the download.
   * @throws {Error} When the MP3 cannot be written or the download name is empty.
   */
  const downloadTaggedFile = async () => {
    if (!file || !metadata) return;
    try {
      const downloadName = normalizeDownloadName(downloadedFilename);
      const blob = await writeTags({
        file,
        tags,
        existing: metadata,
        lyrics,
        lyricsLanguage,
        replacementCover,
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = downloadName;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      saveHistory({
        id: `${file.name}-${Date.now()}`,
        filename: file.name,
        tags: { ...tags },
        taggedAt: new Date().toISOString(),
      });
      setPhase("success");
      toast.success("Your tagged MP3 is ready to download.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "The file could not be tagged.";
      setErrorMessage(message);
      setPhase("error");
      toast.error(message);
    }
  };

  /**
   * Clears the current tagging session and restores the empty state.
   * @returns Nothing.
   */
  const reset = () => {
    setFile(null);
    setDownloadedFilename("");
    setMetadata(null);
    setTags(emptyTags);
    setLyrics("");
    setLyricsLanguage("eng");
    setCandidates([]);
    setSelectedCandidate(null);
    setFingerprintStatus(null);
    setFingerprintNote(null);
    setIdentifyNote(null);
    setErrorMessage(null);
    setReplacementCover(undefined);
    setPhase("empty");
  };

  const clearHistory = () => {
    setHistory([]);
    try {
      localStorage.removeItem(HISTORY_KEY);
    } catch {
      toast.error("Local history could not be cleared.");
    }
  };

  const currentTitle =
    section === "history" ? "Your history" : section === "about" ? "About & privacy" : "Tag your music";
  const activeStep = phase === "low-confidence" || phase === "no-match" ? "results" : phase;
  const isReviewing = ["results", "low-confidence", "no-match", "success"].includes(phase);
  const downloadedFilenameValid = isValidDownloadName(downloadedFilename);
  const normalizedDownloadedFilename = downloadedFilenameValid
    ? normalizeDownloadName(downloadedFilename)
    : null;

  return (
    <SidebarProvider>
      <AppSidebar activeSection={section} onSectionChange={setSection} />
      <SidebarInset>
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b bg-background/90 px-4 backdrop-blur md:px-8">
          <SidebarTrigger aria-label="Toggle navigation" />
          <h1 className="flex-1 text-sm font-semibold tracking-tight">{currentTitle}</h1>
          <ModeToggle />
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 md:px-8 md:py-12">
          {section === "history" ? (
            <section className="mx-auto max-w-3xl space-y-6">
              <div className="space-y-2">
                <Badge variant="secondary">Only on this device</Badge>
                <h2 className="text-3xl font-semibold tracking-tight">Recently tagged</h2>
                <p className="text-sm text-muted-foreground">
                  We keep metadata only in this browser. Your audio files are never stored.
                </p>
              </div>
              {history.length ? (
                <Card>
                  <CardContent className="divide-y p-0">
                    {history.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                            <FileMusic className="size-5 text-muted-foreground" aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-medium">{item.tags.title || item.filename}</p>
                            <p className="truncate text-sm text-muted-foreground">
                              {[item.tags.artist, item.tags.album].filter(Boolean).join(" · ") || item.filename}
                            </p>
                          </div>
                        </div>
                        <time className="shrink-0 text-xs text-muted-foreground" dateTime={item.taggedAt}>
                          {new Date(item.taggedAt).toLocaleDateString()}
                        </time>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              ) : (
                <Card className="border-dashed">
                  <CardContent className="flex flex-col items-center py-14 text-center">
                    <Clock3Icon />
                    <h3 className="mt-4 font-medium">Nothing here yet</h3>
                    <p className="mt-1 text-sm text-muted-foreground">Your downloaded tags will show up here.</p>
                    <Button className="mt-5" onClick={() => setSection("tagger")}>
                      Tag a file
                    </Button>
                  </CardContent>
                </Card>
              )}
              {history.length > 0 && (
                <div className="flex justify-end">
                  <Button variant="outline" onClick={clearHistory}>
                    Clear history
                  </Button>
                </div>
              )}
            </section>
          ) : section === "about" ? (
            <section className="mx-auto max-w-3xl space-y-6">
              <div className="space-y-2">
                <Badge variant="secondary">Private by design</Badge>
                <h2 className="text-3xl font-semibold tracking-tight">Your files stay yours.</h2>
                <p className="text-muted-foreground">
                  Tagger reads and writes MP3 metadata in your browser. The original file is never modified.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Card>
                  <CardHeader>
                    <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
                    <CardTitle className="text-base">Audio stays local</CardTitle>
                    <CardDescription>
                      The MP3 is read and fingerprinted on your device. Only lightweight metadata is intended for the
                      optional lookup service.
                    </CardDescription>
                  </CardHeader>
                </Card>
                <Card>
                  <CardHeader>
                    <ArrowDownToLine className="size-5 text-primary" aria-hidden="true" />
                    <CardTitle className="text-base">A new file is created</CardTitle>
                    <CardDescription>
                      Your edited tags are written to a new download. The source MP3 is left as-is.
                    </CardDescription>
                  </CardHeader>
                </Card>
                <Card className="sm:col-span-2">
                  <CardHeader>
                    <CardTitle className="text-base">What is saved?</CardTitle>
                    <CardDescription>
                      History stores only the file name and tag fields in this browser&apos;s local storage. It never
                      contains audio data and can be cleared at any time.
                    </CardDescription>
                  </CardHeader>
                </Card>
              </div>
            </section>
          ) : (
            <div className="mx-auto max-w-4xl space-y-8">
              <section className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-medium text-primary">
                  <Sparkles className="size-4" aria-hidden="true" />
                  Your library, a little more organized
                </div>
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                  <div className="space-y-2">
                    <h2 className="max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">
                      The right details, for every track.
                    </h2>
                    <p className="max-w-xl text-sm leading-6 text-muted-foreground sm:text-base">
                      Find and refine your music tags, then download a fresh copy. Your MP3 stays right here in your
                      browser.
                    </p>
                  </div>
                  {file && !isWorking(phase) && (
                    <Button variant="outline" onClick={reset}>
                      <RotateCcw className="mr-2 size-4" aria-hidden="true" />
                      Start over
                    </Button>
                  )}
                </div>
              </section>

              <section aria-label="Tagging progress">
                <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    {isWorking(phase)
                      ? phase === "reading"
                        ? "Reading your file"
                        : phase === "fingerprinting"
                          ? "Listening locally"
                          : "Looking for a match"
                      : isReviewing
                        ? "Ready to review"
                        : "Your file never leaves this device"}
                  </span>
                  {isWorking(phase) && (
                    <span aria-live="polite">
                      {phase === "reading" ? "Step 1 of 3" : phase === "fingerprinting" ? "Step 2 of 3" : "Step 3 of 3"}
                    </span>
                  )}
                </div>
                <Progress value={progressFor(phase)} className="h-1.5" />
                <ol className="mt-3 grid grid-cols-4 gap-2 text-[11px] sm:text-xs">
                  {phaseLabels.map(({ id, label }, index) => {
                    const complete =
                      isReviewing ||
                      (phase === "identifying" && index < 2) ||
                      (phase === "fingerprinting" && index < 1);
                    const current = activeStep === id;
                    return (
                      <li
                        key={id}
                        className={`flex items-center gap-1.5 ${
                          current ? "font-medium text-foreground" : "text-muted-foreground"
                        }`}
                      >
                        <span
                          className={`flex size-5 shrink-0 items-center justify-center rounded-full ${
                            complete ? "bg-primary text-primary-foreground" : "bg-muted"
                          }`}
                        >
                          {complete ? (
                            <Check className="size-3" aria-hidden="true" />
                          ) : current && isWorking(phase) ? (
                            <LoaderCircle className="size-3 animate-spin" aria-hidden="true" />
                          ) : (
                            index + 1
                          )}
                        </span>
                        <span className="truncate">{label}</span>
                      </li>
                    );
                  })}
                </ol>
              </section>

              {!file && (
                <Card
                  className={`overflow-hidden border-dashed transition-colors ${
                    dragging ? "border-primary bg-primary/5" : "hover:border-primary/50"
                  }`}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={handleDrop}
                >
                  <CardContent className="flex min-h-72 flex-col items-center justify-center px-6 py-12 text-center">
                    <div className="mb-5 flex size-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                      <Upload className="size-7" aria-hidden="true" />
                    </div>
                    <h3 className="text-lg font-semibold">Drop your MP3 here</h3>
                    <p className="mt-2 max-w-sm text-sm text-muted-foreground">
                      Or browse your device. We never upload or change your original file.
                    </p>
                    <Button className="mt-6" onClick={() => fileInputRef.current?.click()}>
                      <Music2 className="mr-2 size-4" aria-hidden="true" />
                      Choose an MP3
                    </Button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".mp3,audio/mpeg"
                      className="sr-only"
                      aria-label="Choose an MP3 file"
                      onChange={(event) => {
                        const selected = event.target.files?.[0];
                        if (selected) void handleFile(selected);
                        event.target.value = "";
                      }}
                    />
                    <p className="mt-5 text-xs text-muted-foreground">MP3 audio · no upload</p>
                  </CardContent>
                </Card>
              )}

              {file && (
                <Card>
                  <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-muted">
                        {isWorking(phase) ? (
                          <LoaderCircle className="size-5 animate-spin text-primary" aria-hidden="true" />
                        ) : (
                          <FileAudio2 className="size-5 text-primary" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{file.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {metadata
                            ? `${formatDuration(metadata.durationSec)} · ${(file.size / 1024 / 1024).toFixed(1)} MB`
                            : "Reading file details…"}
                        </p>
                      </div>
                    </div>
                    <Badge variant={phase === "success" ? "default" : "secondary"}>
                      {phase === "success" ? "Downloaded" : isWorking(phase) ? "Working" : "In browser"}
                    </Badge>
                  </CardContent>
                </Card>
              )}

              {phase === "error" && errorMessage && (
                <Alert variant="destructive" aria-live="assertive">
                  <AlertCircle className="size-4" aria-hidden="true" />
                  <AlertTitle>We couldn&apos;t read that file</AlertTitle>
                  <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    {errorMessage}
                    <Button variant="outline" size="sm" onClick={reset}>
                      Try another file
                    </Button>
                  </AlertDescription>
                </Alert>
              )}

              {fingerprintStatus && fingerprintNote && (
                <Alert>
                  {fingerprintStatus === "ready" ? (
                    <CheckCircle2 className="size-4 text-primary" aria-hidden="true" />
                  ) : (
                    <AudioLines className="size-4" aria-hidden="true" />
                  )}
                  <AlertTitle>{fingerprintStatus === "ready" ? "Fingerprint ready" : "Fingerprint skipped"}</AlertTitle>
                  <AlertDescription>{fingerprintNote}</AlertDescription>
                </Alert>
              )}

              {identifyNote && (
                <Alert aria-live="polite">
                  <AlertCircle className="size-4" aria-hidden="true" />
                  <AlertTitle>Manual review is ready</AlertTitle>
                  <AlertDescription>{identifyNote}</AlertDescription>
                </Alert>
              )}

              {candidates.length > 0 && isReviewing && (
                <section className="space-y-3" aria-label="Metadata candidates">
                  <div className="flex items-end justify-between gap-3">
                    <div>
                      <h3 className="font-semibold">Possible matches</h3>
                      <p className="text-sm text-muted-foreground">
                        Choose a suggestion, then review every field before saving.
                      </p>
                    </div>
                    <Badge variant="secondary">{candidates.length} found</Badge>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {candidates.map((candidate) => (
                      <button
                        key={candidate.id}
                        type="button"
                        className={`flex w-full items-center gap-3 rounded-xl border p-4 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                          selectedCandidate === candidate.id ? "border-primary bg-primary/5" : "border-border"
                        }`}
                        onClick={() => chooseCandidate(candidate)}
                        aria-pressed={selectedCandidate === candidate.id}
                      >
                        <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
                          <Music2 className="size-5 text-muted-foreground" aria-hidden="true" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{candidate.tags.title || "Untitled"}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {[candidate.tags.artist, candidate.tags.album].filter(Boolean).join(" · ")}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <Badge variant={candidate.confidence < 0.6 ? "outline" : "secondary"}>
                            {Math.round(candidate.confidence * 100)}%
                          </Badge>
                          <p className="mt-1 text-[10px] uppercase text-muted-foreground">{candidate.source}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {isReviewing && metadata && (
                <section className="space-y-4">
                  {phase === "low-confidence" && (
                    <Alert>
                      <AlertCircle className="size-4" aria-hidden="true" />
                      <AlertTitle>Double-check this suggestion</AlertTitle>
                      <AlertDescription>
                        This match has low confidence. Compare it with the original and make any corrections before
                        downloading.
                      </AlertDescription>
                    </Alert>
                  )}
                  {phase === "success" && (
                    <Alert className="border-primary/30">
                      <CheckCircle2 className="size-4 text-primary" aria-hidden="true" />
                      <AlertTitle>Your new MP3 is ready</AlertTitle>
                      <AlertDescription>
                        The original file was not changed. You can edit again or start with another track.
                      </AlertDescription>
                    </Alert>
                  )}
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
                    <div>
                      <h3 className="text-xl font-semibold tracking-tight">Review your tags</h3>
                      <p className="text-sm text-muted-foreground">
                        Edit any field. The original values stay visible for comparison.
                      </p>
                    </div>
                    {selectedCandidate && (
                      <Badge variant="secondary">
                        <Sparkles className="mr-1 size-3" aria-hidden="true" />
                        <span className="uppercase">
                          {candidates.find((candidate) => candidate.id === selectedCandidate)?.source ??
                            "Suggested"}{" "}
                        </span>
                        suggestion
                      </Badge>
                    )}
                  </div>

                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base">Track information</CardTitle>
                      <CardDescription>
                        Compare what&apos;s in the file with the tags you&apos;ll write.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] gap-3 border-b pb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)_minmax(0,1.4fr)]">
                        <span>Field</span>
                        <span className="hidden sm:block">Original</span>
                        <span>Proposed</span>
                      </div>
                      <div className="space-y-4">
                        {fields.map(({ key, label, placeholder }) => (
                          <div
                            key={key}
                            className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] items-center gap-3 sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)_minmax(0,1.4fr)]"
                          >
                            <div>
                              <span className="text-sm font-medium">{label}</span>
                              <span className="mt-1 block text-xs text-muted-foreground sm:hidden">
                                Original: {metadata.tags[key] || "Empty"}
                              </span>
                            </div>
                            <span className="hidden truncate text-sm text-muted-foreground sm:block">
                              {metadata.tags[key] || <span className="italic">Empty</span>}
                            </span>
                            <FieldInput
                              id={`tag-${key}`}
                              label={`${label} — proposed`}
                              value={tags[key]}
                              placeholder={placeholder}
                              onChange={(value) => setField(key, value)}
                            />
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base">Lyrics</CardTitle>
                      <CardDescription id="lyrics-description">
                        Add or edit lyrics here. They stay on your device and are saved in the downloaded MP3. Clear the
                        field to remove the existing lyrics.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      <div className="mb-4 space-y-2">
                        <label htmlFor="lyrics-language" className="text-sm font-medium">
                          Lyrics language
                        </label>
                        <Select
                          value={lyricsLanguage}
                          onValueChange={(value) => {
                            if (!value) return;
                            setLyricsLanguage(value);
                            setPhase((current) => (current === "success" ? "results" : current));
                          }}
                        >
                          <SelectTrigger
                            id="lyrics-language"
                            aria-describedby="lyrics-language-note"
                            className="w-full sm:w-64"
                          >
                            <SelectValue>
                              {(value: string) =>
                                `${lyricsLanguages.find((language) => language.value === value)?.label ?? "Existing language"} (${value})`
                              }
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {!lyricsLanguages.some((language) => language.value === lyricsLanguage) && (
                              <SelectItem value={lyricsLanguage}>Existing language ({lyricsLanguage})</SelectItem>
                            )}
                            {lyricsLanguages.map((language) => (
                              <SelectItem key={language.value} value={language.value}>
                                {language.label} ({language.value})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <p id="lyrics-language-note" className="text-xs text-muted-foreground">
                          Saved as {lyricsLanguage}|| in the lyrics tag, not added to the text.
                        </p>
                      </div>
                      <label htmlFor="lyrics" className="text-sm font-medium">
                        Lyrics to save
                      </label>
                      <Textarea
                        id="lyrics"
                        aria-describedby="lyrics-description"
                        rows={6}
                        placeholder="Enter lyrics"
                        value={lyrics}
                        onChange={(event) => {
                          setLyrics(event.target.value);
                          setPhase((current) => (current === "success" ? "results" : current));
                        }}
                      />
                    </CardContent>
                  </Card>

                  <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
                    <Card>
                      <CardHeader className="pb-3">
                        <CardTitle className="text-base">Cover art</CardTitle>
                        <CardDescription>
                          Keep the embedded image or choose a new one. Saved art is center-cropped and resized to 640 x
                          640 pixels.
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        <div className="flex items-center gap-4">
                          <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
                            {coverPreview ? (
                              // This preview is generated from a local file or embedded image.
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={coverPreview} alt="Selected cover art" className="size-full object-cover" />
                            ) : (
                              <ImagePlus className="size-7 text-muted-foreground" aria-hidden="true" />
                            )}
                          </div>
                          <div className="space-y-2">
                            <Button variant="outline" size="sm" onClick={() => coverInputRef.current?.click()}>
                              <ImagePlus className="mr-2 size-4" aria-hidden="true" />
                              {replacementCover ? "Change image" : "Choose image"}
                            </Button>
                            {replacementCover && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setReplacementCover(undefined);
                                  setPhase((current) => (current === "success" ? "results" : current));
                                }}
                              >
                                <X className="mr-2 size-4" aria-hidden="true" />
                                Use original
                              </Button>
                            )}
                            <input
                              ref={coverInputRef}
                              type="file"
                              accept="image/*"
                              className="sr-only"
                              aria-label="Choose replacement cover art"
                              onChange={(event) => {
                                const selected = event.target.files?.[0];
                                if (selected) {
                                  setReplacementCover(selected);
                                  setPhase((current) => (current === "success" ? "results" : current));
                                }
                                event.target.value = "";
                              }}
                            />
                          </div>
                        </div>
                      </CardContent>
                    </Card>

                    <Card className="bg-muted/40">
                      <CardContent className="flex h-full flex-col justify-between gap-4 p-5">
                        <div className="flex gap-3">
                          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
                          <div>
                            <p className="text-sm font-medium">Your original stays untouched</p>
                            <p className="mt-1 text-xs leading-5 text-muted-foreground">
                              We create a separate tagged download. Audio is never sent to a server. The first comment
                              and embedded image are carried forward when available. Only the lyrics shown above are
                              saved. Other unsupported ID3 frames may not be retained by the browser writer.
                            </p>
                          </div>
                        </div>
                        <div className="space-y-2">
                          <label htmlFor="downloaded-filename" className="text-sm font-medium">
                            Downloaded filename
                          </label>
                          <Input
                            id="downloaded-filename"
                            value={downloadedFilename}
                            aria-invalid={!downloadedFilenameValid}
                            aria-describedby={
                              downloadedFilenameValid ? "downloaded-filename-note" : "downloaded-filename-error"
                            }
                            onChange={(event) => {
                              setDownloadedFilename(event.target.value);
                              setPhase((current) => (current === "success" ? "results" : current));
                            }}
                            onBlur={() => {
                              if (!downloadedFilenameValid) return;
                              setDownloadedFilename(normalizeDownloadName(downloadedFilename));
                            }}
                          />
                          {downloadedFilenameValid ? (
                            <p
                              id="downloaded-filename-note"
                              className="text-xs text-muted-foreground"
                              aria-live="polite"
                            >
                              Saved as {normalizedDownloadedFilename}
                            </p>
                          ) : (
                            <p
                              id="downloaded-filename-error"
                              className="text-xs text-destructive"
                              role="alert"
                            >
                              Enter a downloaded filename.
                            </p>
                          )}
                        </div>
                        <Button
                          className="w-full"
                          onClick={downloadTaggedFile}
                          disabled={phase === "success" || !downloadedFilenameValid}
                        >
                          {phase === "success" ? (
                            <>
                              <Check className="mr-2 size-4" aria-hidden="true" />
                              Downloaded
                            </>
                          ) : (
                            <>
                              <ArrowDownToLine className="mr-2 size-4" aria-hidden="true" />
                              Download tagged MP3
                            </>
                          )}
                        </Button>
                      </CardContent>
                    </Card>
                  </div>
                </section>
              )}

              {!file && (
                <div className="grid gap-3 text-sm sm:grid-cols-3">
                  {[
                    ["01", "Read locally", "Your existing tags are read on your device."],
                    ["02", "Review together", "Compare original tags with every suggestion."],
                    ["03", "Download a copy", "Your source MP3 is never overwritten."],
                  ].map(([number, title, description]) => (
                    <div key={number} className="flex gap-3 rounded-xl border bg-card p-4">
                      <span className="font-mono text-xs text-primary">{number}</span>
                      <div>
                        <p className="font-medium">{title}</p>
                        <p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <p className="flex items-center justify-center gap-2 text-center text-xs text-muted-foreground">
                <ShieldCheck className="size-3.5 text-primary" aria-hidden="true" />
                Private by design · audio never leaves your browser
              </p>
            </div>
          )}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}

function Clock3Icon() {
  return <Clock3 className="size-5 text-muted-foreground" aria-hidden="true" />;
}
