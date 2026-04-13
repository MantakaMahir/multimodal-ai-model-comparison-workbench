"use client";

import { ArrowRight, Check, ChevronDown, Paperclip } from "lucide-react";
import { memo, useMemo, useState, useRef, useEffect, FormEvent } from "react";
import { Textarea } from "@/components/ui/textarea";
import { cn, fileToAttachment } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Attachment, ModelSummary } from "@/lib/types";
import FilePreview from "@/components/FilePreview";

interface Props {
  disabled?: boolean;
  supportsVision: boolean;
  activeModel: string;
  compareMode: boolean;
  compareSelectedModels: string[];
  modelOptions: ModelSummary[];
  onModelSelect?: (model: string) => void;
  onToggleCompareModel?: (model: string) => void;
  onToggleCompareMode?: () => void;
  onSubmit: (message: string, attachments: Attachment[]) => Promise<void>;
}

interface UseAutoResizeTextareaProps {
  minHeight: number;
  maxHeight?: number;
}

function useAutoResizeTextarea({ minHeight, maxHeight }: UseAutoResizeTextareaProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const adjustHeight = (reset?: boolean) => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    if (reset) {
      textarea.style.height = `${minHeight}px`;
      return;
    }

    textarea.style.height = `${minHeight}px`;
    const newHeight = Math.max(minHeight, Math.min(textarea.scrollHeight, maxHeight ?? Number.POSITIVE_INFINITY));
    textarea.style.height = `${newHeight}px`;
  };

  useEffect(() => {
    const textarea = textareaRef.current;
    if (textarea) textarea.style.height = `${minHeight}px`;
  }, [minHeight]);

  return { textareaRef, adjustHeight };
}

function providerLabel(provider: ModelSummary["provider"]) {
  if (provider === "openai") return "OpenAI";
  if (provider === "gemini") return "Gemini";
  return "Ollama";
}

