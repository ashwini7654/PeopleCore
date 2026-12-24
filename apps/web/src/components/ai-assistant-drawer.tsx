"use client";

import React, { useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  Bot,
  Check,
  Send,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from "lucide-react";
import { isAIEnabled, streamAssistantResponse } from "@/lib/ai/assistant-service";
import { AIMessage, UserRole } from "@/types/hrms";

interface AIAssistantDrawerProps {
  open: boolean;
  onClose: () => void;
  userRole: UserRole;
}

const SUGGESTED_PROMPTS = [
  "Check my leave balance",
  "Summarize latest payslip",
  "Draft self-review",
];

export function AIAssistantDrawer({ open, onClose, userRole }: AIAssistantDrawerProps) {
  const aiEnabled = isAIEnabled();
  const [messages, setMessages] = useState<AIMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Hi! I'm the PeopleCore AI Assistant. Ask me anything about leave policies, shift schedules, payroll dates, or performance cycles.",
      timestamp: "Just now",
      sources: [
        {
          title: "PeopleCore Employee Handbook",
          section: "Overview",
          excerpt: "Policy-grounded answers across Leave, Attendance, Payroll, and Performance.",
        },
      ],
    },
  ]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [correctionTargetId, setCorrectionTargetId] = useState<string | null>(null);
  const [correctionDraft, setCorrectionDraft] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  if (!open) return null;

  const handleSend = async (promptText?: string) => {
    const query = (promptText ?? input).trim();
    if (!query || isStreaming) return;

    const userMsg: AIMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: query,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    const assistantId = `ai-${Date.now() + 1}`;
    const placeholderMsg: AIMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMsg, placeholderMsg]);
    if (!promptText) setInput("");
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    await streamAssistantResponse(query, userRole, controller.signal, {
      onChunk: (partialText) => {
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, content: partialText } : m))
        );
      },
      onComplete: (fullText, sources) => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, content: fullText, sources } : m
          )
        );
        setIsStreaming(false);
        abortRef.current = null;
      },
      onError: (errorMessage) => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? { ...m, content: errorMessage, isError: true }
              : m
          )
        );
        setIsStreaming(false);
        abortRef.current = null;
      },
    });
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setMessages((prev) =>
      prev.map((m, idx) =>
        idx === prev.length - 1 && m.role === "assistant" && !m.content
          ? { ...m, content: "Response cancelled." }
          : m
      )
    );
  };

  const handleFeedback = (id: string, vote: "up" | "down") => {
    setMessages((prev) =>
      prev.map((m) => (m.id === id ? { ...m, feedback: vote } : m))
    );
    if (vote === "down") {
      setCorrectionTargetId(id);
      setCorrectionDraft("");
    } else if (correctionTargetId === id) {
      setCorrectionTargetId(null);
    }
  };

  const handleSaveCorrection = (id: string) => {
    if (!correctionDraft.trim()) return;
    setMessages((prev) =>
      prev.map((m) =>
        m.id === id ? { ...m, correctionNote: correctionDraft.trim() } : m
      )
    );
    setCorrectionTargetId(null);
    setCorrectionDraft("");
  };

  const handleClear = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setMessages([messages[0]]);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/30 backdrop-blur-[1px]"
      role="dialog"
      aria-label="PeopleCore AI Assistant"
    >
      <div className="w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-brand-600 text-white flex items-center justify-center">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">PeopleCore AI Assistant</h2>
              <p className="text-xs text-slate-500">
                {aiEnabled ? "Policy-grounded assistant" : "AI Disabled (Fallback Mode)"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleClear}
              title="Clear history"
              aria-label="Clear conversation history"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-700 hover:bg-slate-200/60"
            >
              <Trash2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI Assistant"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-700 hover:bg-slate-200/60"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Disabled Banner */}
        {!aiEnabled && (
          <div className="mx-4 mt-4 p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-800">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
            <span>
              AI Assistant is disabled via <code>NEXT_PUBLIC_AI_ENABLED=false</code>. Core HRMS modules remain fully operational.
            </span>
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
            >
              <div
                className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  msg.role === "user"
                    ? "bg-brand-600 text-white"
                    : msg.isError
                    ? "bg-rose-50 border border-rose-200 text-rose-800"
                    : "bg-slate-100 text-slate-800"
                }`}
              >
                {msg.content || (
                  <span className="inline-flex items-center gap-1.5 text-slate-500">
                    <span className="h-2 w-2 rounded-full bg-brand-500 animate-pulse" />
                    Thinking...
                  </span>
                )}
              </div>

              {/* Sources */}
              {msg.sources && msg.sources.length > 0 && (
                <div className="mt-2 max-w-[90%] flex flex-wrap gap-1.5">
                  {msg.sources.map((src) => (
                    <span
                      key={`${msg.id}-${src.title}-${src.section}`}
                      title={src.excerpt}
                      className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50/70 px-2.5 py-0.5 text-[11px] font-medium text-indigo-800"
                    >
                      <BookOpen className="h-3 w-3 text-indigo-600 shrink-0" />
                      <span>{src.title}</span>
                    </span>
                  ))}
                </div>
              )}

              {/* Feedback & Correction */}
              {msg.role === "assistant" && msg.id !== "welcome" && msg.content && !msg.isError && (
                <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-500">
                  <button
                    type="button"
                    aria-label="Thumbs up"
                    onClick={() => handleFeedback(msg.id, "up")}
                    className={`p-1 rounded hover:bg-slate-100 ${
                      msg.feedback === "up" ? "text-emerald-600 bg-emerald-50" : ""
                    }`}
                  >
                    <ThumbsUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Thumbs down"
                    onClick={() => handleFeedback(msg.id, "down")}
                    className={`p-1 rounded hover:bg-slate-100 ${
                      msg.feedback === "down" ? "text-rose-600 bg-rose-50" : ""
                    }`}
                  >
                    <ThumbsDown className="h-3.5 w-3.5" />
                  </button>
                  {msg.correctionNote && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                      <Check className="h-3 w-3" />
                      Correction noted
                    </span>
                  )}
                </div>
              )}

              {correctionTargetId === msg.id && (
                <div className="mt-2 w-[90%] rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Suggest a correction for this answer:
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={correctionDraft}
                      onChange={(e) => setCorrectionDraft(e.target.value)}
                      placeholder="What should be updated?"
                      className="flex-1 text-xs px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveCorrection(msg.id)}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
                    >
                      Save
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Suggested Prompts */}
        <div className="px-4 py-2 border-t border-slate-100 flex flex-wrap gap-1.5 bg-slate-50/50">
          {SUGGESTED_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={isStreaming}
              onClick={() => handleSend(q)}
              className="text-[11px] px-2.5 py-1 rounded-full border border-slate-200 bg-white text-slate-600 hover:border-brand-300 hover:text-brand-700 transition-colors disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="p-4 border-t border-slate-200 bg-white flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about leave, payroll, shifts..."
            disabled={isStreaming}
            className="flex-1 px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:bg-slate-50"
          />
          {isStreaming ? (
            <button
              type="button"
              onClick={handleCancel}
              aria-label="Cancel response"
              className="px-3.5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium inline-flex items-center gap-1.5"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              Stop
            </button>
          ) : (
            <button
              type="submit"
              aria-label="Send message"
              disabled={!input.trim()}
              className="p-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white disabled:opacity-40 transition-colors"
            >
              <Send className="h-4 w-4" />
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
