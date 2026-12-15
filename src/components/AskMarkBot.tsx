"use client";

import React, { useState } from "react";
import {
  XMarkIcon,
  PaperAirplaneIcon,
  MinusIcon,
  SparklesIcon,
} from "@heroicons/react/24/outline";

export default function AskMarkBot() {
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);

  return (
    <div className="fixed bottom-6 right-6 z-50 select-none font-primary">
      {/* Floating Chat Launcher Button (Clean Yellow Brand) */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => {
            setIsOpen(true);
            setIsMinimized(false);
          }}
          className="group relative flex items-center gap-2 px-4 py-2.5 bg-brand hover:brightness-95 text-black font-heading font-bold text-xs rounded-md shadow-sm hover:shadow-sm transition-all duration-200 cursor-pointer border border-brand"
          aria-label="Ask Mark"
        >
          <SparklesIcon className="w-4 h-4 stroke-[2.5]" />
          <span className="tracking-wide">Ask Mark</span>
        </button>
      )}

      {/* Chat Window */}
      {isOpen && (
        <div
          className={`flex flex-col bg-white rounded-xl shadow-sm border border-black/15 overflow-hidden transition-all duration-300 ${
            isMinimized
              ? "w-80 h-16"
              : "w-[360px] sm:w-[410px] h-[520px] max-h-[85vh]"
          }`}
        >
          {/* Header */}
          <div className="bg-brand text-black px-4 py-3 flex items-center justify-between border-b border-brand/60">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-black text-brand flex items-center justify-center font-heading font-bold text-xs">
                M
              </div>
              <div>
                <h4 className="font-heading font-bold text-sm tracking-wide text-black leading-tight">
                  Mark
                </h4>
                <p className="text-[10px] text-black/80 font-medium">Maatram AI Assistant</p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setIsMinimized(!isMinimized)}
                title={isMinimized ? "Expand" : "Minimize"}
                className="p-1.5 text-black hover:bg-black/10 rounded-lg transition cursor-pointer"
              >
                <MinusIcon className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Close"
                className="p-1.5 text-black hover:bg-black/10 rounded-lg transition cursor-pointer"
              >
                <XMarkIcon className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Body & Input (Hidden when minimized) */}
          {!isMinimized && (
            <>
              {/* Messages scroll area */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-black/5 text-xs">
                <p>Messaging is unavailable.</p>
              </div>

              {/* Input Footer */}
              <div className="p-3 bg-white border-t border-black/15 space-y-1.5">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    disabled
                    aria-label="Message Mark"
                    placeholder="Message Mark"
                    className="flex-1 bg-white hover:bg-black/5 focus:bg-white border border-black/15 focus:border-brand rounded-md px-3 py-2 text-xs text-black placeholder:text-black/65 focus:outline-none transition"
                  />
                  <button
                    type="button"
                    disabled
                    aria-label="Send message"
                    className="p-2 bg-brand hover:brightness-95 disabled:opacity-40 disabled:hover:bg-brand text-black rounded-md transition cursor-pointer disabled:cursor-not-allowed"
                    title="Send"
                  >
                    <PaperAirplaneIcon className="w-4 h-4 -rotate-45 text-black" />
                  </button>
                </div>
                <div className="flex items-center justify-between text-[10px] text-black/65 px-1">
                  <span>Mark • Maatram AI Assistant</span>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
