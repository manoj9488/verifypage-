import React, { useState, useEffect } from "react";
import Web3 from "web3";

interface GuessInfoProps {
  guessId?: number;
  targetBlockCount?: number;
  tokenSize?: number;
  paidGuess?: boolean;
  complex?: boolean;
  actualHash?: string;
  secretKey?: string;
  dummyHash?: string;
}

interface GuessEntry {
  guessId: number;
  actualHash: string;
  secretKey: string;
  userHashGuess: string;
  targetBlockNumber: number;
  targetVerified: number;
  tokenSize: number;
  paidGuess: boolean;
  complex: boolean;
}

interface MatchResult {
  token: string;
  hex1: {
    startByte: number;
    endByte: number;
    leftSkip: boolean;
    rightSkip: boolean;
  };
  hex2: {
    startByte: number;
    endByte: number;
    leftSkip: boolean;
    rightSkip: boolean;
  };
  encoded: string;
}

interface BlockRangeIndication {
  blockDistance: number;
  indication: "dark green" | "light green" | "light red" | "dark red";
  color: string;
}

interface ComplexCalculation {
  targetBlockNumber: number;
  targetBlockHash: string;
  byteHex: string;
  adjustedRanBlockPos: number;
  randomBlockNumber: number;
  randomBlockHash: string;
}

