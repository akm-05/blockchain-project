import { useState, useEffect, useCallback, useRef } from "react";
import { formatEther, parseAbiItem } from "viem";
import { publicClient } from "../lib/wagmi";
import { PRAISE_BOARD_ABI } from "../contracts/PraiseBoardABI";

export interface SupporterEntry {
  id: string;
  sender: string;
  amount: string;
  rawAmount: bigint;
  note: string;
  timestamp: number;
  txHash: string;
  blockNumber: bigint;
  isOptimistic?: boolean;
}

const tipReceivedEventAbiItem = parseAbiItem(
  "event TipReceived(address indexed sender, uint256 amount, string note, uint256 timestamp)"
);

// Block your contract was deployed at — no point scanning before this
const DEPLOYMENT_BLOCK = 11418129n;

// QuickNode free-tier "Discover" plan caps eth_getLogs at a 5-block range per call
const MAX_BLOCK_RANGE = 5n;

function decodeLogs(logs: Awaited<ReturnType<typeof publicClient.getLogs>>): SupporterEntry[] {
  return logs.map((log) => {
    const sender = log.args.sender || "0x0000000000000000000000000000000000000000";
    const amount = log.args.amount ?? 0n;
    const note = log.args.note || "";
    const timestamp = Number(log.args.timestamp || 0n);

    return {
      id: `${log.transactionHash}-${log.logIndex}`,
      sender,
      amount: formatEther(amount),
      rawAmount: amount,
      note,
      timestamp: timestamp > 0 ? timestamp : Math.floor(Date.now() / 1000),
      txHash: log.transactionHash,
      blockNumber: log.blockNumber || 0n,
      isOptimistic: false,
    };
  });
}

