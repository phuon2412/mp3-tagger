/** Removes credentials saved by the revoked settings feature from this tab. */
export function clearLegacyApiSettings(storage: Pick<Storage, "removeItem">): void {
  storage.removeItem("tagger-api-settings-v1");
}
