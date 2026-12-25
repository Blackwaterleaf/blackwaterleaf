import { AssistantChat } from "@/components/AssistantChat";
import SpeciesIdentification from "@/pages/SpeciesIdentification";
import { Camera, MessageCircle } from "lucide-react";
import { useMemo } from "react";
import { Link, useLocation } from "wouter";
import "@/styles/assistant-hub.css";

export default function AiHub() {
  const [location] = useLocation();
  const tab = useMemo(() => (new URLSearchParams(window.location.search).get("tab") === "chat" ? "chat" : "identify"), [location]);

  return (
    <div className="assistant-hub">
      <nav className="assistant-hub__tabs" aria-label="KI-Funktionen">
        <Link href="/assistant" className={tab === "identify" ? "active" : ""} aria-current={tab === "identify" ? "page" : undefined}>
          <Camera size={17} /> Artenbestimmung
        </Link>
        <Link href="/assistant?tab=chat" className={tab === "chat" ? "active" : ""} aria-current={tab === "chat" ? "page" : undefined}>
          <MessageCircle size={17} /> KI-Chat
        </Link>
      </nav>
      {tab === "chat" ? <AssistantChat /> : <SpeciesIdentification />}
    </div>
  );
}
