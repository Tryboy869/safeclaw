// ---------------------------------------------------------------------------
// SafeClaw — Shared types
// ---------------------------------------------------------------------------

/** Inbound message from any channel */
export interface InboundMessage {
  id: string;
  groupId: string; // "br:main", "tg:-100123456"
  sender: string;
  content: string;
  timestamp: number; // epoch ms
  channel: ChannelType;
}

/** Stored message (superset of InboundMessage) */
export interface StoredMessage extends InboundMessage {
  isFromMe: boolean;
  isTrigger: boolean;
  /** The model that generated this response (only on assistant messages) */
  model?: string;
  /** The provider that generated this response (only on assistant messages) */
  providerId?: string;
}

/** Scheduled task */
export interface Task {
  id: string;
  groupId: string;
  schedule: string; // cron expression
  prompt: string;
  enabled: boolean;
  lastRun: number | null;
  createdAt: number;
}

/** Session state per group */
export interface Session {
  groupId: string;
  messages: ConversationMessage[];
  updatedAt: number;
}

/** A message in the Claude API conversation format */
export interface ConversationMessage {
  role: 'user' | 'assistant';
  content: string | ContentBlock[];
}

/** Content block for tool use conversations */
export type ContentBlock =
  | { type: 'text'; text: string }
  | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> }
  | { type: 'tool_result'; tool_use_id: string; content: string };

/** Config entry */
export interface ConfigEntry {
  key: string;
  value: string; // JSON-encoded or raw string
}

export type ChannelType = 'browser' | 'telegram';

/** Channel interface — matches NanoClaw's Channel abstraction */
export interface Channel {
  readonly type: ChannelType;
  start(): void;
  stop(): void;
  send(groupId: string, text: string): Promise<void>;
  setTyping(groupId: string, typing: boolean): void;
  onMessage(callback: (msg: InboundMessage) => void): void;
}

/** Messages sent from main thread → Agent Worker */
export type WorkerInbound =
  | { type: 'invoke'; payload: InvokePayload }
  | { type: 'cancel'; payload: { groupId: string } }
  | { type: 'compact'; payload: CompactPayload }
  | { type: 'preload'; payload: { providerConfig: WorkerProviderConfig } }
  | { type: 'puter-chat-response'; payload: PuterChatResponsePayload };

/**
 * Puter.js (puter.ai.chat) can only run on the main thread — it injects an
 * auth iframe/popup and relies on `window`, neither of which exist inside
 * the Agent Worker. When the active provider is 'puter', the worker's
 * PuterBridgeProvider posts a `puter-chat-request` and awaits the matching
 * `puter-chat-response` (correlated by `requestId`) instead of calling
 * `fetch()` directly like every other cloud provider.
 */
export interface PuterChatRequestPayload {
  requestId: string;
  model: string;
  maxTokens: number;
  system: string;
  messages: ConversationMessage[];
  tools?: ToolDefinition[];
}

export interface PuterChatResponsePayload {
  requestId: string;
  result?: {
    content: PuterContentBlockPayload[];
    stopReason: 'end_turn' | 'tool_use';
    usage?: { inputTokens: number; outputTokens: number };
    model: string;
  };
  error?: string;
}

/** Structurally identical to `ChatContentBlock` in providers/types.ts — duplicated
 *  here (rather than imported) to avoid a circular import, since providers/types.ts
 *  already imports from this file. */
export type PuterContentBlockPayload =
  | { type: 'text'; text: string }
  | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> }
  | { type: 'tool_result'; tool_use_id: string; content: string };

export interface CompactPayload {
  groupId: string;
  messages: ConversationMessage[];
  systemPrompt: string;
  providerConfig: WorkerProviderConfig;
}

export interface InvokePayload {
  groupId: string;
  messages: ConversationMessage[];
  systemPrompt: string;
  providerConfig: WorkerProviderConfig;
}

/** Provider configuration passed from main thread to worker */
export interface WorkerProviderConfig {
  providerId: string;
  model: string;
  maxTokens: number;
  apiKeys: Record<string, string>;
  localPreference: string;
}

/** Messages sent from Agent Worker → main thread */
export type WorkerOutbound =
  | { type: 'response'; payload: { groupId: string; text: string } }
  | { type: 'error'; payload: { groupId: string; error: string; errorCode?: number } }
  | { type: 'typing'; payload: { groupId: string } }
  | { type: 'tool-activity'; payload: { groupId: string; tool: string; status: string } }
  | { type: 'thinking-log'; payload: ThinkingLogEntry }
  | { type: 'compact-done'; payload: { groupId: string; summary: string } }
  | { type: 'token-usage'; payload: TokenUsage }
  | { type: 'task-created'; payload: { task: Task } }
  | { type: 'webllm-progress'; payload: { model: string; progress: number; status: string } }
  | { type: 'streaming-chunk'; payload: { groupId: string; text: string } }
  | { type: 'puter-chat-request'; payload: PuterChatRequestPayload };

/** Token usage info from the API */
export interface TokenUsage {
  groupId: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheCreationTokens: number;
  contextLimit: number;
}

/** A single entry in the thinking activity log */
export interface ThinkingLogEntry {
  groupId: string;
  kind: 'api-call' | 'tool-call' | 'tool-result' | 'text' | 'info';
  timestamp: number;
  label: string;
  detail?: string;
}

/** Tool definition for Claude API */
export interface ToolDefinition {
  name: string;
  description: string;
  input_schema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
}

/** Use-case difficulty levels */
export type Difficulty = 'beginner' | 'intermediate' | 'advanced';

/** A curated use case */
export interface UseCase {
  id: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  difficulty: Difficulty;
}

/** A use case with a relevance score */
export interface ScoredUseCase extends UseCase {
  score: number;
  matchedKeywords: string[];
}

/** User profile for personalization */
export interface UserProfile {
  resumeText: string;
  cvFileName: string;
  socialLinks: {
    linkedin: string;
    instagram: string;
    github: string;
    twitter: string;
    reddit: string;
  };
}

/** Orchestrator state machine */
export type OrchestratorState = 'idle' | 'thinking' | 'responding';

/** Group info for UI */
export interface GroupInfo {
  groupId: string;
  name: string;
  channel: ChannelType;
  lastActivity: number;
  unread: number;
}

// ---------------------------------------------------------------------------
// ClawHub Skill Hub types
// ---------------------------------------------------------------------------

/** A normalized skill listing for the UI */
export interface HubSkill {
  slug: string;
  name: string;
  description: string;
  author: string;
  version: string;
  downloads: number;
  stars: number;
  createdAt: number;
  updatedAt: number;
}

/** Response from the ClawHub skills listing API */
export interface HubSkillsResponse {
  items: HubSkill[];
  nextCursor: string | null;
}

/** Detailed skill info with owner and changelog */
export interface HubSkillDetail extends HubSkill {
  changelog: string;
  avatarUrl: string;
}

/** Search result from ClawHub */
export interface HubSearchResult {
  items: HubSkill[];
}

/** Sort options for skill listing */
export type HubSortBy = 'downloads' | 'updatedAt' | 'createdAt';
