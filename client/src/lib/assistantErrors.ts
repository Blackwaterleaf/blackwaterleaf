const KNOWN: Record<string, string> = {
  assistant_daily_limit_reached: "Dein Tageskontingent ist aufgebraucht. Morgen kannst du weitere Anfragen starten.",
  ai_processing_consent_required: "Bitte erteile zuerst die Freigabe für KI-Verarbeitung.",
  database_unavailable: "Die Datenbank ist derzeit nicht erreichbar. Bitte versuche es später erneut.",
  assistant_request_replayed: "Diese Anfrage wurde schon verarbeitet. Starte bei Bedarf eine neue Anfrage.",
  assistant_provider_unavailable: "Die KI antwortet derzeit nicht. Bitte versuche es in Kürze erneut.",
  assistant_disabled_by_policy: "Die KI ist vorübergehend deaktiviert. Bitte versuche es später erneut.",
  assistant_temporarily_unavailable: "Die KI ist gerade nicht verfügbar. Bitte versuche es in Kürze erneut.",
  assistant_empty_response: "Die KI hat keine Antwort geliefert. Bitte formuliere die Frage etwas anders.",
  assistant_request_timeout: "Die Anfrage hat zu lange gedauert. Bitte versuche es erneut.",
  species_identification_invalid_model_response: "Die KI-Antwort war nicht auswertbar. Bitte versuche es mit einem anderen, schärferen Bild erneut.",
  image_compression_failed: "Das Bild konnte nicht für die Analyse verkleinert werden. Bitte wähle ein kleineres Bild.",
  active_account_required: "Dein Konto ist derzeit nicht aktiv.",
  UNAUTHORIZED: "Bitte melde dich an.",
};

export function readableAssistantError(error: unknown) {
  const message = error instanceof Error ? error.message : "Unbekannter Fehler";
  return KNOWN[message] ?? `Die Anfrage konnte nicht abgeschlossen werden: ${message}`;
}
