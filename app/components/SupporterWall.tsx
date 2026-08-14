"use client";

import React from "react";
import { SupporterEntry } from "../hooks/useSupporterWall";
import { MessageSquare, RefreshCw, Sparkles, Clock, CheckCircle, Flame } from "lucide-react";

interface SupporterWallProps {
  entries: SupporterEntry[];
  isLoading: boolean;
  onRefresh: () => void;
}

export function SupporterWall({ entries, isLoading, onRefresh }: SupporterWallProps) {
  const formatAddress = (addr: string) => {
    if (!addr || addr.length < 10) return addr;
    return `${addr.substring(0, 6)}...${addr.substring(addr.length - 4)}`;
  };

  const formatTime = (ts: number) => {
    if (!ts) return "Recently";
    const date = new Date(ts * 1000);
    const now = new Date();
    const diffSecs = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (diffSecs < 60) return "Just now";
    if (diffSecs < 3600) return `${Math.floor(diffSecs / 60)}m ago`;
    if (diffSecs < 86400) return `${Math.floor(diffSecs / 3600)}h ago`;
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  };

  return (
    <div className="bg-slate-900/80 backdrop-blur-md border border-slate-800 rounded-2xl p-6 shadow-2xl flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between pb-4 mb-6 border-b border-slate-800/80">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-white tracking-tight">Supporter Wall</h2>
            <span className="flex items-center gap-1 text-[11px] font-semibold text-indigo-400 bg-indigo-500/10 px-2.5 py-0.5 rounded-full border border-indigo-500/20">
              <Sparkles className="w-3 h-3" /> Event Log Verified
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Populated strictly from decoded <code className="text-pink-400 font-mono">TipReceived</code> logs on chain
          </p>
        </div>

        <button
          onClick={onRefresh}
          disabled={isLoading}
          className="p-2 text-slate-400 hover:text-white bg-slate-800/50 hover:bg-slate-800 border border-slate-700/50 rounded-xl transition-all"
          title="Refresh event logs"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-indigo-400" : ""}`} />
        </button>
      </div>

      {/* Supporter Wall Content */}
      <div className="flex-1 space-y-4 max-h-[600px] overflow-y-auto pr-1 custom-scrollbar">
        {isLoading && entries.length === 0 ? (
          <div className="py-16 text-center text-slate-500">
            <RefreshCw className="w-8 h-8 animate-spin mx-auto text-indigo-500 mb-3" />
            <p className="text-sm font-medium">Querying Sepolia event logs...</p>
          </div>
        ) : entries.length === 0 ? (
          <div className="py-16 text-center border-2 border-dashed border-slate-800 rounded-xl p-8">
            <MessageSquare className="w-10 h-10 mx-auto text-slate-600 mb-3" />
            <h3 className="text-base font-semibold text-slate-300">No Supporters Yet</h3>
            <p className="text-xs text-slate-500 max-w-xs mx-auto mt-1">
              Be the very first commuter to leave a tip and record your message on the Praise Board!
            </p>
          </div>
        ) : (
          entries.map((entry) => (
            <div
              key={entry.id}
              className={`p-4 rounded-xl border transition-all duration-300 ${
                entry.isOptimistic
                  ? "bg-amber-500/5 border-amber-500/30 animate-pulse"
                  : "bg-slate-950/60 hover:bg-slate-950/90 border-slate-800/80 hover:border-slate-700"
              }`}
            >
              {/* Top Row: Sender Address, Amount, Timestamp */}
              <div className="flex items-center justify-between gap-3 mb-2">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-500 flex items-center justify-center text-white text-xs font-bold font-mono shadow-md">
                    {entry.sender.substring(2, 4).toUpperCase()}
                  </div>
                  <div>
                    <a
                      href={`https://sepolia.etherscan.io/address/${entry.sender}`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono text-xs font-semibold text-slate-200 hover:text-indigo-400 transition-colors"
                    >
                      {formatAddress(entry.sender)}
                    </a>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 bg-gradient-to-r from-emerald-500/10 to-teal-500/10 border border-emerald-500/20 text-emerald-400 font-mono font-bold text-xs rounded-lg">
                    +{entry.amount} ETH
                  </span>

                  {entry.isOptimistic ? (
                    <span className="flex items-center gap-1 text-[10px] font-semibold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                      <Clock className="w-3 h-3 animate-spin" /> Mining...
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-500 flex items-center gap-1 font-medium">
                      <Clock className="w-3 h-3" /> {formatTime(entry.timestamp)}
                    </span>
                  )}
                </div>
              </div>

              {/* Note Content */}
              {entry.note ? (
                <p className="text-sm text-slate-300 bg-slate-900/60 p-3 rounded-lg border border-slate-800/50 mt-2 font-sans leading-relaxed break-words">
                  "{entry.note}"
                </p>
              ) : (
                <p className="text-xs text-slate-600 italic mt-1">(Sent a tip with no note)</p>
              )}

              {/* Footer info & log verification tag */}
              <div className="flex justify-between items-center mt-3 pt-2 border-t border-slate-800/40 text-[10px] text-slate-500">
                <span className="flex items-center gap-1 text-slate-400">
                  <CheckCircle className="w-3 h-3 text-emerald-500" /> Log Decoded
                </span>
                {entry.txHash && (
                  <a
                    href={`https://sepolia.etherscan.io/tx/${entry.txHash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-indigo-400/80 hover:text-indigo-300 underline"
                  >
                    tx: {entry.txHash.substring(0, 8)}...
                  </a>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