const GuessInfo: React.FC<GuessInfoProps> = ({
  guessId = 1,
  targetBlockCount = 27258050,
  tokenSize = 3,
  paidGuess = false,
  complex = true,
  actualHash = "0x5d2460186f7233c927e7db2dc703c0e500b653ca82273b7bfad8045d85a470",
  secretKey = "0x10ca3eff73ebec87d2394fc58560afeab86dac7a21f5e402ea0a55e5c8a6758f",
  dummyHash = "0xe2475c80a56daf75c6d704eaadb730719601c8b664144c0e4aea8574a8cf59f2",
}) => {
  const [generatedHash, setGeneratedHash] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [web3Instance, setWeb3Instance] = useState<Web3 | null>(null);
  const [matches, setMatches] = useState<MatchResult[]>([]);
  const [blockRangeIndication, setBlockRangeIndication] =
    useState<BlockRangeIndication | null>(null);
  const [complexCalculation, setComplexCalculation] =
    useState<ComplexCalculation | null>(null);
  const [showComplexCalculation, setShowComplexCalculation] = useState(false);

  // Initialize Web3 instance
  useEffect(() => {
    const initWeb3 = async () => {
      try {
        const web3 = new Web3(
          "https://polygon-amoy.infura.io/v3/15817b570c64442b8913e5d031b6ee29",
        );
        setWeb3Instance(web3);
      } catch (error) {
        console.error("Error initializing Web3:", error);
      }
    };
    initWeb3();
  }, []);

  // Utility functions from original code
  const isValidChar = (hexStr: string): boolean => {
    const cleanHex = hexStr.startsWith("0x") ? hexStr.slice(2) : hexStr;
    return /^[0-9a-fA-F]{64}$/.test(cleanHex);
  };

  const removePrefix = (hexStr: string): string => {
    return hexStr.startsWith("0x") ? hexStr.slice(2) : hexStr;
  };

  const tokenize = (hexStr: string, tokenSize: number): string[] => {
    const tokens: string[] = [];
    for (let i = 0; i <= hexStr.length - tokenSize; i++) {
      tokens.push(hexStr.slice(i, i + tokenSize));
    }
    return tokens;
  };

  const genHashData = (entValue: string): string => {
    if (!web3Instance) return "";
    return web3Instance.utils.keccak256(entValue);
  };

  const encodeMatch = (hitHex1: any, hitHex2: any): string => {
    if (!web3Instance) return "";

    return web3Instance.eth.abi.encodeParameters(
      ["uint8", "uint8", "bool", "bool", "uint8", "uint8", "bool", "bool"],
      [
        hitHex1.startByte,
        hitHex1.endByte,
        hitHex1.leftSkip,
        hitHex1.rightSkip,
        hitHex2.startByte,
        hitHex2.endByte,
        hitHex2.leftSkip,
        hitHex2.rightSkip,
      ],
    );
  };

  // Get random block hash for complex guesses
  const getRandomBlockHash = async (
    seedHash: string,
    targetBlockNumber: number,
  ) => {
    if (!web3Instance) return null;

    try {
      let cleanSeedHash = seedHash.startsWith("0x")
        ? seedHash.slice(2)
        : seedHash;
      const byteHex = cleanSeedHash.slice(30, 32);
      const ranBlockPos = parseInt(byteHex, 16);

      let adjustedRanBlockPos = ranBlockPos;
      if (adjustedRanBlockPos > 127) {
        adjustedRanBlockPos = Math.floor(adjustedRanBlockPos / 2);
      }

      const randomBlockNumber = targetBlockNumber - adjustedRanBlockPos;
      const block = await web3Instance.eth.getBlock(randomBlockNumber);

      if (block && block.hash) {
        return {
          hash: block.hash as string,
          byteHex,
          adjustedRanBlockPos,
          randomBlockNumber,
        };
      }
      return null;
    } catch (error) {
      console.error("Error getting random block hash:", error);
      return null;
    }
  };

  // Calculate block range indication based on distance
  const calculateBlockRangeIndication = (
    blockDistance: number,
    isComplex: boolean,
  ): BlockRangeIndication => {
    let indication: "dark green" | "light green" | "light red" | "dark red";
    let color: string;

    if (!isComplex) {
      if (blockDistance <= 64) {
        indication = "dark green";
        color = "#006400";
      } else if (blockDistance <= 128) {
        indication = "light green";
        color = "#90EE90";
      } else if (blockDistance <= 192) {
        indication = "light red";
        color = "#FF7F7F";
      } else {
        indication = "dark red";
        color = "#8B0000";
      }
    } else {
      if (blockDistance <= 32) {
        indication = "dark green";
        color = "#006400";
      } else if (blockDistance <= 64) {
        indication = "light green";
        color = "#90EE90";
      } else if (blockDistance <= 96) {
        indication = "light red";
        color = "#FF7F7F";
      } else {
        indication = "dark red";
        color = "#8B0000";
      }
    }

    return { blockDistance, indication, color };
  };

  // Fetch generated hash from blockchain
  const handleFetchHash = async () => {
    if (!web3Instance) {
      alert("Web3 not initialized");
      return;
    }

    setIsGenerating(true);

    try {
      // Get current block number
      const currentBlockNumber = await web3Instance.eth.getBlockNumber();
      const blockDistance = Number(currentBlockNumber) - targetBlockCount;

      // Check if block is mined
      if (blockDistance < 0) {
        alert("Block yet to be mined");
        return;
      }

      let targetBlockHash = "";
      let complexCalc: ComplexCalculation | null = null;

      if (!complex) {
        // Simple guess - check block distance limits
        if (blockDistance > 255) {
          alert(`Block out of range. Block Distance: ${blockDistance}`);
          return;
        }

        const block = await web3Instance.eth.getBlock(targetBlockCount);
        if (block && block.hash) {
          targetBlockHash = block.hash as string;
        } else {
          alert("Block hash retrieve issue");
          return;
        }
      } else {
        // Complex guess - check block distance limits
        if (blockDistance > 128) {
          alert(`Block out of range. Block Distance: ${blockDistance}`);
          return;
        }

        // Get target block first
        const targetBlock = await web3Instance.eth.getBlock(targetBlockCount);
        if (!targetBlock || !targetBlock.hash) {
          alert("Target block hash retrieve issue");
          return;
        }

        const targetHash = targetBlock.hash as string;

        // Get random block based on target block hash
        const randomBlockData = await getRandomBlockHash(
          targetHash,
          targetBlockCount,
        );

        if (!randomBlockData) {
          alert("Random block hash retrieve issue");
          return;
        }

        targetBlockHash = randomBlockData.hash;

        // Set complex calculation data
        complexCalc = {
          targetBlockNumber: targetBlockCount,
          targetBlockHash: targetHash,
          byteHex: randomBlockData.byteHex,
          adjustedRanBlockPos: randomBlockData.adjustedRanBlockPos,
          randomBlockNumber: randomBlockData.randomBlockNumber,
          randomBlockHash: randomBlockData.hash,
        };

        setComplexCalculation(complexCalc);
        setShowComplexCalculation(true);
      }

      // Set block range indication
      const indication = calculateBlockRangeIndication(blockDistance, complex);
      setBlockRangeIndication(indication);

      setGeneratedHash(targetBlockHash);
    } catch (error) {
      console.error("Error fetching hash:", error);
      alert("Error fetching blockchain hash");
    } finally {
      setIsGenerating(false);
    }
  };

  // Compare hex values and find matches
  const compareHexValues = async (
    hex1: string,
    hex2: string,
    tokenSize: number,
  ): Promise<MatchResult[]> => {
    const cleanHex1 = removePrefix(hex1.toLowerCase());
    const cleanHex2 = removePrefix(hex2.toLowerCase());

    if (!isValidChar(cleanHex1) || !isValidChar(cleanHex2)) {
      alert("Both hex strings must be valid 64-character hexadecimal strings.");
      return [];
    }

    if (tokenSize < 3 || tokenSize > 64) {
      alert("Token size must be between 3 and 64.");
      return [];
    }

    const tokens1 = tokenize(cleanHex1, tokenSize);
    const tokens2 = tokenize(cleanHex2, tokenSize);
    const matches: MatchResult[] = [];

    tokens1.forEach((token1, i) => {
      tokens2.forEach((token2, j) => {
        if (token1 === token2) {
          const hitHex1 = {
            startByte: Math.floor(i / 2),
            endByte: Math.floor((i + tokenSize - 1) / 2),
            leftSkip: i / 2 !== 0,
            rightSkip: (i + tokenSize) / 2 !== 0,
          };

          const hitHex2 = {
            startByte: Math.floor(j / 2),
            endByte: Math.floor((j + tokenSize - 1) / 2),
            leftSkip: j / 2 !== 0,
            rightSkip: (j + tokenSize) / 2 !== 0,
          };

          matches.push({
            token: token1,
            hex1: hitHex1,
            hex2: hitHex2,
            encoded: encodeMatch(hitHex1, hitHex2),
          });
        }
      });
    });

    return matches;
  };

  // Verify off-chain logic
  const handleVerifyOffChain = async () => {
    if (!generatedHash || !web3Instance) {
      alert("Please generate hash first");
      return;
    }

    setIsVerifying(true);

    try {
      // Compare hex values and find matches
      const foundMatches = await compareHexValues(
        actualHash,
        generatedHash,
        tokenSize,
      );
      setMatches(foundMatches);

      if (foundMatches.length > 0) {
        alert(
          `✅ Verification Complete! Found ${foundMatches.length} pattern match(es)!`,
        );
      } else {
        alert("❌ No pattern matches found");
      }
    } catch (error) {
      console.error("Verification error:", error);
      alert(`Verification failed: ${error}`);
    } finally {
      setIsVerifying(false);
    }
  };

  const handleBack = () => {
    console.log("Going back...");
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="text-center mb-10">
          <h1 className="text-5xl font-bold bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400 bg-clip-text text-transparent mb-2">
            Hash Pattern Verification
          </h1>
          <p className="text-gray-400 text-lg">
            Blockchain Hash Matching System
          </p>
        </div>

        {/* Main Content */}
        <div className="max-w-6xl mx-auto">
          {/* Info Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <div className="bg-white/5 backdrop-blur-lg rounded-xl p-4 border border-white/10 hover:border-purple-500/50 transition-all">
              <div className="flex items-center justify-between">
                <span className="text-gray-400 text-sm">Guess ID</span>
                <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></div>
              </div>
              <div className="text-2xl font-bold text-white mt-1">
                #{guessId}
              </div>
            </div>

            <div className="bg-white/5 backdrop-blur-lg rounded-xl p-4 border border-white/10 hover:border-purple-500/50 transition-all">
              <span className="text-gray-400 text-sm">Target Block</span>
              <div className="text-2xl font-bold text-white mt-1">
                {targetBlockCount.toLocaleString()}
              </div>
            </div>

            <div className="bg-white/5 backdrop-blur-lg rounded-xl p-4 border border-white/10 hover:border-purple-500/50 transition-all">
              <span className="text-gray-400 text-sm">Token Size</span>
              <div className="text-2xl font-bold text-white mt-1">
                {tokenSize} chars
              </div>
            </div>

            <div className="bg-white/5 backdrop-blur-lg rounded-xl p-4 border border-white/10 hover:border-purple-500/50 transition-all">
              <span className="text-gray-400 text-sm">Mode</span>
              <div className="mt-2 flex gap-2">
                <span
                  className={`px-2 py-1 rounded-full text-xs font-semibold ${complex ? "bg-gradient-to-r from-purple-500 to-pink-500" : "bg-gradient-to-r from-blue-500 to-cyan-500"} text-white`}
                >
                  {complex ? "Complex" : "Simple"}
                </span>
                <span
                  className={`px-2 py-1 rounded-full text-xs font-semibold ${paidGuess ? "bg-gradient-to-r from-green-500 to-emerald-500" : "bg-gradient-to-r from-gray-500 to-gray-600"} text-white`}
                >
                  {paidGuess ? "Paid" : "Free"}
                </span>
              </div>
            </div>
          </div>

          {/* Hash Information Section */}
          <div className="space-y-4 mb-8">
            <div className="bg-white/5 backdrop-blur-lg rounded-xl p-6 border border-white/10">
              <div className="flex items-center mb-3">
                <div className="w-3 h-3 bg-green-400 rounded-full mr-2"></div>
                <h3 className="text-lg font-semibold text-white">
                  Actual Hash
                </h3>
              </div>
              <div className="bg-black/30 rounded-lg p-3 font-mono text-sm text-green-400 break-all">
                {actualHash}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white/5 backdrop-blur-lg rounded-xl p-6 border border-white/10">
                <div className="flex items-center mb-3">
                  <div className="w-3 h-3 bg-yellow-400 rounded-full mr-2"></div>
                  <h3 className="text-lg font-semibold text-white">
                    Secret Key
                  </h3>
                </div>
                <div className="bg-black/30 rounded-lg p-3 font-mono text-xs text-yellow-400 break-all">
                  {secretKey}
                </div>
              </div>

              <div className="bg-white/5 backdrop-blur-lg rounded-xl p-6 border border-white/10">
                <div className="flex items-center mb-3">
                  <div className="w-3 h-3 bg-purple-400 rounded-full mr-2"></div>
                  <h3 className="text-lg font-semibold text-white">
                    Dummy Hash
                  </h3>
                </div>
                <div className="bg-black/30 rounded-lg p-3 font-mono text-xs text-purple-400 break-all">
                  {dummyHash}
                </div>
              </div>
            </div>
          </div>

          {/* Generated Hash Section */}
          <div className="bg-white/5 backdrop-blur-lg rounded-xl p-6 border border-white/10 mb-6">
            <h3 className="text-lg font-semibold text-white mb-4">
              Generate Blockchain Hash
            </h3>
            <div className="space-y-4">
              <div>
                <label className="text-gray-400 text-sm block mb-2">
                  Generated Hash
                </label>
                <input
                  type="text"
                  value={generatedHash}
                  onChange={(e) => setGeneratedHash(e.target.value)}
                  disabled={isGenerating}
                  className="w-full px-4 py-3 bg-black/30 border border-white/10 rounded-lg text-white font-mono text-sm focus:border-purple-500 focus:outline-none transition-all"
                  placeholder="Click fetch to generate hash from blockchain..."
                />
              </div>

              <button
                onClick={handleFetchHash}
                disabled={isGenerating || !web3Instance}
                className="px-6 py-3 bg-gradient-to-r from-blue-500 to-purple-600 text-white rounded-lg font-semibold hover:from-blue-600 hover:to-purple-700 disabled:from-gray-600 disabled:to-gray-700 disabled:cursor-not-allowed transition-all transform hover:scale-105 flex items-center"
              >
                {isGenerating && (
                  <svg
                    className="animate-spin h-5 w-5 mr-2"
                    viewBox="0 0 24 24"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                      fill="none"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    />
                  </svg>
                )}
                {isGenerating
                  ? "Fetching from Blockchain..."
                  : "Fetch Generated Hash"}
              </button>
            </div>
          </div>

          {/* Block Range Indication */}
          {blockRangeIndication && (
            <div className="bg-white/5 backdrop-blur-lg rounded-xl p-6 border border-white/10 mb-6">
              <h3 className="text-lg font-semibold text-white mb-4">
                Block Range Status
              </h3>
              <div className="flex items-center gap-4">
                <div
                  className="px-6 py-3 rounded-lg font-bold text-white shadow-lg"
                  style={{
                    backgroundColor: blockRangeIndication.color,
                    boxShadow: `0 4px 20px ${blockRangeIndication.color}50`,
                  }}
                >
                  {blockRangeIndication.indication
                    .toUpperCase()
                    .replace(" ", " ")}
                </div>
                <div className="text-gray-300">
                  <span className="text-sm text-gray-400">Block Distance:</span>
                  <span className="ml-2 text-xl font-bold">
                    {blockRangeIndication.blockDistance}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Retrieved Hash Display */}
          {generatedHash && !isGenerating && (
            <div className="bg-white/5 backdrop-blur-lg rounded-xl p-6 border border-cyan-500/30 mb-6">
              <div className="flex items-center mb-3">
                <div className="w-3 h-3 bg-cyan-400 rounded-full mr-2 animate-pulse"></div>
                <h3 className="text-lg font-semibold text-white">
                  Blockchain Hash Retrieved
                </h3>
              </div>
              <div className="bg-black/30 rounded-lg p-3 font-mono text-sm text-cyan-400 break-all">
                {generatedHash}
              </div>
            </div>
          )}

          {/* Verification Results */}
          {matches.length > 0 && (
            <div className="bg-gradient-to-r from-green-900/30 to-emerald-900/30 backdrop-blur-lg rounded-xl p-6 border border-green-500/30 mb-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xl font-bold text-white">
                  Verification Results
                </h3>
                <span className="px-4 py-2 bg-gradient-to-r from-green-500 to-emerald-500 text-white rounded-full font-semibold">
                  {matches.length} Match{matches.length > 1 ? "es" : ""} Found
                </span>
              </div>

              <div className="space-y-4">
                {matches.map((match, index) => (
                  <div
                    key={index}
                    className="bg-black/20 rounded-lg p-4 border border-white/10"
                  >
                    <div className="flex items-center mb-3">
                      <span className="px-3 py-1 bg-blue-500/20 text-blue-300 rounded-lg font-semibold text-sm">
                        Match #{index + 1}
                      </span>
                      <span className="ml-3 px-3 py-1 bg-purple-500/20 text-purple-300 rounded-lg font-mono text-sm">
                        "{match.token}"
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-3">
                      <div>
                        <span className="text-gray-400 text-xs">
                          Actual Hash Position
                        </span>
                        <div className="text-green-300 font-mono text-sm mt-1">
                          Bytes {match.hex1.startByte}-{match.hex1.endByte}
                          <span className="text-gray-500 text-xs ml-2">
                            (L:{match.hex1.leftSkip ? "✓" : "✗"} R:
                            {match.hex1.rightSkip ? "✓" : "✗"})
                          </span>
                        </div>
                      </div>
                      <div>
                        <span className="text-gray-400 text-xs">
                          Generated Hash Position
                        </span>
                        <div className="text-cyan-300 font-mono text-sm mt-1">
                          Bytes {match.hex2.startByte}-{match.hex2.endByte}
                          <span className="text-gray-500 text-xs ml-2">
                            (L:{match.hex2.leftSkip ? "✓" : "✗"} R:
                            {match.hex2.rightSkip ? "✓" : "✗"})
                          </span>
                        </div>
                      </div>
                    </div>

                    <div>
                      <span className="text-gray-400 text-xs">
                        Encoded Data
                      </span>
                      <div className="bg-black/30 rounded p-2 mt-1 font-mono text-xs text-orange-300 break-all">
                        {match.encoded}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex gap-4">
            <button
              onClick={handleVerifyOffChain}
              disabled={isVerifying || !generatedHash}
              className="flex-1 px-6 py-4 bg-gradient-to-r from-green-500 to-emerald-600 text-white rounded-lg font-semibold hover:from-green-600 hover:to-emerald-700 disabled:from-gray-600 disabled:to-gray-700 disabled:cursor-not-allowed transition-all transform hover:scale-105 flex items-center justify-center"
            >
              {isVerifying ? (
                <>
                  <svg
                    className="animate-spin h-5 w-5 mr-2"
                    viewBox="0 0 24 24"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                      fill="none"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    />
                  </svg>
                  Verifying...
                </>
              ) : (
                <>
                  <svg
                    className="w-5 h-5 mr-2"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                  Verify Off Chain
                </>
              )}
            </button>

            <button
              onClick={handleBack}
              className="px-8 py-4 bg-white/10 backdrop-blur-lg text-white rounded-lg font-semibold hover:bg-white/20 transition-all transform hover:scale-105 border border-white/20"
            >
              Back
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default GuessInfo;