const ChatInput = memo(function ChatInput({
  disabled,
  supportsVision,
  activeModel,
  compareMode,
  compareSelectedModels,
  modelOptions,
  onModelSelect,
  onToggleCompareModel,
  onToggleCompareMode,
  onSubmit,
}: Props) {
  const [value, setValue] = useState("");
  const [modelSearch, setModelSearch] = useState("");
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { textareaRef, adjustHeight } = useAutoResizeTextarea({ minHeight: 72, maxHeight: 300 });

  const modelStats = useMemo(() => {
    const counts = { openai: 0, gemini: 0, ollama: 0 };
    let installedOllama = 0;

    for (const model of modelOptions) {
      if (model.provider === "openai") counts.openai += 1;
      if (model.provider === "gemini") counts.gemini += 1;
      if (model.provider === "ollama") {
        counts.ollama += 1;
        if (model.installed) installedOllama += 1;
      }
    }

    return { counts, installedOllama };
  }, [modelOptions]);

  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    if (!q) return modelOptions;

    return modelOptions.filter((model) => (
      model.id.toLowerCase().includes(q)
      || (model.label || "").toLowerCase().includes(q)
      || model.provider.toLowerCase().includes(q)
    ));
  }, [modelOptions, modelSearch]);

  const activeModelInfo = useMemo(
    () => modelOptions.find((model) => model.id === activeModel),
    [modelOptions, activeModel],
  );
  const activeModelLabel = activeModelInfo?.label || activeModel;
  const activeProvider = activeModelInfo?.provider || "openai";
  const activeInstalled = activeModelInfo?.provider === "ollama" ? !!activeModelInfo.installed : true;
  const selectedCompareSet = useMemo(() => new Set(compareSelectedModels), [compareSelectedModels]);
  const selectedCompareModels = useMemo(
    () => compareSelectedModels
      .map((id) => filteredModels.find((model) => model.id === id))
      .filter((model): model is ModelSummary => Boolean(model)),
    [compareSelectedModels, filteredModels],
  );

  const providerGroups = useMemo(
    () => [
      {
        key: "openai",
        label: "OpenAI",
        models: filteredModels.filter((model) => model.provider === "openai" && (!compareMode || !selectedCompareSet.has(model.id))),
      },
      {
        key: "gemini",
        label: "Gemini",
        models: filteredModels.filter((model) => model.provider === "gemini" && (!compareMode || !selectedCompareSet.has(model.id))),
      },
      {
        key: "ollama",
        label: "Ollama (Open Source)",
        models: filteredModels.filter((model) => model.provider === "ollama" && (!compareMode || !selectedCompareSet.has(model.id))),
      },
    ].filter((group) => group.models.length > 0),
    [filteredModels, compareMode, selectedCompareSet],
  );

  const groupedModels = useMemo(
    () => (compareMode && selectedCompareModels.length
      ? [{ key: "selected", label: "Selected for compare", models: selectedCompareModels }, ...providerGroups]
      : providerGroups),
    [compareMode, selectedCompareModels, providerGroups],
  );

  const noResults = groupedModels.length === 0;

  const modelSummaryText = useMemo(() => {
    const summaryParts = [
      modelStats.counts.openai ? `${modelStats.counts.openai} OpenAI` : "",
      modelStats.counts.gemini ? `${modelStats.counts.gemini} Gemini` : "",
      modelStats.counts.ollama ? `${modelStats.installedOllama}/${modelStats.counts.ollama} Ollama installed` : "",
    ].filter(Boolean);
    return summaryParts.join(" | ");
  }, [modelStats]);

  const compareSummary = useMemo(
    () => (compareMode ? `${compareSelectedModels.length}/2 selected for compare` : "Single model mode"),
    [compareMode, compareSelectedModels.length],
  );
  const compareReady = !compareMode || compareSelectedModels.length === 2;
  const canSubmit = !!value.trim() && !submitting && !disabled && compareReady;

  const helperTags = useMemo(() => {
    const tags: string[] = [];
    if (compareMode) {
      tags.push(compareSelectedModels.length === 2 ? "Comparing 2 models side by side" : "Select 2 models to compare");
    }
    if (attachments.length) {
      tags.push(`${attachments.length} file${attachments.length === 1 ? "" : "s"} attached`);
    }
    if (!activeInstalled) {
      tags.push("Install this Ollama model before sending");
    }
    return tags;
  }, [activeInstalled, attachments.length, compareMode, compareSelectedModels.length]);

  async function handleFiles(fileList: FileList | null) {
    if (!fileList) return;

    const prepared = (await Promise.all(Array.from(fileList).map((file) => fileToAttachment(file))))
      .filter((parsed) => parsed.kind !== "image" || supportsVision);

    setAttachments((prev) => [...prev, ...prepared]);
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    const trimmedValue = value.trim();
    if (!trimmedValue || submitting || disabled || !compareReady) return;

    const currentAttachments = attachments;

    setSubmitting(true);
    setValue("");
    setAttachments([]);
    adjustHeight(true);
    if (fileRef.current) fileRef.current.value = "";

    try {
      await onSubmit(trimmedValue, currentAttachments);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="composer" onSubmit={submit}>
      <div className="ai-composer-shell">
        <div className="ai-composer-head">
          <strong className="ai-composer-title">Message model</strong>
          {!supportsVision && <span className="ai-note">Current model does not support image inputs.</span>}
        </div>

        <div className="relative flex flex-col">
          <div className="overflow-y-auto" style={{ maxHeight: "320px" }}>
            <Textarea
              id="ai-input"
              value={value}
              placeholder="Ask anything. Drag your thinking into one clear prompt. Shift+Enter for a new line."
              className={cn(
                "ai-composer-textarea w-full min-h-[72px] resize-none border-none px-4 py-4 focus-visible:ring-0 focus-visible:ring-offset-0",
              )}
              ref={textareaRef}
              onKeyDown={(e) => {
                 if (e.key === "Enter" && !e.shiftKey && canSubmit) {
                   e.preventDefault();
                   void submit();
                 }
              }}
              onChange={(e) => {
                setValue(e.target.value);
                adjustHeight();
              }}
            />
          </div>

          <div className="ai-composer-footer">
            <div className="ai-composer-row">
              <div className="ai-tool-row">
                <button
                  type="button"
                  className={cn("ai-compare-pill", compareMode ? "active" : "")}
                  onClick={onToggleCompareMode}
                  aria-pressed={compareMode}
                >
                  {compareMode ? `Compare (${compareSelectedModels.length}/2)` : "Compare"}
                </button>

                <DropdownMenu
                  open={modelMenuOpen}
                  onOpenChange={(open) => {
                    setModelMenuOpen(open);
                    if (!open) {
                      setModelSearch("");
                    }
                  }}
                >
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className="ai-model-pill"
                      title="Choose the model that will answer"
                    >
                      <span className="flex items-center gap-2">
                        <span>{activeModelLabel}</span>
                        <span className="model-pill-meta">{providerLabel(activeProvider)}{activeInstalled ? "" : " · not installed"}</span>
                        <ChevronDown className="h-3 w-3 opacity-50" />
                      </span>
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="ai-model-menu min-w-[13rem] max-h-80 overflow-y-auto">
                    <div className="model-search-wrap" onKeyDown={(e) => e.stopPropagation()}>
                      <input
                        type="text"
                        className="model-search-input"
                        placeholder="Search model..."
                        value={modelSearch}
                        onChange={(e) => setModelSearch(e.target.value)}
                      />
                      <p className="model-search-meta">{modelSummaryText || "No models"}</p>
                    </div>

                    {groupedModels.map((group) => (
                      <div key={group.key} className="model-group">
                        <p className="model-group-title">{group.label}</p>
                        {group.models.map((model) => (
                          <DropdownMenuItem
                            key={model.id}
                            onSelect={(event) => {
                              if (compareMode) {
                                event.preventDefault();
                                onToggleCompareModel?.(model.id);
                                return;
                              }
                              onModelSelect?.(model.id);
                              setModelMenuOpen(false);
                            }}
                            className="flex items-center justify-between gap-2"
                          >
                            <div className="model-option-main">
                              <div className="model-option-text">
                                <span>{model.label || model.id}</span>
                                <small>{model.id}{model.provider === "ollama" && !model.installed ? " · not installed" : ""}</small>
                              </div>
                            </div>
                            {(compareMode ? compareSelectedModels.includes(model.id) : activeModel === model.id)
                              ? <Check className="h-4 w-4" style={{ color: "var(--accent-2)" }} />
                              : <span className="model-check-placeholder" />}
                          </DropdownMenuItem>
                        ))}
                      </div>
                    ))}

                    {noResults && (
                      <div className="model-empty-state">No models found</div>
                    )}
                    <p className="model-compare-meta">{compareSummary}</p>
                  </DropdownMenuContent>
                </DropdownMenu>

                <div className="ai-divider" />

                <label className="ai-attach-btn" aria-label="Attach file">
                  <input
                    ref={fileRef}
                    type="file"
                    multiple
                    accept="image/*,application/pdf,text/plain"
                    className="hidden"
                    onChange={(event) => void handleFiles(event.target.files)}
                  />
                  <Paperclip className="h-4 w-4" />
                </label>
              </div>

              <button
                 type="submit"
                 className="ai-send-btn"
                 aria-label="Send message"
                 disabled={!canSubmit}
               >
                <ArrowRight className={cn("h-4 w-4", value.trim() ? "opacity-100" : "opacity-30")} />
              </button>
            </div>

            {!!helperTags.length && (
              <div className="composer-helper-row">
                {helperTags.map((tag) => (
                  <span key={tag} className="composer-helper-chip">{tag}</span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <FilePreview files={attachments} onRemove={(id) => setAttachments((prev) => prev.filter((f) => f.id !== id))} />
    </form>
  );
});

ChatInput.displayName = "ChatInput";

export default ChatInput;
