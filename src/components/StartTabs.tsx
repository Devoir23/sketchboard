"use client";
import { useState } from "react";
import { PromptForm } from "./PromptForm";
import { UploadForm } from "./UploadForm";

export function StartTabs() {
  const [tab, setTab] = useState<"upload" | "prompt">("upload");
  return (
    <div>
      <div role="tablist" className="controls">
        <button role="tab" type="button" aria-selected={tab === "upload"} onClick={() => setTab("upload")}>Upload a drawing</button>
        <button role="tab" type="button" aria-selected={tab === "prompt"} onClick={() => setTab("prompt")}>Describe one</button>
      </div>
      {tab === "upload" ? <UploadForm /> : <PromptForm />}
    </div>
  );
}
