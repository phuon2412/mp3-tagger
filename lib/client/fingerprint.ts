"use client";

export async function fingerprintAudio(file: File): Promise<string | undefined> {
  if (typeof window === "undefined") {
    throw new Error("Audio fingerprinting is only available in a browser.");
  }
  const { ChromaprintAlgorithm, processAudioFile } = await import(
    "@unimusic/chromaprint"
  );
  const buffer = await file.arrayBuffer();
  const fingerprints = processAudioFile(buffer, {
    maxDuration: 120,
    chunkDuration: 0,
    algorithm: ChromaprintAlgorithm.Default,
    rawOutput: false,
    overlap: false,
  });

  try {
    const { value, done } = await fingerprints.next();
    return done || !value ? undefined : value;
  } finally {
    await fingerprints.return(undefined);
  }
}