export function useSupporterWall(contractAddress: `0x${string}`) {
  const [logsEntries, setLogsEntries] = useState<SupporterEntry[]>([]);
  const [optimisticEntries, setOptimisticEntries] = useState<SupporterEntry[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const isMountedRef = useRef<boolean>(true);

  // Tracks the highest block we've already scanned, so polling never re-walks the whole chain
  const lastScannedBlockRef = useRef<bigint | null>(null);
  // Accumulates decoded entries across both the initial chunked scan and later incremental polls
  const allEntriesRef = useRef<Map<string, SupporterEntry>>(new Map());

  const reconcileOptimistic = useCallback((confirmed: SupporterEntry[]) => {
    const confirmedHashes = new Set(confirmed.map((e) => e.txHash.toLowerCase()));
    setOptimisticEntries((prev) =>
      prev.filter((opt) => !confirmedHashes.has(opt.txHash.toLowerCase()))
    );
  }, []);

  const publishEntries = useCallback(() => {
    const merged = Array.from(allEntriesRef.current.values());
    merged.sort((a, b) => b.timestamp - a.timestamp);
    if (isMountedRef.current) {
      setLogsEntries(merged);
      reconcileOptimistic(merged);
    }
  }, [reconcileOptimistic]);

  // One-time chunked walk from DEPLOYMENT_BLOCK to the current chain tip, 5 blocks at a time
  const fetchHistoricalLogs = useCallback(async () => {
    if (!contractAddress || contractAddress === "0x0000000000000000000000000000000000000000") {
      setIsLoading(false);
      return;
    }

    try {
      setError(null);
      const currentBlock = await publicClient.getBlockNumber();

      let from = DEPLOYMENT_BLOCK;
      while (from <= currentBlock) {
        const to = from + MAX_BLOCK_RANGE - 1n > currentBlock ? currentBlock : from + MAX_BLOCK_RANGE - 1n;

        const logs = await publicClient.getLogs({
          address: contractAddress,
          event: tipReceivedEventAbiItem,
          fromBlock: from,
          toBlock: to,
        });

        for (const entry of decodeLogs(logs)) {
          allEntriesRef.current.set(entry.id, entry);
        }

        from = to + 1n;
      }

      lastScannedBlockRef.current = currentBlock;
      publishEntries();
      if (isMountedRef.current) setIsLoading(false);
    } catch (err: unknown) {
      console.error("Error fetching supporter wall event logs:", err);
      if (isMountedRef.current) {
        setError(err instanceof Error ? err.message : "Failed to load supporter event logs");
        setIsLoading(false);
      }
    }
  }, [contractAddress, publishEntries]);

  // Ongoing polling: only ask for logs since the last block we've already scanned.
  // Still chunks defensively in case of a large gap (e.g. tab was backgrounded for a while).
  const fetchIncrementalLogs = useCallback(async () => {
    if (!contractAddress || contractAddress === "0x0000000000000000000000000000000000000000") {
      return;
    }
    if (lastScannedBlockRef.current === null) {
      // Historical scan hasn't run yet, nothing to increment from
      return;
    }

    try {
      setError(null);
      const currentBlock = await publicClient.getBlockNumber();
      let from = lastScannedBlockRef.current + 1n;

      if (from > currentBlock) {
        // No new blocks since last scan
        return;
      }

      while (from <= currentBlock) {
        const to = from + MAX_BLOCK_RANGE - 1n > currentBlock ? currentBlock : from + MAX_BLOCK_RANGE - 1n;

        const logs = await publicClient.getLogs({
          address: contractAddress,
          event: tipReceivedEventAbiItem,
          fromBlock: from,
          toBlock: to,
        });

        for (const entry of decodeLogs(logs)) {
          allEntriesRef.current.set(entry.id, entry);
        }

        from = to + 1n;
      }

      lastScannedBlockRef.current = currentBlock;
      publishEntries();
    } catch (err: unknown) {
      console.error("Error fetching incremental supporter wall logs:", err);
      if (isMountedRef.current) {
        setError(err instanceof Error ? err.message : "Failed to load supporter event logs");
      }
    }
  }, [contractAddress, publishEntries]);

  // Add an optimistic pending tip during broadcast
  const addOptimisticTip = useCallback((entry: Omit<SupporterEntry, "id" | "blockNumber" | "isOptimistic">) => {
    const optimisticItem: SupporterEntry = {
      ...entry,
      id: `opt-${entry.txHash}`,
      blockNumber: 0n,
      isOptimistic: true,
    };

    setOptimisticEntries((prev) => [optimisticItem, ...prev]);
  }, []);

  // Set up initial scan, polling & live log watching
  useEffect(() => {
    isMountedRef.current = true;
    allEntriesRef.current = new Map();
    lastScannedBlockRef.current = null;

    fetchHistoricalLogs();

    // Poll every 5 seconds — after the first load this only fetches blocks since the last scan
    const interval = setInterval(() => {
      fetchIncrementalLogs();
    }, 5000);

    // Subscribe to real-time events for instant updates between polls
    let unwatch: (() => void) | undefined;
    if (contractAddress && contractAddress !== "0x0000000000000000000000000000000000000000") {
      try {
        unwatch = publicClient.watchContractEvent({
          address: contractAddress,
          abi: PRAISE_BOARD_ABI,
          eventName: "TipReceived",
          onLogs: () => {
            fetchIncrementalLogs();
          },
        });
      } catch (e) {
        console.warn("Event subscription setup failed, relying on polling fallback:", e);
      }
    }

    return () => {
      isMountedRef.current = false;
      clearInterval(interval);
      if (unwatch) unwatch();
    };
  }, [contractAddress, fetchHistoricalLogs, fetchIncrementalLogs]);

  // Combine confirmed logs with non-reconciled optimistic pending tips
  const confirmedHashes = new Set(logsEntries.map((e) => e.txHash.toLowerCase()));
  const activeOptimistic = optimisticEntries.filter(
    (opt) => !confirmedHashes.has(opt.txHash.toLowerCase())
  );

  const combinedWall = [...activeOptimistic, ...logsEntries];

  return {
    wallEntries: combinedWall,
    isLoading,
    error,
    refetchLogs: fetchHistoricalLogs,
    addOptimisticTip,
  };
}