"use client";

import React, { useState } from "react";
import { parseEther, formatEther } from "viem";
import { useAccount, useWriteContract, useSwitchChain } from "wagmi";
import { sepolia } from "wagmi/chains";
import { publicClient } from "../lib/wagmi";
import { PRAISE_BOARD_ABI } from "../contracts/PraiseBoardABI";
import { SupporterEntry } from "../hooks/useSupporterWall";
import { AlertCircle, CheckCircle2, Loader2, Send, ShieldAlert, Wallet } from "lucide-react";

interface TipFormProps {
  contractAddress: `0x${string}`;
  onOptimisticTipAdded: (tip: Omit<SupporterEntry, "id" | "blockNumber" | "isOptimistic">) => void;
  onSuccess: () => void;
}

export function TipForm({ contractAddress, onOptimisticTipAdded, onSuccess }: TipFormProps) {
  const { address, isConnected, chain } = useAccount();
  const { switchChain } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();

  const [amount, setAmount] = useState<string>("0.005");
  const [note, setNote] = useState<string>("");
  const [status, setStatus] = useState<"idle" | "submitting" | "mining" | "success" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);

  const MAX_NOTE_LENGTH = 280;
  const isWrongNetwork = isConnected && chain?.id !== sepolia.id;
  const charsRemaining = MAX_NOTE_LENGTH - note.length;

  const handlePresetAmount = (preset: string) => {
    setAmount(preset);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!isConnected || !address) {
      setErrorMessage("Please connect your wallet first.");
      return;
    }

    if (isWrongNetwork) {
      setErrorMessage("Please switch your wallet network to Ethereum Sepolia.");
      return;
    }

    if (note.length > MAX_NOTE_LENGTH) {
      setErrorMessage(`Note exceeds maximum length of ${MAX_NOTE_LENGTH} characters.`);
      return;
    }

    let parsedValue: bigint;
    try {
      parsedValue = parseEther(amount);
      if (parsedValue <= 0n) {
        setErrorMessage("Please enter a valid tip amount greater than 0 ETH.");
        return;
      }
    } catch {
      setErrorMessage("Invalid ETH amount entered.");
      return;
    }

    try {
      setStatus("submitting");
      setTxHash(null);

      // 1. Send transaction to contract
      const hash = await writeContractAsync({
        address: contractAddress,
        abi: PRAISE_BOARD_ABI,
        functionName: "tip",
        args: [note],
        value: parsedValue,
      });

      setTxHash(hash);
      setStatus("mining");

      // 2. Add optimistic tip to local UI state for instant feedback
      onOptimisticTipAdded({
        sender: address,
        amount: formatEther(parsedValue),
        rawAmount: parsedValue,
        note,
        timestamp: Math.floor(Date.now() / 1000),
        txHash: hash,
      });

      // 3. Inspect receipt status strictly
      const receipt = await publicClient.waitForTransactionReceipt({ hash });

      if (receipt.status === "reverted") {
        setStatus("error");
        setErrorMessage("The transaction failed on-chain (reverted).");
      } else {
        setStatus("success");
        setNote("");
        onSuccess();
      }
    } catch (err: any) {
      console.error("Tip transaction error:", err);
      setStatus("error");

      // Distinct handling for user rejection
      const isRejected =
        err?.code === 4001 ||
        err?.code === "ACTION_REJECTED" ||
        err?.name === "UserRejectedRequestError" ||
        (err?.message && (
          err.message.toLowerCase().includes("rejected") ||
          err.message.toLowerCase().includes("user denied") ||
          err.message.toLowerCase().includes("declined")
        ));

      if (isRejected) {
        setErrorMessage("You declined the request in your wallet.");
      } else {
        setErrorMessage(err?.shortMessage || err?.message || "Failed to complete transaction.");
      }
    }
  };

  return (
    <div className="bg-slate-900/80 backdrop-blur-md border border-slate-800 rounded-2xl p-6 shadow-2xl">
      <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-800/80">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">Leave a Tip & Note</h2>
          <p className="text-xs text-slate-400 mt-1">
            Your note will be immutably broadcast to Sepolia event logs
          </p>
        </div>
        <span className="px-3 py-1 text-xs font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-full">
          Sepolia Testnet
        </span>
      </div>

      {/* Network Switch Warning */}
      {isWrongNetwork && (
        <div className="mb-6 p-4 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-start gap-3 text-amber-300 text-sm">
          <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-semibold text-amber-200">Wrong Network Detected</p>
            <p className="text-xs text-amber-300/80 mt-0.5">
              You are connected to {chain?.name || "another chain"}. Please switch to Ethereum Sepolia to send tips.
            </p>

            {/* Separate UI Branch for switching network */}
            {switchChain && (
              <button
                type="button"
                onClick={() => switchChain({ chainId: sepolia.id })}
                className="mt-3 px-3 py-1.5 bg-amber-500 text-slate-950 font-bold text-xs rounded-lg hover:bg-amber-400 transition-colors shadow-md"
              >
                Switch to Sepolia Network
              </button>
            )}
          </div>
        </div>
      )}

      {/* Form Content */}
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Preset & Amount Selector */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
            Tip Amount (ETH)
          </label>
          <div className="grid grid-cols-4 gap-2 mb-3">
            {["0.001", "0.005", "0.01", "0.05"].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => handlePresetAmount(preset)}
                className={`py-2 text-xs font-bold rounded-lg border transition-all ${
                  amount === preset
                    ? "bg-indigo-600 border-indigo-500 text-white shadow-lg shadow-indigo-500/20"
                    : "bg-slate-800/60 border-slate-700 text-slate-300 hover:bg-slate-800 hover:border-slate-600"
                }`}
              >
                {preset} ETH
              </button>
            ))}
          </div>

          <div className="relative">
            <input
              type="number"
              step="0.0001"
              min="0.0001"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.005"
              disabled={status === "submitting" || status === "mining"}
              className="w-full bg-slate-950/80 border border-slate-800 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all font-mono"
            />
            <span className="absolute right-4 top-3 text-xs font-bold text-slate-500">ETH</span>
          </div>
        </div>

        {/* Note Input */}
        <div>
          <div className="flex justify-between items-center mb-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Supporter Note
            </label>
            <span
              className={`text-xs font-mono font-medium ${
                charsRemaining < 20 ? "text-rose-400" : "text-slate-500"
              }`}
            >
              {charsRemaining} / {MAX_NOTE_LENGTH}
            </span>
          </div>
          <textarea
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={MAX_NOTE_LENGTH}
            placeholder="Write a message of appreciation or encouragement..."
            disabled={status === "submitting" || status === "mining"}
            className="w-full bg-slate-950/80 border border-slate-800 rounded-xl p-4 text-white text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all placeholder:text-slate-600 resize-none"
          />
        </div>

        {/* Error Alert Box */}
        {errorMessage && (
          <div className="p-4 bg-rose-500/10 border border-rose-500/20 rounded-xl flex items-start gap-3 text-rose-300 text-xs animate-fadeIn">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <div className="flex-1">
              <span className="font-semibold block text-rose-200">Transaction Notice</span>
              {errorMessage}
            </div>
          </div>
        )}

        {/* Success Alert Box */}
        {status === "success" && (
          <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl flex items-start gap-3 text-emerald-300 text-xs animate-fadeIn">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div className="flex-1">
              <span className="font-semibold block text-emerald-200">Tip Successfully Received!</span>
              Your tip has been mined and logged on-chain. The supporter wall will automatically update.
              {txHash && (
                <a
                  href={`https://sepolia.etherscan.io/tx/${txHash}`}
                  target="_blank"
                  rel="noreferrer"
                  className="block mt-1 text-emerald-400 underline font-mono text-[11px]"
                >
                  View on Sepolia Etherscan &rarr;
                </a>
              )}
            </div>
          </div>
        )}

        {/* Submit Button */}
        <button
          type="submit"
          disabled={!isConnected || isWrongNetwork || status === "submitting" || status === "mining"}
          className={`w-full py-3.5 px-6 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all duration-200 ${
            !isConnected
              ? "bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700/50"
              : isWrongNetwork
              ? "bg-amber-600/30 text-amber-300 border border-amber-500/30 cursor-not-allowed"
              : status === "submitting" || status === "mining"
              ? "bg-indigo-700 text-white cursor-wait opacity-90 shadow-lg shadow-indigo-600/20"
              : "bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 text-white hover:opacity-95 shadow-xl shadow-indigo-500/25 active:scale-[0.99]"
          }`}
        >
          {status === "submitting" ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Confirming in Wallet...</span>
            </>
          ) : status === "mining" ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-indigo-300" />
              <span>Mining on Sepolia...</span>
            </>
          ) : !isConnected ? (
            <>
              <Wallet className="w-4 h-4" />
              <span>Connect Wallet to Tip</span>
            </>
          ) : (
            <>
              <Send className="w-4 h-4" />
              <span>Send Tip ({amount} ETH)</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
}
